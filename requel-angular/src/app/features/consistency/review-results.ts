/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Params, RouterLink } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CorpusService } from '../../core/corpus.service';
import { isNotFound } from '../../core/http-errors';
import { STALE_LABEL, STALE_TOOLTIP } from '../../models/annotation';
import { CorpusIssueDto, CorpusIssueItem, CorpusMode, CorpusRunDto, CorpusSet } from '../../models/corpus';
import { AppTagComponent } from '../../shared/app-tag';
import { ENTITY_ICONS, entityNotesParams, entityRoute, entityTypeLabel } from '../../shared/entity-routes';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { RqTone } from '../../shared/severity';

/** What the page calls each method. */
export const METHOD_LABELS: Readonly<Record<CorpusMode, string>> = { CANDIDATES: 'Scan wording', ANALYSIS: 'Review with AI' };

const STATUS: Readonly<Record<CorpusRunDto['status'], { label: string; tone: RqTone }>> = {
  QUEUED: { label: 'Waiting to start', tone: 'info' },
  RUNNING: { label: 'Running', tone: 'info' },
  SUCCEEDED: { label: 'Completed', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  SKIPPED: { label: 'Skipped', tone: 'warning' },
  CANCELLED: { label: 'Cancelled', tone: 'warning' },
};

/** An issue with what its card shows. */
interface IssueCard extends CorpusIssueDto {
  typeLabel: string;
  tone: RqTone;
  links: { route: string[] | null; icon: string; label: string; type: string }[];
  /** Where the issue is: Open issues while it is open, and after that an item it is on. */
  route: string[] | null;
  params?: Params;
}

/** Reads of a run that is still going: every {@link pollMs}, less often after the first minute. */
const QUICK_CHECKS = 30;
/** About ten minutes in all; then it waits to be asked. */
const MAX_CHECKS = 140;

/**
 * #639: the results of a consistency review: one run by its id, or the latest of its method over the
 * set. A run that is still going is read again until it ends. Each issue is here once, as it is now,
 * with every item it involves; it is discussed and resolved in Open issues.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-results',
  standalone: true,
  imports: [DatePipe, RouterLink, ButtonModule, AppTagComponent, ErrorStateComponent, LoadingStateComponent],
  template: `
    <p class="rq-visually-hidden" role="status" data-testid="review-announcement">{{ announcement() }}</p>
    @switch (state()) {
      @case ('loading') { <app-loading-state label="Loading the results…" testid="review-results-loading" [lines]="5" /> }
      @case ('failed') {
        <app-error-state message="Couldn't load the results." testid="review-results-error" (retry)="load()" />
      }
      @case ('gone') {
        <section class="rq-panel empty" data-testid="review-run-gone">
          <h2 class="rq-subheading">That review isn't in this project</h2>
          <p>It may have been a review of another project.</p>
          <p-button label="Show the latest results" [outlined]="true" (onClick)="latest.emit()" data-testid="review-show-latest" />
        </section>
      }
      @case ('none') {
        <section class="rq-panel empty" data-testid="review-none">
          <h2 class="rq-subheading">{{ mode() === 'ANALYSIS' ? 'No AI review has run here yet' : 'The wording has not been scanned here yet' }}</h2>
          <p>Results for {{ name() }} appear here once it has.</p>
        </section>
      }
      @default {
        @if (run(); as r) {
          <section #panel class="rq-panel run" tabindex="-1" aria-labelledby="run-title" data-testid="review-run" [attr.data-status]="r.status">
            <div class="about">
              <div class="title">
                <h2 id="run-title" class="rq-heading">{{ name() }}</h2>
                <app-tag [tone]="status().tone" [label]="status().label" data-testid="review-status" />
              </div>
              <p>{{ methods[r.mode] }} · <time [attr.datetime]="r.completedAt ?? r.createdAt">{{ (r.completedAt ?? r.createdAt) | date: 'MMM d, y, h:mm a' }}</time></p>
              @if (going()) {
                <p data-testid="review-going"><i class="pi pi-spinner pi-spin" aria-hidden="true"></i>
                  {{ waiting() ? 'Still going. Results appear here when it is done.' : 'Results appear here when it is done.' }}</p>
              }
              @if (r.summary) { <p data-testid="review-summary">{{ r.summary }}</p> }
            </div>
            @if (waiting()) {
              <p-button label="Check again" icon="pi pi-refresh" [outlined]="true" data-testid="review-check" (onClick)="check()" />
            } @else if (canRun() && !going()) {
              @if (blocked(); as why) {
                <p class="why" data-testid="review-blocked">{{ why }}</p>
              } @else {
                <p-button label="Run again" icon="pi pi-refresh" [outlined]="true" [loading]="starting()"
                          data-testid="review-again" (onClick)="again.emit()" />
              }
            }
          </section>
          @if (r.reason) {
            <app-error-state [severity]="r.status === 'SUCCEEDED' ? 'warn' : 'error'" [retryable]="false"
                             [message]="problem()" [detail]="r.reason" testid="review-reason" />
          }
          @if (r.tooLarge && r.set === 'PROJECT') {
            <p class="smaller" data-testid="review-smaller">Open a goal or a use case and choose <strong>Review consistency</strong>
              to review part of the project.
              <a class="rq-action-link" [routerLink]="['/projects', projectName(), 'goals']">Goals</a>
              <a class="rq-action-link" [routerLink]="['/projects', projectName(), 'use-cases']">Use cases</a></p>
          }
          @if (r.status === 'FAILED' && r.mode === 'ANALYSIS' && !r.tooLarge) {
            <p class="smaller"><a class="rq-action-link" [routerLink]="['/projects', projectName(), 'assistants']"
              [queryParams]="{ tab: 'data-handling' }">View AI data handling <i class="pi pi-arrow-right" aria-hidden="true"></i></a></p>
          }
          @if (r.status === 'SUCCEEDED') {
            @if (issues().length) {
              <p class="counts" data-testid="review-open-count">{{ counts() }}</p>
              <ul class="issues">
                @for (issue of issues(); track issue.id) {
                  <li class="rq-panel issue" data-testid="review-issue" [attr.data-issue]="issue.id">
                    <div class="what">
                      <div class="tags">
                        <app-tag [tone]="issue.tone" [label]="issue.typeLabel" data-testid="review-issue-type" />
                        @if (issue.resolved) { <app-tag tone="success" icon="pi pi-check" label="Resolved" data-testid="review-issue-resolved" /> }
                        @if (issue.stale && !issue.resolved) {
                          <app-tag tone="neutral" icon="pi pi-history" [label]="staleLabel" [attr.title]="staleTooltip" data-testid="review-issue-stale" />
                        }
                      </div>
                      <h3 [id]="'review-issue-' + issue.id">{{ issue.text }}</h3>
                      <ul class="items" aria-label="Items involved">
                        @for (item of issue.links; track $index) {
                          <li>
                            @if (item.route) {
                              <a [routerLink]="item.route" data-testid="review-item"><i [class]="item.icon" aria-hidden="true"></i>
                                <span class="rq-visually-hidden">{{ item.type }}: </span>{{ item.label }}</a>
                            } @else {
                              <span class="gone" data-testid="review-item-gone"><i [class]="item.icon" aria-hidden="true"></i> {{ item.label }}</span>
                            }
                          </li>
                        }
                      </ul>
                    </div>
                    @if (issue.route) {
                      <a class="p-button p-button-outlined" [routerLink]="issue.route" [queryParams]="issue.params"
                         [attr.aria-describedby]="'review-issue-' + issue.id" data-testid="review-open-issue">
                        {{ issue.resolved ? 'View issue' : 'Open issue' }} <i class="pi pi-arrow-right" aria-hidden="true"></i></a>
                    }
                  </li>
                }
              </ul>
            } @else if (r.issuesFound == null) {
              <p class="smaller" data-testid="review-not-kept">This review ran before Requel kept the issues of each review.
                Run it again to see what it finds now.</p>
            } @else if (!r.issuesFound && !r.partial) {
              <section class="rq-panel empty" data-testid="review-clean">
                <h2 class="rq-subheading"><i class="pi pi-check-circle ok" aria-hidden="true"></i> No issues found</h2>
                <p>{{ r.mode === 'ANALYSIS' ? 'The AI review found nothing that disagrees, repeats, or needs a link.'
                  : 'The scan found no wording that repeats or disagrees.' }}</p>
              </section>
            }
            @if (removed(); as count) {
              <p class="smaller" data-testid="review-removed">{{ count === 1 ? '1 issue this review found has since been removed.'
                : count + ' issues this review found have since been removed.' }}</p>
            }
          }
        }
      }
    }
  `,
  styles: [`
    :host { display: block; }
    h3, p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    p { color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .run, .issue { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--rq-space-3) var(--rq-space-4);
      padding: var(--rq-space-4); }
    .about, .what { flex: 1 1 18rem; min-width: 0; display: flex; flex-direction: column; gap: var(--rq-space-1); }
    .title, .tags { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-2); }
    .title h2 { min-width: 0; overflow-wrap: anywhere; }
    .why { flex: 0 1 20rem; }
    app-error-state, .smaller { display: block; margin-top: var(--rq-space-3); }
    .smaller .rq-action-link { margin-left: var(--rq-space-2); }
    .smaller .rq-action-link:first-child { margin-left: 0; }
    .counts { margin: var(--rq-space-4) 0 var(--rq-space-2); font-weight: var(--rq-font-weight-semibold); color: var(--p-text-color); }
    .issues { display: flex; flex-direction: column; gap: var(--rq-space-3); }
    .what { gap: var(--rq-space-2); }
    .what h3 { font-size: var(--rq-text-body-size); font-weight: var(--rq-font-weight-semibold); line-height: 1.5; overflow-wrap: anywhere;
      white-space: pre-line; }
    .items { display: flex; flex-wrap: wrap; gap: var(--rq-space-2); }
    .items li { min-width: 0; }
    .items a, .items .gone { display: inline-flex; align-items: baseline; gap: var(--rq-space-2); padding: var(--rq-space-1) var(--rq-space-3);
      border: 1px solid var(--rq-card-border); border-radius: var(--rq-radius-md); overflow-wrap: anywhere; }
    .items a { background: var(--rq-tint-bg); color: var(--p-primary-color); text-decoration: none; }
    .items a:hover { text-decoration: underline; }
    .items .gone { color: var(--p-text-secondary-color); }
    .items .pi { font-size: 0.85em; }
    .empty { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rq-space-2); padding: var(--rq-space-6) var(--rq-space-4); }
    .run + .empty { margin-top: var(--rq-space-4); }
    .ok { color: var(--rq-tag-success-fg); }
  `],
})
export class ReviewResultsComponent {
  private readonly service = inject(CorpusService);

  readonly projectName = input.required<string>();
  readonly set = input.required<CorpusSet>();
  /** The id of the goal or use case in the set, which a run by its id has to be of. */
  readonly rootId = input.required<number | null>();
  /** What is reviewed, by name. */
  readonly name = input.required<string>();
  readonly mode = input.required<CorpusMode>();
  /** The run to show; the latest of the method when null. */
  readonly runId = input<string | null>(null);
  readonly canRun = input(false);
  /** Why a run can't start now, if it can't. */
  readonly blocked = input<string | null>(null);
  readonly starting = input(false);
  /** Milliseconds between reads of a run that is still going; tests set it lower. */
  readonly pollMs = input(2000);

  readonly again = output<void>();
  /** Show the latest results rather than the run in the address. */
  readonly latest = output<void>();

  protected readonly methods = METHOD_LABELS;
  protected readonly staleLabel = STALE_LABEL;
  protected readonly staleTooltip = STALE_TOOLTIP;

  readonly state = signal<'loading' | 'failed' | 'none' | 'gone' | 'ready'>('loading');
  readonly run = signal<CorpusRunDto | null>(null);
  /** The run has gone on for so long that it is no longer read by itself. */
  readonly waiting = signal(false);

  readonly going = computed(() => ['QUEUED', 'RUNNING'].includes(this.run()?.status ?? ''));
  readonly status = computed(() => STATUS[this.run()?.status ?? 'QUEUED']);
  readonly problem = computed(() => {
    switch (this.run()?.status) {
      case 'SUCCEEDED': return 'Part of the review failed, so there may be more to find.';
      case 'SKIPPED': return "The review didn't run.";
      case 'CANCELLED': return 'The review was cancelled.';
      default: return "The review didn't finish. Nothing was changed.";
    }
  });
  readonly issues = computed<IssueCard[]>(() => (this.run()?.issues ?? []).map(issue => this.card(issue)));
  readonly removed = computed(() => (this.run()?.issuesFound ?? this.issues().length) - this.issues().length);
  readonly counts = computed(() => {
    const open = this.run()?.openIssues ?? 0;
    const resolved = this.issues().length - open;
    return `${open} open ${open === 1 ? 'issue' : 'issues'}` + (resolved ? `, ${resolved} resolved` : '');
  });
  /** Said when a run that was being waited for ends, or is found to be going. */
  readonly announcement = signal('');

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  /** Only the answer to the last read counts: the scope, the method or the project may have changed. */
  private reads = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      this.set();
      this.mode();
      this.runId();
      untracked(() => {
        this.announcement.set('');
        void this.load();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.reads++; // an answer on its way doesn't ask for the next one
      this.stop();
    });
  }

  async load(): Promise<void> {
    this.stop();
    this.waiting.set(false);
    this.state.set('loading');
    this.run.set(null);
    await this.read(++this.reads, 0);
  }

  /** Follows a long run again. The button that asked for it goes, so its panel has the focus. */
  check(): void {
    this.panel()?.nativeElement.focus();
    this.waiting.set(false);
    void this.read(++this.reads, 1);
  }

  private async read(read: number, checks: number): Promise<void> {
    let run: CorpusRunDto | null;
    try {
      run = await this.fetch();
    } catch (error) {
      if (read !== this.reads) return;
      this.state.set(this.runId() && isNotFound(error) ? 'gone' : 'failed');
      return;
    }
    if (read !== this.reads) return;
    this.run.set(run);
    this.state.set(run ? 'ready' : 'none');
    if (this.going()) {
      this.announcement.set(`${METHOD_LABELS[this.mode()]}: ${this.status().label}`);
      if (checks >= MAX_CHECKS) {
        this.waiting.set(true);
        return;
      }
      this.timer = setTimeout(() => void this.read(read, checks + 1), this.pollMs() * (checks < QUICK_CHECKS ? 1 : 2.5));
    } else if (run && checks > 0) {
      this.announcement.set(`${METHOD_LABELS[this.mode()]}: ${this.status().label}. ${this.counts()}.`);
    }
  }

  /** The run in the address when it is one of this review, and otherwise the latest. */
  private async fetch(): Promise<CorpusRunDto | null> {
    const [set, mode, runId] = [this.set(), this.mode(), this.runId()];
    if (runId) {
      const run = await this.service.run(set.projectId, runId);
      if (run.mode === mode && run.set === set.set && (run.set === 'PROJECT' || run.root.id === this.rootId())) return run;
    }
    return this.service.latest(set, mode);
  }

  private stop(): void {
    if (this.timer != null) clearTimeout(this.timer);
    this.timer = null;
  }

  private card(issue: CorpusIssueDto): IssueCard {
    const links = issue.items.map(item => ({
      route: item.name == null ? null : entityRoute(this.projectName(), item.entityType, item.id, item.entityKey),
      icon: ENTITY_ICONS[item.entityType] ?? 'pi pi-link',
      type: entityTypeLabel(item.entityType),
      label: item.name ?? `Deleted ${entityTypeLabel(item.entityType).toLowerCase()}`,
    }));
    const on = issue.items.find((item: CorpusIssueItem, i) => links[i].route != null);
    return {
      ...issue, links, typeLabel: findingLabel(issue.findingType), tone: /CONFLICT|CONTRADICT|UNSATISFIABLE/.test(issue.findingType) ? 'warning' : 'info',
      ...(issue.resolved
        ? { route: on ? links[issue.items.indexOf(on)].route : null, params: on && entityNotesParams(on.entityType) }
        : { route: ['/projects', this.projectName(), 'open-issues'], params: { issue: issue.id } }),
    };
  }
}

/** A finding type in words: POSSIBLE_CONFLICT is "Possible conflict". */
export function findingLabel(type: string): string {
  const words = type.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
