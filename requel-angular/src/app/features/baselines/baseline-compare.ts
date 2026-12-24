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
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { ListPageComponent } from '../../shared/list-page';
import { SubmitErrorComponent } from '../../shared/app-submit-error';
import { EmptyStateComponent } from '../../shared/empty-state';
import { LoadingStateComponent } from '../../shared/loading-state';
import { AppTagComponent } from '../../shared/app-tag';
import { entityNotesParams, entityRoute } from '../../shared/entity-routes';
import { openedFromList } from '../../shared/list-return';
import { BaselineService } from '../../core/baseline.service';
import { EntityReferenceDto } from '../../models/entity-reference';
import {
  BASELINE_DIFF_TYPES, BaselineDiffDto, BaselineRefDto, EntityChangeDto, IssueChange, REVIEW_STATUS_LABELS,
} from '../../models/baseline';

type Tone = 'success' | 'danger' | 'info' | 'warning' | 'neutral';

const CHANGE_TAGS: Record<string, { label: string; tone: Tone }> = {
  ADDED: { label: 'Added', tone: 'success' },
  REMOVED: { label: 'Removed', tone: 'danger' },
  CHANGED: { label: 'Changed', tone: 'info' },
};

const ISSUE_TAGS: Record<IssueChange, { label: string; tone: Tone }> = {
  OPENED: { label: 'Opened', tone: 'warning' },
  RESOLVED: { label: 'Resolved', tone: 'success' },
  REOPENED: { label: 'Reopened', tone: 'warning' },
  REMOVED: { label: 'Removed', tone: 'neutral' },
};

