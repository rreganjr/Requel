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

/**
 * #621: scrolls a box just enough to show something in it. `scrollIntoView` would scroll the page
 * too, away from what the user is doing.
 */
export function revealIn(box: HTMLElement, target: Element, margin = 12): void {
  const [outer, inner] = [box.getBoundingClientRect(), target.getBoundingClientRect()];
  box.scrollTop += distance(outer.top + margin, outer.bottom - margin, inner.top, inner.bottom);
  box.scrollLeft += distance(outer.left + margin, outer.right - margin, inner.left, inner.right);
}

/** How far to move [from, to] so that it is in [start, end]; its start wins when it doesn't fit. */
function distance(start: number, end: number, from: number, to: number): number {
  if (from >= start && to <= end) return 0;
  return from < start || to - from > end - start ? from - start : to - end;
}
