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
package com.rreganjr.requel.assistant.core.context;

import com.rreganjr.requel.assistant.api.EntityRef;

/**
 * Issue #582: a solution element as an assistant sees it: its level, its technology and whether
 * it is an external system, with the name and text redacted and truncated like the others.
 */
public record SolutionElementSnapshot(Long id, int version, String name, String text, String kind,
		String technology, boolean external, EntityRef parent) implements EntitySnapshot {
}
