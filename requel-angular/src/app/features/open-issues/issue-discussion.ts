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
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnnotationService } from '../../core/annotation.service';
import { ANSWER_POSITION, AnnotationSubjectDto, IssueDto, STALE_TOOLTIP, SUPPORT_LEVEL_OPTIONS } from '../../models/annotation';
import { OpenIssueDto } from '../../models/open-issue';
import { AppTagComponent } from '../../shared/app-tag';
import { entityFragment, entityNotesParams, entityRoute, entityTypeLabel } from '../../shared/entity-routes';
import { ErrorStateComponent } from '../../shared/error-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { supportLevelIcon, supportLevelTone } from '../../shared/severity';
import { IssueAnswerComponent } from './issue-answer';

/** What the panel shows for an issue; each kind has its own template in {@link IssueDiscussionComponent}. */
export type IssueKind = 'discussion' | 'open-text';

/** #647: a domain's open-text question is answered here; every other issue is for reading. */
export function issueKind(issue: IssueDto): IssueKind {
  return issue.positions.some(p => p.positionType === ANSWER_POSITION) ? 'open-text' : 'discussion';
}

/** #647: what people added to an open-text question, beside the answer and the way to set it aside it came with. */
function addedTo(issue: IssueDto): IssueDto {
  return { ...issue, positions: issue.positions.filter(p => p.arguments.length > 0
    || (p.positionType !== ANSWER_POSITION && p.positionType !== 'IgnorePosition')) };
}

