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

/**
 * #500: RestoreBaseline input.
 *
 * @param newName the new project's name; when left out, "{project} ({baseline name or date})"
 */
@CommandDescription(value = "Restores a baseline (baselineId) of a project (projectName) as a new"
        + " project, by importing the baseline's XML; the original project is not changed."
        + " newName names the new project (default: the project's name with the baseline's name"
        + " or date); a name already taken gets \" (n)\".",
        authorization = "the createProjects role permission, and read access to the project")
public record RestoreBaselineInput(
        @NotBlank String projectName,
        @NotNull Long baselineId,
        String newName
) {
}
