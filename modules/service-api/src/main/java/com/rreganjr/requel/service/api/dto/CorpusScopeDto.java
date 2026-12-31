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
package com.rreganjr.requel.service.api.dto;

import java.util.List;

/**
 * Issue #639: the items a consistency review would compare, by the rules the run itself uses.
 *
 * @param set PROJECT, GOAL or USE_CASE
 * @param root the project, goal or use case the set hangs from
 * @param total how many items there are, each counted once
 * @param groups the items by type, the root's type first; a type with none is left out
 */
public record CorpusScopeDto(String set, EntityReferenceDto root, int total, List<Group> groups) {

	/** The items of one type; the root comes first in its own. */
	public record Group(String entityType, List<EntityReferenceDto> items) {
	}
}
