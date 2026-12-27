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
import { ProjectDto } from '../models/project';
import { STALENESS_MONTHS, UserPreferencesDto } from '../models/preferences';

/** `months` calendar months before `now`; from the 31st, the last day of a shorter month. */
function monthsBefore(now: Date, months: number): number {
  const then = new Date(now);
  then.setDate(1);
  then.setMonth(then.getMonth() - months);
  const daysInMonth = new Date(then.getFullYear(), then.getMonth() + 1, 0).getDate();
  then.setDate(Math.min(now.getDate(), daysInMonth));
  return then.getTime();
}

/** When a project last changed, in milliseconds, or before everything when the server doesn't say. */
function lastActivity(project: ProjectDto): number {
  return Date.parse(project.lastActivityAt ?? '') || -Infinity;
}

/**
 * #678: the projects the sidebar lists, the last changed first: no more than the user's maximum, and
 * none that has been inactive for longer than they chose. `openProject`, the one the page shown is in,
 * is listed whatever the settings say, on top of the maximum, so opening it doesn't push another out.
 *
 * Two changed at the same time keep the order they came in, which is by name. One without a date is
 * last, and isn't hidden as inactive, since nothing says that it is.
 */
export function sidebarProjects(projects: readonly ProjectDto[], preferences: UserPreferencesDto,
                                openProject: string | null, now = new Date()): ProjectDto[] {
  const months = STALENESS_MONTHS[preferences.sidebarProjectStaleness];
  const oldest = months ? monthsBefore(now, months) : -Infinity;
  const latestFirst = projects
    .map(project => ({ project, at: lastActivity(project) }))
    .sort((a, b) => b.at - a.at || 0);
  const listed = new Set(latestFirst
    .filter(({ at }) => at >= oldest || at === -Infinity)
    .slice(0, preferences.sidebarProjectLimit));
  return latestFirst
    .filter(entry => listed.has(entry) || entry.project.name === openProject)
    .map(({ project }) => project);
}
