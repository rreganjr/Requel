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

/**
 * One assistant a project can switch on and off (issue #268), from
 * `GET /api/projects/{name}/assistants`.
 */
export interface ProjectAssistantDto {
  assistantId: string;
  displayName: string;
  enabled: boolean;
  /** #263: the heading the switch shows under ("Lexical checks", "AI review"). */
  group?: string;
  /** #638: whether it runs by itself after an edit, and so can be chosen for a re-run. */
  automatic?: boolean;
  /** #638: one sentence saying what it does; an AI definition has none. */
  description?: string | null;
}
