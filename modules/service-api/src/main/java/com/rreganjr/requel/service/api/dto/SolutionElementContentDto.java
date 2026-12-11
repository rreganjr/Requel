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
 * #582: a solution element in the project content. {@code parentId} is absent on a system; the
 * section lists elements in tree order, so a child always follows its parent.
 */
public record SolutionElementContentDto(
        Long id,
        int version,
        String name,
        String text,
        String kind,
        Long parentId,
        String technology,
        boolean external,
        List<String> tags,
        AnnotationsDto annotations,
        String entityKey
) {
}
