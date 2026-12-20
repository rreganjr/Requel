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

/**
 * #500: CreateBaseline input.
 */
@CommandDescription(value = "Takes a named baseline of a project (projectName) as it is now: a"
        + " stored copy of the project's XML export, kept until deleted. Take one before a large"
        + " change, such as ingesting a batch of requirements, so diffBaselines can show what the"
        + " change did and RestoreBaseline can bring the earlier version back as a new project.",
        authorization = "Edit on the project")
public record CreateBaselineInput(
        @NotBlank String projectName,
        @NotBlank String name
) {
}
