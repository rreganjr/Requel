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

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * #582: a part of the solution: a SYSTEM, CONTAINER, COMPONENT or MODULE. {@code depth} is 0 for
 * a system and one more per level, so a flat list in tree order can be indented.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SolutionElementDto(
        Long id,
        int version,
        String entityKey,
        String name,
        String text,
        String kind,
        String technology,
        boolean external,
        int depth,
        EntityReferenceDto parent,
        List<EntityReferenceDto> children,
        String createdBy,
        ReviewDto review
) {
}