/**
 * #622: an open issue's discussion, shown under its row on Open Issues: who raised it, the positions
 * taken and the arguments for and against each. It is for reading; positions, arguments and the
 * resolution are added on the item's own page, which it links to. A domain's open-text question is the
 * exception: it is answered here (#647).
 *
 * The read returns every annotation on the item, so it is made when the panel opens and not before.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-issue-discussion',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, IssueAnswerComponent, AppTagComponent, ErrorStateComponent, LoadingStateComponent],
  template: `
    <section #panel class="discussion" tabindex="-1" [id]="panelId()" [attr.aria-labelledby]="panelId() + '-title'"
             [attr.aria-busy]="state() === 'loading'" data-testid="issue-discussion">
      <div class="head">
        <h2 class="rq-subheading" [id]="panelId() + '-title'">
          <i class="pi pi-comments" aria-hidden="true"></i> Discussion
        </h2>
        @if (route(); as link) {
          <a class="rq-action-link" [routerLink]="link" [queryParams]="notesParams()" [fragment]="fragment()"
             [state]="linkState()" (click)="followed.emit()" data-testid="issue-discussion-item-link">
            Open {{ typeName() }} <i class="pi pi-arrow-right" aria-hidden="true"></i>
          </a>
        }
      </div>
      @switch (state()) {
        @case ('loading') {
          <app-loading-state label="Loading the discussion…" [lines]="2" testid="issue-discussion-loading" />
        }
        @case ('failed') {
          <app-error-state severity="warn" message="The discussion could not be loaded."
                           testid="issue-discussion-error" (retry)="retry()" />
        }
        @default {
          @if (detail(); as issue) {
            <p class="context" data-testid="issue-discussion-context">{{ raisedBy(issue) }}</p>
            @if (issue.stale) { <p class="context" data-testid="issue-discussion-stale">{{ staleText }}</p> }
            @if (otherSubjects(issue); as others) {
              @if (others.length) {
                <p class="context" data-testid="issue-discussion-also-on">Also on:
                  @for (s of others; track s.type + s.id; let last = $last) {
                    @if (subjectRoute(s); as link) {
                      <a class="rq-item-link" [routerLink]="link" [queryParams]="subjectParams(s)">{{ subjectName(s) }}</a>
                    } @else { {{ subjectName(s) }} }@if (!last) {, }
                  }
                </p>
              }
            }
            @switch (kind(issue)) {
              @case ('discussion') {
                <ng-container [ngTemplateOutlet]="positions" [ngTemplateOutletContext]="{ $implicit: issue }" />
              }
              @case ('open-text') {
                <app-issue-answer [projectName]="projectName()" [issue]="issue" [(text)]="answer" (answered)="answered.emit($event)"
                                  (overtaken)="gone.emit($event)" />
                @if (added(issue); as discussed) {
                  @if (discussed.positions.length) {
                    <ng-container [ngTemplateOutlet]="positions" [ngTemplateOutletContext]="{ $implicit: discussed }" />
                  }
                }
              }
            }
          }
        }
      }
    </section>

    <ng-template #positions let-issue>
      @if (issue.positions.length) {
        <ul class="positions">
          @for (position of issue.positions; track position.id) {
            <li class="position" data-testid="issue-discussion-position">
              <span class="kind">Position</span>
              <div class="said">
                <p class="line"><span class="text strong">{{ position.text }}</span>
                  @if (position.createdBy) { <span class="author">{{ position.createdBy }}</span> }</p>
                @if (position.arguments.length) {
                  <ul class="arguments">
                    @for (argument of position.arguments; track argument.id) {
                      <li class="line" data-testid="issue-discussion-argument">
                        <app-tag [tone]="stanceTone(argument.supportLevel)" [icon]="stanceIcon(argument.supportLevel)"
                                 [label]="stance(argument.supportLevel)" />
                        <span class="text">{{ argument.text }}</span>
                        @if (argument.createdBy) { <span class="author">{{ argument.createdBy }}</span> }
                      </li>
                    }
                  </ul>
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="empty" data-testid="issue-discussion-empty">No positions yet.
          @if (route()) { Open the {{ typeName() }} to add one or to resolve the issue. }</p>
      }
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    p, ul { margin: 0; }
    ul { padding: 0; list-style: none; }
    .discussion { padding: var(--rq-space-2) 0 var(--rq-space-3); white-space: normal; }
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rq-space-1) var(--rq-space-4); }
    .head h2 { display: flex; align-items: center; gap: var(--rq-space-2); }
    .head h2 .pi { color: var(--p-primary-color); }
    app-loading-state, app-error-state { margin-top: var(--rq-space-2); }
    .context, .empty { max-width: 80ch; color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
    .positions, .empty { margin-top: var(--rq-space-3); }
    .position { display: flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-4);
      padding: var(--rq-space-2) var(--rq-space-3); background: var(--rq-card-bg);
      border: 1px solid var(--rq-card-border); border-left: 3px solid color-mix(in srgb, var(--p-primary-color) 45%, var(--rq-card-bg)); border-radius: var(--rq-radius-md); }
    .position + .position { margin-top: var(--rq-space-2); }
    .kind { color: var(--p-text-secondary-color); font-size: var(--rq-font-size-sm); font-weight: var(--rq-font-weight-semibold); line-height: 1.6; }
    .said { flex: 1 1 14rem; min-width: 0; }
    .line { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--rq-space-2); }
    .arguments .line { margin-top: var(--rq-space-1); }
    /* The author wraps under the text on a phone rather than squeezing it. */
    .text { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
    .strong { font-weight: var(--rq-font-weight-semibold); }
    .author { color: var(--p-text-secondary-color); overflow-wrap: anywhere; }
  `],
})
export class IssueDiscussionComponent {
  private readonly annotations = inject(AnnotationService);

  readonly projectName = input.required<string>();
  /** The row the panel is under. A new object for the same issue, after a refresh, loads it again. */
  readonly issue = input.required<OpenIssueDto>();
  /** The panel's id, which the button that opens it refers to. */
  readonly panelId = input.required<string>();
  /** The navigation state for the item's link, so its page can come back to this list. */
  readonly linkState = input<Record<string, unknown>>();

  /** The item's link was followed. */
  readonly followed = output<void>();
  /** The discussion is showing, or the reason it isn't. */
  readonly settled = output<void>();
  /** The issue was resolved or removed since the list was loaded, with the reason when there is one to show. */
  readonly gone = output<string | null>();
  /** #647: the question was answered here, with what to say about it. */
  readonly answered = output<string>();

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  readonly state = signal<'loading' | 'failed' | 'ready'>('loading');
  readonly detail = signal<IssueDto | null>(null);
  readonly kind = issueKind;
  readonly added = addedTo;
  /** #647: an answer being written to this issue; the discussion may load again meanwhile. */
  readonly answer = linkedSignal({ source: computed(() => this.issue().issueId), computation: () => '' });
  readonly staleText = STALE_TOOLTIP;

  readonly route = computed(() => {
    const i = this.issue();
    return entityRoute(this.projectName(), i.entityType, i.entityId, i.entityKey);
  });
  readonly notesParams = computed(() => entityNotesParams(this.issue().entityType));
  readonly fragment = computed(() => entityFragment(this.issue().entityType));
  readonly typeName = computed(() => entityTypeLabel(this.issue().entityType).toLowerCase());

  /** The latest load; an answer to an earlier one, or to a closed panel, is dropped. */
  private latest = 0;

  constructor() {
    effect(() => {
      this.projectName();
      this.issue();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => this.latest++);
  }

  async load(): Promise<void> {
    const load = ++this.latest;
    const row = this.issue();
    this.state.set('loading');
    let found: IssueDto | undefined;
    try {
      const all = await this.annotations.getAnnotations(this.projectName(), row.entityType, row.entityId);
      found = all.issues.find(i => i.id === row.issueId && !i.resolved);
    } catch (error) {
      if (load !== this.latest) return;
      // 404: the item itself is gone, and its issues with it.
      if (!(error instanceof HttpErrorResponse && error.status === 404)) {
        this.state.set('failed');
        this.settled.emit();
        return;
      }
    }
    if (load !== this.latest) return;
    if (!found) {
      this.gone.emit(null);
      return;
    }
    this.detail.set(found);
    this.state.set('ready');
    this.settled.emit();
  }

  /** Retry goes away while it loads, so the panel takes the focus. */
  retry(): void {
    this.panel().nativeElement.focus();
    void this.load();
  }

  raisedBy(issue: IssueDto): string {
    const who = issue.sourceName ? `the ${issue.sourceName} assistant` : issue.source ? 'an assistant' : issue.createdBy;
    return who ? `Raised by ${who}` : '';
  }

  /** #266: the other items a relationship issue is on. */
  otherSubjects(issue: IssueDto): AnnotationSubjectDto[] {
    const row = this.issue();
    return (issue.subjects ?? []).filter(s => !(s.type === row.entityType && s.id === row.entityId));
  }

  subjectRoute(subject: AnnotationSubjectDto): string[] | null {
    return entityRoute(this.projectName(), subject.type, subject.id, subject.entityKey);
  }

  subjectParams(subject: AnnotationSubjectDto) {
    return entityNotesParams(subject.type);
  }

  subjectName(subject: AnnotationSubjectDto): string {
    return subject.name ?? `${entityTypeLabel(subject.type)} #${subject.id}`;
  }

  stance(level: string): string {
    return SUPPORT_LEVEL_OPTIONS.find(o => o.value === level)?.label ?? level;
  }

  stanceTone = supportLevelTone;
  stanceIcon = supportLevelIcon;
}
