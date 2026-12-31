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
import { apiTokensGuard } from '../../core/api-tokens.guard';
import { dirtyCheckGuard } from '../../core/dirty-check.guard';
import { routeData } from '../../core/route-data';

/**
 * My account (#641): the signed-in user's profile, preferences and API access, in three tabs. Each tab has
 * an address of its own, and /settings is the one Preferences has always had.
 */
export const accountRoutes: Routes = [
  {
    path: 'account',
    title: 'My account',
    data: routeData({ section: 'account', breadcrumb: 'Profile', parents: [{ label: 'Account' }] }),
    loadComponent: () => import('./edit-account').then(m => m.EditAccountComponent),
    canDeactivate: [dirtyCheckGuard],
  },
  {
    path: 'settings',
    title: 'Preferences',
    data: routeData({ section: 'account', breadcrumb: 'Preferences', parents: [{ label: 'Account', link: '/account' }] }),
    loadComponent: () => import('./settings').then(m => m.SettingsComponent),
    canDeactivate: [dirtyCheckGuard],
  },
  {
    path: 'account/api-access',
    canActivate: [apiTokensGuard],
    title: 'API access',
    data: routeData({ section: 'account', breadcrumb: 'API access', parents: [{ label: 'Account', link: '/account' }] }),
    loadComponent: () => import('./api-access').then(m => m.ApiAccessComponent),
  },
];
