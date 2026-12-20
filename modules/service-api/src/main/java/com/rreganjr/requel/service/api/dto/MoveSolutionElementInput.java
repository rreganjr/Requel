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

import com.rreganjr.requel.service.api.CommandDescription;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@CommandDescription("Moves a solution element, with everything under it, to another parent:"
        + " a CONTAINER to another SYSTEM, a COMPONENT to another CONTAINER, a MODULE to another"
        + " COMPONENT or MODULE. Leave parentId null only for a SYSTEM. A move into the element's"
        + " own subtree is refused, as is a name a sibling in the new parent already has.")
public record MoveSolutionElementInput(
        @NotBlank String projectName,
        @NotNull Long solutionElementId,
        Long parentId
) {
}
