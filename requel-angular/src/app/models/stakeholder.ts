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
import { EntityReferenceDto } from './entity-reference';

export interface StakeholderDto {
  id: number;
  version: number;
  name: string;
  type: 'user' | 'non-user';
  createdBy: string | null;
  userDetails: UserStakeholderDetails | null;
  nonUserDetails: NonUserStakeholderDetails | null;
  goals?: EntityReferenceDto[];
  /** #648: the key the stakeholder is cited and linked by, such as SH-7Q2K9M. */
  entityKey?: string | null;
  /** #631: how many goals it is linked to; not in a command's result. */
  goalCount?: number;
}

/** #631: what the app calls each type of stakeholder. */
export const STAKEHOLDER_TYPE_LABELS: Readonly<Record<StakeholderDto['type'], string>> = {
  user: 'Project user',
  'non-user': 'No linked account',
};

/** #392: a project user's name is "Display Name [username]"; the pages show just the display name. */
export function userLabel(stakeholderName: string, username: string): string {
  const suffix = ` [${username}]`;
  return stakeholderName.endsWith(suffix) ? stakeholderName.slice(0, -suffix.length) : stakeholderName;
}

/** #390: a user who could be added as a user stakeholder (GET /projects/{name}/stakeholder-candidates). */
export interface StakeholderCandidate {
  username: string;
  name: string | null;
}

export interface UserStakeholderDetails {
  username: string;
  emailAddress: string;
  phoneNumber: string;
  teamName: string | null;
  permissionKeys: string[];
}

export interface NonUserStakeholderDetails {
  text: string;
}

export interface StakeholderPermissionDto {
  permissionKey: string;
  entityType: string;
  permissionType: string;
}

/**
 * Issue #75: what each stakeholder permission brings with it. Keys are permission keys.
 * - implied: granted with another; shown checked and disabled, with the reason.
 * - ownedDeletes: a delete another permission covers for what it owns; flagged with an asterisk.
 * - grantKeys: the Grant permission that lets someone give or remove each permission.
 */
export interface StakeholderPermissionRules {
  implied: { granted: string; implied: string; reason: string }[];
  ownedDeletes: { granted: string; flagged: string; note: string }[];
  grantKeys: Record<string, string>;
}
