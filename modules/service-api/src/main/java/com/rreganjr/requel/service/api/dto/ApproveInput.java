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
 * #501: Approve input.
 *
 * @param entityType Goal, Story, UseCase, Scenario, Actor, GlossaryTerm or SolutionElement
 */
@CommandDescription(value = "Approves a goal, story, use case, scenario, actor or glossary term"
        + " (entityType, entityId) as it now reads, from Draft or InReview, recording the approver,"
        + " the time and a fingerprint of the name and text (for a scenario, also its steps' text)."
        + " Re-approving an entity changed since its approval records the new wording. Refused"
        + " while a must-resolve issue on it, or on one of a scenario's steps, is open; the error"
        + " lists them." + CommandDescriptions.VERSION_CHECKED,
        authorization = "Approve on the entity's type")
public record ApproveInput(
        @NotBlank String projectName,
        @NotBlank String entityType,
        @NotNull Long entityId,
        Integer version
) {
}
