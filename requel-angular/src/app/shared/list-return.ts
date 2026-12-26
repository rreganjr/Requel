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
import { Params, Router } from '@angular/router';

/** The project lists a user can return to, by URL segment, with the name a return link uses. */
const LIST_LABELS: ReadonlyMap<string, string> = new Map([
  // #621: not a list, but its items' editors go back to it in the same way.
  ['model', 'Model'],
  ['goals', 'Goals'],
  ['use-cases', 'Use cases'],
  ['stories', 'Stories'],
  ['actors', 'Actors'],
  ['stakeholders', 'Stakeholders'],
  ['scenarios', 'Scenarios'],
  ['dictionary', 'Dictionary'],
  ['steps', 'Steps'],
  ['terms', 'Glossary'],
  ['reports', 'Reports'],
  ['baselines', 'Baseline history'],
  ['open-issues', 'Open issues'],
  ['references', 'References'],
  // #638: the Assistants page's AI definitions tab.
  ['assistants', 'AI definitions'],
  ['definitions', 'AI definitions'],
  // #641: the Admin lists, which have no owner: `base` is '' for them.
  ['users', 'Users'],
  ['organizations', 'Organizations'],
]);

/** The key in the navigation state under which a list tells an item's page its own URL (#632). */
export const LIST_URL_STATE = 'listUrl';

/** A list to return to: the router link, with the list's query, filters, sort, view and page. */
export interface ListReturn {
  section: string;
  label: string;
  commands: string[];
  queryParams: Params;
}

/** The project a URL is in, or null for a page outside any project. */
export function projectNameOf(router: Router, url: string): string | null {
  const segments = segmentsOf(router, url);
  return segments && segments[0] === 'projects' && segments.length > 1 && segments[1] !== 'new'
    ? segments[1] : null;
}

/**
 * #632: the list a URL names, or null unless it is one of this project's own lists. The URL comes
 * from a query parameter or the history entry, so it is never followed as given: the link is built
 * again from the parts that were recognised, and a path outside the project or on another site has
 * none. `base` is for a list outside the projects (#638), and `projectName` is then its owner's name.
 * With a `base` of '' it is a list with no owner, such as /users (#641).
 */
export function listReturn(router: Router, url: unknown, projectName: string, base = 'projects'): ListReturn | null {
  if (typeof url !== 'string') return null;
  const segments = segmentsOf(router, url);
  const owner = base ? [base, projectName] : [];
  if (segments?.length !== owner.length + 1 || owner.some((segment, i) => segment !== segments[i])) return null;
  const section = segments[owner.length];
  const label = LIST_LABELS.get(section);
  return label
    ? { section, label, commands: listCommands(projectName, section, base), queryParams: router.parseUrl(url).queryParams }
    : null;
}

/** The router link to a list, without its state. */
export function listCommands(projectName: string, section: string, base = 'projects'): string[] {
  return base ? [`/${base}`, projectName, section] : [`/${section}`];
}

/** The list an item was opened from, when it was opened from this one. */
export function openedFromList(router: Router, projectName: string, section: string, base = 'projects'): ListReturn | null {
  const url = (history.state as Record<string, unknown> | null)?.[LIST_URL_STATE];
  const list = listReturn(router, url, projectName, base);
  return list?.section === section ? list : null;
}

/**
 * #625: the navigation state to pass on when an item's page moves within itself (a tab, a scenario) or
 * to a page that comes back to it, so the way back to the list isn't lost. The URL in it is checked
 * when it is used ({@link listReturn}).
 */
export function carriedListState(): Record<string, unknown> | undefined {
  const url = (history.state as Record<string, unknown> | null)?.[LIST_URL_STATE];
  return typeof url === 'string' ? { [LIST_URL_STATE]: url } : undefined;
}

/** #632: an item's page goes back to its list, as the list was when the item was opened from it. */
export function returnToList(router: Router, projectName: string, section: string, base = 'projects'): void {
  const list = openedFromList(router, projectName, section, base);
  if (list) {
    void router.navigate(list.commands, { queryParams: list.queryParams, state: { returning: true } });
  } else {
    void router.navigate(listCommands(projectName, section, base));
  }
}

/** A URL's path segments, decoded; null when it isn't a path in this app or can't be parsed. */
function segmentsOf(router: Router, url: string): string[] | null {
  if (!url.startsWith('/')) return null;
  try {
    return router.parseUrl(url).root.children['primary']?.segments.map(s => s.path) ?? [];
  } catch {
    return null;
  }
}
