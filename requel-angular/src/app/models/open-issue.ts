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
import { IssueSeverity } from './annotation';

/** An unresolved issue on one of a project's items, from `GET /api/projects/{name}/open-issues`. */
export interface OpenIssueDto {
  /** An issue on two items is listed for each of them, so this doesn't name a row by itself. */
  issueId: number;
  issueText: string;
  mustBeResolved: boolean;
  severity: IssueSeverity;
  entityType: string;
  entityId: number;
  entityName: string;
  /** #648: the entity's key, for the link to it. */
  entityKey?: string | null;
  /** `ASSISTANT:<id>` when an assistant raised it, otherwise null (#270). */
  source?: string | null;
  /** An assistant raised it against text that has since changed: it may no longer apply (#270). */
  stale?: boolean;
}
