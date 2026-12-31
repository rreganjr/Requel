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
export interface UserPreferencesDto {
  sidebarProjectLimit: number;
  sidebarProjectStaleness: string;
}

export const DEFAULT_PREFERENCES: UserPreferencesDto = {
  sidebarProjectLimit: 10,
  sidebarProjectStaleness: 'THREE_MONTHS',
};

/** #678: how long each staleness setting is; `ALWAYS`, and one this version doesn't know, has none. */
export const STALENESS_MONTHS: Readonly<Record<string, number | undefined>> = {
  ONE_MONTH: 1, THREE_MONTHS: 3, SIX_MONTHS: 6, NINE_MONTHS: 9, TWELVE_MONTHS: 12,
};

export const STALENESS_OPTIONS = [
  { label: '1 month', value: 'ONE_MONTH' },
  { label: '3 months', value: 'THREE_MONTHS' },
  { label: '6 months', value: 'SIX_MONTHS' },
  { label: '9 months', value: 'NINE_MONTHS' },
  { label: '12 months', value: 'TWELVE_MONTHS' },
  { label: 'Always show', value: 'ALWAYS' },
];
