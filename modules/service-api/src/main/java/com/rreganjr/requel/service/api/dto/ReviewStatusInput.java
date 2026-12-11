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
import com.rreganjr.requel.service.api.CommandDescriptions;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * #501: SetReviewStatus input.
 *
 * @param entityType Goal, Story, UseCase, Scenario, Actor, GlossaryTerm or SolutionElement
 * @param status     Draft or InReview
 */
@CommandDescription(value = "Moves a goal, story, use case, scenario, actor or glossary term"
        + " (entityType, entityId) between Draft and InReview (status). Approving is the Approve"
        + " command, and an approved entity goes back to Draft only through RevokeApproval, so"
        + " status Approved, or any change to an approved entity, is refused."
        + CommandDescriptions.VERSION_CHECKED,
        authorization = "Edit on the entity's type")
public record ReviewStatusInput(
        @NotBlank String projectName,
        @NotBlank String entityType,
        @NotNull Long entityId,
        @NotBlank String status,
        Integer version
) {
}
