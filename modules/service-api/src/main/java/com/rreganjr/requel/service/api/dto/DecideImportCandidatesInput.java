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
import java.util.Map;

import com.rreganjr.requel.service.api.CommandDescription;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * #503: DecideImportCandidates input.
 */
@CommandDescription(value = "Records the review decision on candidates of a document import"
        + " (sessionId, from getImportSession): decision ACCEPTED, REJECTED or PENDING for every"
        + " candidateIds entry. With exactly one candidate, editedPayload replaces what is applied"
        + " for it: the candidate's payload fields (name, text, and the type's own: a story's"
        + " storyType and primaryActor; a use case's primaryActor and steps; goals; actors). The"
        + " extracted payload is kept beside the edit. Nothing is created until ApplyDocumentImport."
        + " Returns the session.",
        authorization = "Edit on the project")
public record DecideImportCandidatesInput(
        @NotBlank String projectName,
        @NotNull Long sessionId,
        @NotNull @NotEmpty List<@NotNull Long> candidateIds,
        @NotBlank @Pattern(regexp = "ACCEPTED|REJECTED|PENDING",
                message = "must be one of ACCEPTED, REJECTED, PENDING")
        String decision,
        Map<String, Object> editedPayload
) {
}
