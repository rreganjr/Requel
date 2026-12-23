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
import { Params } from '@angular/router';
import { TraceCheckedType, TraceGapKind } from '../../models/traceability';

/** #617: the page's views, as `view` in the URL. */
export type TraceView = 'coverage' | 'gaps' | 'goals';

/** The route every view is at; the query parameters choose which one, and what it shows. */
export function traceRoute(projectName: string): string[] {
  return ['/projects', projectName, 'traceability'];
}

/** The gaps of these kinds, or every gap for none. */
export function gapsParams(kinds: readonly TraceGapKind[] = []): Params {
  return kinds.length ? { view: 'gaps', kinds: kinds.join(',') } : { view: 'gaps' };
}

/** The goal links with a goal selected (by key where it has one), or the matrix. */
export function goalsParams(goal: string | null = null, matrix = false): Params {
  return { view: 'goals', ...(goal ? { goal } : {}), ...(matrix ? { matrix: 1 } : {}) };
}

/** The gaps the checks can find in a type: a project without a solution model has no model gaps. */
export function applicableKinds(type: TraceCheckedType, modeled: boolean): TraceGapKind[] {
  return type.kinds.filter(k => modeled || (k !== 'USE_CASE_NOT_REALIZED' && k !== 'ELEMENT_WITHOUT_USE_CASE'));
}