/**
 * #500: what changed in a project from one baseline to another, or to now. Changes are grouped by
 * entity type, each linking to the entity; text changes show the words removed and added.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-baseline-compare',
  standalone: true,
  imports: [ListPageComponent, SubmitErrorComponent, EmptyStateComponent, LoadingStateComponent, AppTagComponent,
    RouterLink, DatePipe],
  template: `
    <app-list-page title="Compare baselines" [eyebrow]="projectName" [showSearch]="false">
      <a actions class="p-button p-button-outlined" [routerLink]="['/projects', projectName, 'baselines']"
         [queryParams]="historyParams" [state]="{ returning: true }" data-testid="compare-back">
        <i class="pi pi-arrow-left" aria-hidden="true"></i> Baseline history
      </a>
      <app-submit-error [message]="errorMessage()" testid="compare-error" [retryable]="true" (retry)="load()" />
      <div role="status">
      @if (gone()) {
        <app-empty-state icon="pi-history" title="A baseline isn't in the history any more" testid="compare-gone"
                         message="It was deleted, or it expired as newer ones were saved." />
        <p class="gone-link"><a class="rq-action-link" [routerLink]="['/projects', projectName, 'baselines']"
          [queryParams]="chooseParams" [state]="{ returning: true }" data-testid="compare-choose">Choose another baseline
          <i class="pi pi-arrow-right" aria-hidden="true"></i></a></p>
      }
      </div>

      @if (loading()) {
        <app-loading-state testid="compare-loading" />
      } @else if (diff(); as d) {
        <p class="sides" data-testid="compare-sides">
          From <strong>{{ sideLabel(d.from) }}</strong> ({{ d.from.createdAt | date:'medium' }})
          to <strong>{{ d.to ? sideLabel(d.to) : 'now' }}</strong>@if (d.to) { ({{ d.to.createdAt | date:'medium' }}) }
        </p>

        @if (!d.entities.length && !d.issues.length) {
          <app-empty-state icon="pi-check-circle" title="No changes" testid="compare-no-changes"
                           message="Nothing in the project changed between these two." />
        }

        @for (group of groups(); track group.type) {
          <section class="group" [attr.aria-labelledby]="'compare-' + group.type"
                   [attr.data-testid]="'compare-group-' + group.type">
            <h2 class="group-title" [id]="'compare-' + group.type">
              {{ group.label }} <span class="count">{{ group.changes.length }}</span>
            </h2>
            <ul class="changes">
              @for (c of group.changes; track c.type + c.id) {
                <li class="change" data-testid="compare-change" [attr.data-change]="c.change">
                  <div class="change-head">
                    <app-tag [tone]="changeTag(c).tone" [label]="changeTag(c).label" />
                    @if (c.change !== 'REMOVED' && link(c.type, c.id, c.entityKey); as l) {
                      <a [routerLink]="l" data-testid="compare-entity-link">{{ c.name }}</a>
                    } @else {
                      <span>{{ c.name }}</span>
                    }
                  </div>
                  @if (c.nameDiff.length) {
                    <p class="diff"><span class="what">Name:</span>
                      @for (s of c.nameDiff; track $index) {
                        @switch (s.op) {
                          @case ('ADDED') { <ins data-testid="diff-added"><span class="rq-visually-hidden">added: </span>{{ s.text }}</ins> }
                          @case ('REMOVED') { <del data-testid="diff-removed"><span class="rq-visually-hidden">removed: </span>{{ s.text }}</del> }
                          @default { <span>{{ s.text }}</span> }
                        }
                      }
                    </p>
                  }
                  @if (c.textDiff.length) {
                    <p class="diff" data-testid="compare-text-diff"><span class="what">Text:</span>
                      @for (s of c.textDiff; track $index) {
                        @switch (s.op) {
                          @case ('ADDED') { <ins data-testid="diff-added"><span class="rq-visually-hidden">added: </span>{{ s.text }}</ins> }
                          @case ('REMOVED') { <del data-testid="diff-removed"><span class="rq-visually-hidden">removed: </span>{{ s.text }}</del> }
                          @default { <span>{{ s.text }}</span> }
                        }
                      }
                    </p>
                  }
                  @if (c.linksAdded.length) {
                    <p class="links"><span class="what">Linked:</span>
                      @for (r of c.linksAdded; track r.entityType + r.id; let last = $last) {
                        {{ refLabel(r) }}@if (!last) {, }
                      }
                    </p>
                  }
                  @if (c.linksRemoved.length) {
                    <p class="links"><span class="what">Unlinked:</span>
                      @for (r of c.linksRemoved; track r.entityType + r.id; let last = $last) {
                        {{ refLabel(r) }}@if (!last) {, }
                      }
                    </p>
                  }
                  @if (c.reviewStatusTo) {
                    <p class="review" data-testid="compare-review">
                      <span class="what">Review:</span> {{ review(c.reviewStatusFrom) }} &rarr; {{ review(c.reviewStatusTo) }}
                    </p>
                  }
                </li>
              }
            </ul>
          </section>
        }

        @if (d.issues.length) {
          <section class="group" aria-labelledby="compare-issues" data-testid="compare-group-issues">
            <h2 class="group-title" id="compare-issues">Issues <span class="count">{{ d.issues.length }}</span></h2>
            <ul class="changes">
              @for (i of d.issues; track i.id) {
                <li class="change" data-testid="compare-issue" [attr.data-change]="i.change">
                  <div class="change-head">
                    <app-tag [tone]="issueTag(i.change).tone" [label]="issueTag(i.change).label" />
                    <span>{{ i.text }}</span>
                  </div>
                  @if (i.on.length) {
                    <p class="links"><span class="what">On:</span>
                      @for (r of i.on; track r.entityType + r.id; let last = $last) {
                        @if (link(r.entityType, r.id, r.entityKey); as l) {
                          <a [routerLink]="l" [queryParams]="notesParams(r.entityType)">{{ r.name }}</a>
                        } @else {
                          {{ r.name }}
                        }@if (!last) {, }
                      }
                    </p>
                  }
                </li>
              }
            </ul>
          </section>
        }
      }
    </app-list-page>
  `,
  styles: [`
    :host { display: block; }
    .sides { margin: 0 0 var(--rq-space-4); }
    .gone-link { margin: 0; text-align: center; }
    .group + .group { margin-top: var(--rq-space-5, 1.5rem); }
    .group-title { font-size: var(--rq-font-size-lg); margin: 0 0 var(--rq-space-2); }
    .count { color: var(--p-text-secondary-color); font-weight: normal; }
    .changes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--rq-space-3); }
    .change { border-left: 3px solid var(--p-content-border-color); padding-left: var(--rq-space-3); }
    .change-head { display: flex; align-items: center; gap: var(--rq-space-2); flex-wrap: wrap; }
    .diff, .links, .review { margin: var(--rq-space-1) 0 0; line-height: 1.6; }
    .what { color: var(--p-text-secondary-color); margin-right: var(--rq-space-1); }
    ins { text-decoration: none; background: var(--rq-tag-success-bg); color: var(--rq-tag-success-fg); padding: 0 0.15em; border-radius: 3px; }
    del { background: var(--rq-tag-danger-bg); color: var(--rq-tag-danger-fg); padding: 0 0.15em; border-radius: 3px; }
  `],
})
export class BaselineCompareComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(BaselineService);

  projectName = '';
  readonly diff = signal<BaselineDiffDto | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** #635: a baseline being compared was deleted or has expired. */
  readonly gone = signal(false);
  /** The history as it was when the comparison was opened from it. */
  historyParams: Params = {};
  /** The same, ready to choose another baseline for a comparison of two. */
  chooseParams: Params = {};

  /** The entity changes by type, in the server's type order, empty types left out. */
  readonly groups = computed(() => {
    const entities = this.diff()?.entities ?? [];
    return BASELINE_DIFF_TYPES
      .map(t => ({ ...t, changes: entities.filter(c => c.type === t.type) }))
      .filter(g => g.changes.length > 0);
  });

  ngOnInit(): void {
    this.projectName = this.route.snapshot.paramMap.get('name') ?? '';
    this.historyParams = openedFromList(this.router, this.projectName, 'baselines')?.queryParams ?? {};
    void this.load();
  }

  async load(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const from = Number(params.get('from'));
    const toParam = params.get('to');
    const to: number | 'now' = toParam && toParam !== 'now' ? Number(toParam) : 'now';
    this.loading.set(true);
    this.errorMessage.set(null);
    this.gone.set(false);
    // The history clears whichever of the two it doesn't have.
    this.chooseParams = to === 'now' ? this.historyParams : { ...this.historyParams, compare: 'two', from, to };
    if (!Number.isFinite(from) || from <= 0 || (to !== 'now' && !Number.isFinite(to))) {
      this.errorMessage.set('Choose a baseline to compare from the baseline history.');
      this.loading.set(false);
      return;
    }
    try {
      this.diff.set(await this.service.diff(this.projectName, from, to));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.gone.set(true);
        return;
      }
      this.errorMessage.set('Failed to compare the baselines.');
    } finally {
      this.loading.set(false);
    }
  }

  sideLabel(side: BaselineRefDto): string {
    return side.name ?? 'an unnamed snapshot';
  }

  changeTag(c: EntityChangeDto): { label: string; tone: Tone } {
    return CHANGE_TAGS[c.change] ?? { label: c.change, tone: 'neutral' };
  }

  issueTag(change: IssueChange): { label: string; tone: Tone } {
    return ISSUE_TAGS[change] ?? { label: change, tone: 'neutral' };
  }

  review(status: string | null): string {
    return status ? (REVIEW_STATUS_LABELS[status] ?? status) : '';
  }

  refLabel(r: EntityReferenceDto): string {
    const type = r.entityType === 'GoalRelation' ? 'Goal relation' : r.entityType;
    return `${type} ${r.name ?? ''}`.trim();
  }

  link(type: string, id: number | null, entityKey?: string | null): string[] | null {
    return entityRoute(this.projectName, type, id, entityKey);
  }

  /** #626: an issue is on its item's Notes & issues tab, when the item's page has tabs. */
  readonly notesParams = entityNotesParams;
}
