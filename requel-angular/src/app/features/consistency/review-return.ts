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
import { Router, UrlTree } from '@angular/router';
import { projectNameOf } from '../../shared/list-return';

/** The project page's segment for the consistency review (#639). */
export const CONSISTENCY_REVIEW = 'consistency-review';

/** The key in the navigation state that tells an item's page to focus its Review consistency link. */
export const REVIEWED_STATE = 'reviewedConsistency';

/**
 * #639: the page a review goes back to, from its `from` parameter: the item's page with the tab, the
 * scenario and the view it was left on. Null unless it is another page of the same project; the address
 * can have been edited, so nothing else is followed.
 */
export function reviewReturn(router: Router, from: string | null, projectName: string): UrlTree | null {
  if (!from || !from.startsWith('/') || projectNameOf(router, from) !== projectName) return null;
  const url = router.parseUrl(from);
  return url.root.children['primary'].segments[2]?.path === CONSISTENCY_REVIEW ? null : url;
}

/** Whether this page was come back to from a review; the answer is taken off the history entry. */
export function takeReviewed(): boolean {
  const state = history.state as Record<string, unknown> | null;
  if (!state?.[REVIEWED_STATE]) return false;
  const rest = { ...state };
  delete rest[REVIEWED_STATE];
  history.replaceState(rest, '');
  return true;
}
