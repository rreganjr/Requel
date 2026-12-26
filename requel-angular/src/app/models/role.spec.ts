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
import { compareRoles, permissionLabel, roleDescription, roleLabel } from './role';

describe('What roles and permissions are called (#641)', () => {
  it('names the ones it knows', () => {
    expect(roleLabel('ProjectUserRole', 'Project')).toBe('Project user');
    expect(roleLabel('SystemAdminUserRole')).toBe('System administrator');
    expect(roleDescription('SystemAdminUserRole')).toBe('Can manage users and installation settings.');
    expect(permissionLabel('manageApiTokens')).toBe('Manage API tokens');
  });

  it('gives any other its own words', () => {
    expect(roleLabel('DomainLibrarianUserRole')).toBe('Domain librarian');
    expect(roleLabel('DomainLibrarianUserRole', 'Librarian')).toBe('Librarian');
    expect(roleDescription('DomainLibrarianUserRole')).toBeNull();
    expect(permissionLabel('inviteUsers')).toBe('Invite users');
  });

  it("puts people's roles first and the assistants' last", () => {
    expect(['AssistantUserRole', 'ZUserRole', 'SystemAdminUserRole', 'AUserRole', 'ProjectUserRole'].sort(compareRoles))
      .toEqual(['ProjectUserRole', 'SystemAdminUserRole', 'AUserRole', 'ZUserRole', 'AssistantUserRole']);
  });
});
