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
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AccountPageComponent } from './account-page';
import { ApiTokensComponent } from './api-tokens';

/** #641: My account's API access tab, at /account/api-access, for a user with `manageApiTokens`. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-api-access',
  standalone: true,
  imports: [AccountPageComponent, ApiTokensComponent],
  template: `<app-account-page tab="api-access"><app-api-tokens /></app-account-page>`,
})
export class ApiAccessComponent {}
