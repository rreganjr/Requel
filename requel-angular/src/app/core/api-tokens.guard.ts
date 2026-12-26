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
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** #85: whether the signed-in user may have personal access tokens. */
export function canManageApiTokens(authService: AuthService): boolean {
  return authService.user()?.permissions?.includes('manageApiTokens') ?? false;
}

/**
 * #641: API access is for a user with `manageApiTokens`, whatever their roles. Its address takes anyone
 * else to their profile. The server checks the permission on every token call as well.
 */
export const apiTokensGuard: CanActivateFn = () =>
  canManageApiTokens(inject(AuthService)) || inject(Router).createUrlTree(['/account']);
