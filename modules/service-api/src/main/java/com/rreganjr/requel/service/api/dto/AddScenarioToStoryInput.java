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

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import com.rreganjr.requel.service.api.CommandDescription;

/** #578: AddScenarioToStory input. */
@CommandDescription("Adds an existing scenario (scenarioId) to the scenarios that realize a story"
        + " (storyId): the story's acceptance criteria, which the Requirements (EARS) report"
        + " renders as WHEN / THE SYSTEM SHALL criteria. It goes at the end; adding one the story"
        + " already has changes nothing. The scenario is linked, not copied. Create the scenario"
        + " first with EditScenario. Returns the story.")
public record AddScenarioToStoryInput(
        @NotBlank String projectName,
        @NotNull Long storyId,
        @NotNull Long scenarioId
) {
}
