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
import { GoalTraceDto } from '../../models/traceability';
import { RqTone } from '../../shared/severity';

/** #617: a goal's status in the Goal links list: its tag, and what it means. */
export interface GoalStatus {
  value: NonNullable<GoalTraceDto['status']>;
  label: string;
  tone: RqTone;
  meaning: string;
}

export const GOAL_STATUSES: readonly GoalStatus[] = [
  { value: 'REALIZED', label: 'Realized', tone: 'success', meaning: 'A story or use case realizes it.' },
  { value: 'THROUGH_REFINING_GOALS', label: 'Through refining goals', tone: 'info',
    meaning: 'It has no story or use case of its own; a goal that refines it is realized.' },
  { value: 'CONSTRAINT', label: 'Constraint', tone: 'neutral',
    meaning: 'It is tagged constraint: it holds for the whole system rather than being realized by a story or use case.' },
  { value: 'NOT_REALIZED', label: 'Gap', tone: 'warning', meaning: 'No story or use case realizes it.' },
];

export function goalStatus(goal: GoalTraceDto): GoalStatus {
  const value = goal.status ?? (goal.realized ? 'REALIZED' : 'NOT_REALIZED');
  return GOAL_STATUSES.find(s => s.value === value)!;
}
