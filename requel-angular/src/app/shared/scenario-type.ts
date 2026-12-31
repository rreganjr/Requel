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
import { RqTone } from './severity';

/** The types a scenario or a step can have, for a select. */
export const SCENARIO_TYPE_OPTIONS: { label: string; value: string }[] = [
  { label: 'Primary', value: 'Primary' },
  { label: 'PreCondition', value: 'PreCondition' },
  { label: 'Optional', value: 'Optional' },
  { label: 'Alternative', value: 'Alternative' },
  { label: 'Exception', value: 'Exception' },
];

const TONES: Readonly<Record<string, RqTone>> = {
  Primary: 'primary', Alternative: 'success', Optional: 'info', Exception: 'warning',
};

/** The colour of a scenario type's tag (#625). */
export function scenarioTypeTone(type: string | null | undefined): RqTone {
  return TONES[type ?? ''] ?? 'neutral';
}
