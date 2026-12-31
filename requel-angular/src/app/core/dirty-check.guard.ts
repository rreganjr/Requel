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
import { ActivatedRouteSnapshot, CanDeactivateFn } from '@angular/router';

export interface DirtyCheckable {
  hasUnsavedChanges(): boolean;
}

function isProjectEditorSwitch(currentPath: string | undefined, currentUrl: string, nextUrl: string | undefined): boolean {
  if (currentPath !== 'projects/:name' || !nextUrl) {
    return false;
  }

  const currentPathname = currentUrl.split('?')[0];
  const nextPathname = nextUrl.split('?')[0];
  if (currentPathname === nextPathname) {
    return false;
  }

  return /^\/projects\/[^/]+$/.test(nextPathname) && nextPathname !== '/projects/new';
}

export const dirtyCheckGuard: CanDeactivateFn<DirtyCheckable> = (component, currentRoute, currentState, nextState) => {
  if (!component.hasUnsavedChanges()) return true;
  if (isProjectEditorSwitch(currentRoute.routeConfig?.path, currentState.url, nextState?.url)) {
    return true;
  }
  return confirm('You have unsaved changes. Leave this page and discard them?');
};

/**
 * #625: a route's `runGuardsAndResolvers` for a page whose form is behind its `edit` query parameter.
 * The router asks {@link dirtyCheckGuard} only when the page itself changes; with this it also asks
 * when the form is left, by its buttons or by the browser's Back.
 */
export function whenLeavingTheForm(from: ActivatedRouteSnapshot, to: ActivatedRouteSnapshot): boolean {
  return JSON.stringify(from.params) !== JSON.stringify(to.params)
    || (from.queryParamMap.has('edit') && !to.queryParamMap.has('edit'));
}
