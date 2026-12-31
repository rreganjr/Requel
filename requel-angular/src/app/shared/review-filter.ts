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
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, model } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { SelectModule } from '@openng/optimus-ui/select';
import { QueryStateService } from '../core/query-state.service';
import { ReviewDto } from '../models/review';

/** #501: a list's review filter: a status, or approved entities changed since their approval. */
export type ReviewFilter = 'Draft' | 'InReview' | 'Approved' | 'Changed';

const FILTERS: readonly ReviewFilter[] = ['Draft', 'InReview', 'Approved', 'Changed'];

/** Whether a row's review status passes the filter; no filter passes everything. */
export function matchesReviewFilter(review: ReviewDto | null | undefined, filter: ReviewFilter | null): boolean {
  if (filter == null) return true;
  if (filter === 'Changed') return !!review?.changedSinceApproval;
  return (review?.status ?? 'Draft') === filter;
}

/**
 * #501: the review-status filter on the goal, story, use case, scenario, actor and glossary
 * lists. The choice is kept in the `review` query parameter, so a reload or a link keeps it.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-review-filter',
  standalone: true,
  imports: [SelectModule, FormsModule],
  template: `
    <p-select [options]="options" [ngModel]="value()" (ngModelChange)="choose($event)"
              optionLabel="label" optionValue="value" placeholder="All review statuses"
              [showClear]="true" ariaLabel="Filter by review status"
              data-testid="review-filter" class="review-filter" />
  `,
  styles: [`.review-filter { min-width: 190px; }`],
})
export class ReviewFilterComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly queryState = inject(QueryStateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly value = model<ReviewFilter | null>(null);

  readonly options: { label: string; value: ReviewFilter }[] = [
    { label: 'Draft', value: 'Draft' },
    { label: 'In review', value: 'InReview' },
    { label: 'Approved', value: 'Approved' },
    { label: 'Changed since approval', value: 'Changed' },
  ];

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const raw = params.get('review');
      const parsed = FILTERS.includes(raw as ReviewFilter) ? raw as ReviewFilter : null;
      if (parsed !== this.value()) this.value.set(parsed);
    });
  }

  choose(filter: ReviewFilter | null): void {
    this.value.set(filter ?? null);
    // #632: other rows, so back to the first page.
    void this.queryState.update(this.route, { review: filter ?? null, page: null });
  }
}
