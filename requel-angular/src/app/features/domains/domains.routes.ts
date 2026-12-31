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

/** #514: domains, for anyone signed in to browse; #646: and for a system administrator to edit. */
export const domainRoutes: Routes = [
  {
    path: 'domains',
    title: 'Domains',
    data: routeData({ section: 'domain', breadcrumb: 'Domains' }),
    loadComponent: () => import('./domain-list').then(m => m.DomainListComponent),
  },
  {
    path: 'domains/:key',
    title: 'Domain',
    data: routeData({ section: 'domain', breadcrumb: 'Domain' }),
    loadComponent: () => import('./domain-view').then(m => m.DomainViewComponent),
  },
  {
    // The pages of one draft: they share it, and only leaving all of them asks about unsaved changes.
    path: 'domains/:key/edit',
    title: 'Edit domain',
    data: routeData({ section: 'domain', breadcrumb: 'Edit domain' }),
    canActivate: [adminGuard],
    canDeactivate: [dirtyCheckGuard],
    loadComponent: () => import('./editor/domain-draft-shell').then(m => m.DomainDraftShellComponent),
    children: [
      { path: '', loadComponent: () => import('./editor/domain-editor').then(m => m.DomainEditorComponent) },
      { path: 'questions/:question', title: 'Edit question',
        loadComponent: () => import('./editor/domain-question-editor').then(m => m.DomainQuestionEditorComponent) },
      { path: 'preview', title: 'Preview domain draft',
        loadComponent: () => import('./editor/domain-draft-preview').then(m => m.DomainDraftPreviewComponent) },
      { path: 'publish', title: 'Publish domain',
        loadComponent: () => import('./editor/domain-draft-review').then(m => m.DomainDraftReviewComponent) },
    ],
  },
];
