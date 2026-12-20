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
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AppTagComponent } from './app-tag';
import { RqTone } from './severity';
import { REVIEW_STATUS_LABELS, ReviewDto } from '../models/review';

/**
 * #501: a list row's review status: its tag, and a warning icon when the entity has changed since
 * it was approved.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-cell',
  standalone: true,
  imports: [AppTagComponent],
  template: `
    <span class="review-cell" data-testid="review-cell">
      <app-tag [tone]="tone()" variant="pill" [label]="label()" />
      @if (review()?.changedSinceApproval) {
        <i class="pi pi-exclamation-triangle review-cell__changed" role="img"
           aria-label="Changed since approval" title="Changed since approval"
           data-testid="review-cell-changed"></i>
      }
    </span>
  `,
  styles: [`
    .review-cell { display: inline-flex; align-items: center; gap: var(--rq-space-1); }
    .review-cell__changed { color: var(--rq-tag-warning-fg); }
  `],
})
export class ReviewCellComponent {
  readonly review = input<ReviewDto | null | undefined>(null);
  readonly label = computed(() => REVIEW_STATUS_LABELS[this.review()?.status ?? 'Draft']);
  readonly tone = computed<RqTone>(() => {
    switch (this.review()?.status) {
      case 'Approved': return 'success';
      case 'InReview': return 'info';
      default: return 'neutral';
    }
  });
}
