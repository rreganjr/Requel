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
export interface RoleDto {
  roleName: string;
  displayName: string;
  availablePermissions: PermissionDto[];
}

export interface PermissionDto {
  name: string;
}

/** #641: what a system role is called and lets someone do. The server's own name is used for any other role. */
const ROLES: Readonly<Record<string, { label: string; description: string }>> = {
  ProjectUserRole: { label: 'Project user', description: 'Can work in projects they have access to.' },
  SystemAdminUserRole: { label: 'System administrator', description: 'Can manage users and installation settings.' },
  AssistantUserRole: { label: 'Assistant', description: "For the accounts Requel's own checks run as." },
};

const PERMISSIONS: Readonly<Record<string, string>> = {
  createProjects: 'Create projects',
  manageApiTokens: 'Manage API tokens',
};

/** The role of the accounts the assistants act as. */
export const ASSISTANT_ROLE = 'AssistantUserRole';

/** "ProjectUserRole" → "Project user", and one this doesn't know by the server's name or its own words. */
export function roleLabel(roleName: string, displayName?: string): string {
  return ROLES[roleName]?.label ?? displayName ?? inWords(roleName.replace(/(User)?Role$/, ''));
}

export function roleDescription(roleName: string): string | null {
  return ROLES[roleName]?.description ?? null;
}

export function permissionLabel(name: string): string {
  return PERMISSIONS[name] ?? inWords(name);
}

/** The order roles are listed in: people's roles first, and the ones this doesn't know before the assistants'. */
export function compareRoles(a: string, b: string): number {
  const rank = (role: string) => role === 'ProjectUserRole' ? 0 : role === 'SystemAdminUserRole' ? 1 : role === ASSISTANT_ROLE ? 3 : 2;
  return rank(a) - rank(b) || a.localeCompare(b);
}

/** "inviteUsers" → "Invite users". */
function inWords(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, (_, end: string, start: string) => `${end} ${start.toLowerCase()}`);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
