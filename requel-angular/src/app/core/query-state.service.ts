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
import { Injectable, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { carriedListState } from '../shared/list-return';

/** Query parameters to set; null removes one. */
export type QueryPatch = Record<string, string | null>;

/**
 * #632: every write to a page's query parameters. A list's filter box, its review filter, its view
 * switch and its table write separately, and the router drops a navigation when the next one starts,
 * so a write that has not landed yet is kept in {@link pending} and goes out again with the next.
 */
@Injectable({ providedIn: 'root' })
export class QueryStateService {
  private readonly router = inject(Router);
  private readonly pendingPatch = signal<QueryPatch>({});

  /** What was written and is not in the URL yet; it overrides the route's own parameters. */
  readonly pending = this.pendingPatch.asReadonly();

  /** Merges the parameters into the current URL, replacing the history entry, and keeps the list the page was opened from (#640). */
  async update(route: ActivatedRoute, patch: QueryPatch): Promise<void> {
    const next = { ...untracked(this.pendingPatch), ...patch };
    this.pendingPatch.set(next);
    const queryParams: Params = next;
    try {
      await this.router.navigate([], {
        relativeTo: route, queryParams, queryParamsHandling: 'merge', replaceUrl: true, state: carriedListState(),
      });
    } finally {
      if (untracked(this.pendingPatch) === next) this.pendingPatch.set({});
    }
  }
}
