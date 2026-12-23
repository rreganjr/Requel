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
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReviewSummaryDto } from '../../models/review';

/**
 * Review status on the project overview (#501, a strip since #615): the totals and a bar of the three
 * review states, with the counts per type behind Review details. Changed since approval is counted
 * beside the bar, not in it: a changed entity is also in one of the three states. Shows nothing for a
 * project with nothing to review.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-project-review-status',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (rows().length > 0) {
      <section class="ws-strip" aria-labelledby="review-title" data-testid="workspace-review">
        <div class="strip-head">
          <h2 id="review-title" class="ws-title">Review status</h2>
          <p class="strip-counts" data-testid="workspace-review-totals">
            <span><strong>{{ totals().approved }}</strong> approved</span>
            <span><strong>{{ totals().inReview }}</strong> in review</span>
            <span><strong>{{ totals().draft }}</strong> draft</span>
            @if (totals().changed > 0) {
              <span class="review-changed" data-testid="workspace-review-changed-total">
                <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                <strong>{{ totals().changed }}</strong> changed since approval
              </span>
            }
          </p>
          <span class="bar review-bar" aria-hidden="true">
            @if (totals().approved > 0) {
              <span class="seg-approved" [style.flex-grow]="totals().approved"></span>
            }
            @if (totals().inReview > 0) {
              <span class="seg-in-review" [style.flex-grow]="totals().inReview"></span>
            }
            @if (totals().draft > 0) {
              <span class="seg-draft" [style.flex-grow]="totals().draft"></span>
            }
          </span>
          <button type="button" class="ws-link" [attr.aria-expanded]="open()"
                  aria-controls="review-details" data-testid="workspace-review-details"
                  (click)="open.set(!open())">
            Review details
            <i class="pi" [class.pi-chevron-down]="!open()" [class.pi-chevron-up]="open()"
               aria-hidden="true"></i>
          </button>
        </div>
        <ul id="review-details" class="review-rows" [hidden]="!open()">
          @for (r of rows(); track r.key) {
            <li [attr.data-testid]="'workspace-review-' + r.key">
              <a [routerLink]="['/projects', projectName(), r.segment]">{{ r.label }}</a>:
              {{ r.approved }} approved, {{ r.inReview }} in review, {{ r.draft }} draft
              @if (r.changed > 0) {
                · <a [routerLink]="['/projects', projectName(), r.segment]" [queryParams]="{ review: 'Changed' }"
                     class="ws-review-changed">{{ r.changed }} changed</a>
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [`
    :host { display: block; }
    ul { list-style: none; margin: 0; padding: 0; }
    p { margin: 0; }
    .ws-strip { margin-bottom: var(--rq-space-4); padding: var(--rq-space-3) var(--rq-space-4);
      border-radius: var(--rq-radius-lg);
      background: color-mix(in srgb, var(--p-primary-color) 7%, var(--rq-card-bg)); }
    .ws-title { margin: 0; font-size: var(--rq-text-section-title-size);
      font-weight: var(--rq-text-section-title-weight); line-height: var(--rq-text-section-title-line);
      color: var(--rq-text-heading-color); }
    .ws-link { display: inline-flex; align-items: center; gap: var(--rq-space-2); padding: 0; border: 0;
      background: none; font: inherit; font-weight: var(--rq-font-weight-semibold); text-decoration: none;
      min-height: var(--rq-target-min); color: var(--p-primary-color); cursor: pointer; }
    .ws-link:hover { text-decoration: underline; }
    .ws-link .pi { font-size: 0.85em; }
    .strip-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rq-space-1) var(--rq-space-4); }
    .strip-counts { display: flex; flex-wrap: wrap; gap: var(--rq-space-1) var(--rq-space-4);
      color: var(--p-text-secondary-color); }
    strong { font-weight: var(--rq-font-weight-semibold); color: var(--p-text-color); }
    .review-changed, .review-changed strong, .ws-review-changed { color: var(--rq-tag-warning-fg); }
    .review-changed .pi { font-size: 0.85em; }
    .bar { display: flex; gap: 2px; height: 6px; }
    .bar > span { flex: 1 1 0; min-width: 4px; border-radius: 2px; }
    .review-bar { flex: 0 1 11rem; min-width: 6rem; margin-left: auto; }
    .seg-approved { background: var(--p-primary-color); }
    .seg-in-review { background: color-mix(in srgb, var(--p-primary-color) 55%, var(--rq-card-bg)); }
    .seg-draft { background: color-mix(in srgb, var(--p-text-color) 25%, var(--rq-card-bg)); }
    .review-rows { margin-top: var(--rq-space-2); display: grid; gap: var(--rq-space-1) var(--rq-space-6);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); }
    .review-rows[hidden] { display: none; }
    .review-rows a:not(.ws-review-changed) { color: var(--p-primary-color); }

    @media (max-width: 40rem) {
      .review-bar { flex: 1 1 100%; margin-left: 0; }
    }
  `],
})
export class ProjectReviewStatusComponent {
  readonly projectName = input.required<string>();
  readonly summary = input<ReviewSummaryDto | null>();

  readonly open = signal(false);

  /** #501: the review counts per type, in the counts' order, each linking to its list. */
  readonly rows = computed(() => {
    const summary = this.summary();
    if (!summary) return [];
    const where: Record<string, { label: string; segment: string; key?: string }> = {
      Goal: { label: 'Goals', segment: 'goals' },
      Story: { label: 'Stories', segment: 'stories' },
      Actor: { label: 'Actors', segment: 'actors' },
      Scenario: { label: 'Scenarios', segment: 'scenarios' },
      UseCase: { label: 'Use cases', segment: 'use-cases' },
      GlossaryTerm: { label: 'Glossary', segment: 'terms' },
      // #584: both live on the Model page.
      SolutionElement: { label: 'Solution elements', segment: 'model', key: 'model-elements' },
      ModelRelationship: { label: 'Relationships', segment: 'model', key: 'model-relationships' },
    };
    const order = ['Goal', 'Story', 'Actor', 'Scenario', 'UseCase', 'GlossaryTerm', 'SolutionElement',
      'ModelRelationship'];
    return [...summary.types]
      .filter(t => where[t.entityType] && t.draft + t.inReview + t.approved > 0)
      .sort((a, b) => order.indexOf(a.entityType) - order.indexOf(b.entityType))
      .map(t => ({ ...where[t.entityType], key: where[t.entityType].key ?? where[t.entityType].segment,
                   draft: t.draft, inReview: t.inReview,
                   approved: t.approved, changed: t.changedSinceApproval }));
  });

  readonly totals = computed(() => this.rows().reduce(
    (sum, r) => ({ draft: sum.draft + r.draft, inReview: sum.inReview + r.inReview,
                   approved: sum.approved + r.approved, changed: sum.changed + r.changed }),
    { draft: 0, inReview: 0, approved: 0, changed: 0 }));
}
