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
import { Routes } from '@angular/router';
import { adminGuard } from '../../core/admin.guard';
import { dirtyCheckGuard } from '../../core/dirty-check.guard';
import { routeData } from '../../core/route-data';

/** #641: the first crumb of every Admin page. Admin is a group in the sidebar, with no page of its own. */
const ADMIN = { label: 'Admin' };

/** Admin-only management pages. Every route is gated by `adminGuard`. */
export const adminRoutes: Routes = [
  {
    path: 'users',
    canActivate: [adminGuard],
    title: 'Users',
    data: routeData({ section: 'admin', artifactType: 'user', breadcrumb: 'Users', parents: [ADMIN] }),
    loadComponent: () => import('../users/user-list').then(m => m.UserListComponent),
  },
  {
    path: 'users/:username',
    canActivate: [adminGuard],
    title: 'User',
    data: routeData({ section: 'admin', artifactType: 'user' }),
    loadComponent: () => import('../users/user-editor').then(m => m.UserEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },
  // #641: the two tabs of Tags, each at the address it had as a page of its own
  {
    path: 'global-tags',
    canActivate: [adminGuard],
    title: 'Global tags',
    data: routeData({ section: 'admin', breadcrumb: 'Tags', parents: [ADMIN] }),
    loadComponent: () => import('./global-tags').then(m => m.GlobalTagsComponent),
  },
  {
    path: 'tag-categories',
    canActivate: [adminGuard],
    title: 'Tag categories',
    data: routeData({ section: 'admin', breadcrumb: 'Tag categories', parents: [ADMIN, { label: 'Tags', link: '/global-tags' }] }),
    loadComponent: () => import('./tag-categories').then(m => m.TagCategoriesComponent),
  },
  {
    path: 'dictionary',
    canActivate: [adminGuard],
    title: 'Installation dictionary',
    data: routeData({ section: 'admin', breadcrumb: 'Installation dictionary', parents: [ADMIN] }),
    loadComponent: () => import('./install-dictionary').then(m => m.InstallDictionaryComponent),
  },
  // #370: organizations and their AI definitions; the list and editor are the project ones,
  // scoped to the organization by route data
  {
    path: 'organizations',
    canActivate: [adminGuard],
    title: 'Organizations',
    data: routeData({ section: 'admin', breadcrumb: 'Organizations', parents: [ADMIN] }),
    loadComponent: () => import('./organizations').then(m => m.OrganizationsComponent),
  },
  {
    path: 'organizations/:name/definitions',
    canActivate: [adminGuard],
    title: 'Organization AI definitions',
    data: { ...routeData({ section: 'admin', breadcrumb: 'AI definitions' }),
      definitionScope: 'organization' },
    loadComponent: () => import('../assistants/organization-definitions')
      .then(m => m.OrganizationDefinitionsComponent),
  },
  {
    path: 'organizations/:name/definitions/:key',
    canActivate: [adminGuard],
    title: 'Organization AI definition',
    data: { ...routeData({ section: 'admin', breadcrumb: 'AI definition' }),
      definitionScope: 'organization' },
    loadComponent: () => import('../projects/project-definition-editor')
      .then(m => m.ProjectDefinitionEditorComponent),
    canDeactivate: [dirtyCheckGuard],
  },
  {
    path: 'maintenance',
    canActivate: [adminGuard],
    title: 'Maintenance',
    data: routeData({ section: 'admin', breadcrumb: 'Maintenance', parents: [ADMIN] }),
    loadComponent: () => import('./maintenance').then(m => m.MaintenanceComponent),
  },
];
