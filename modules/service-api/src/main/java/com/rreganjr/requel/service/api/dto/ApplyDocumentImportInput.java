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
 * #503: ApplyDocumentImport input.
 */
@CommandDescription(value = "Applies a reviewed document import (sessionId): every ACCEPTED"
        + " candidate goes through UpsertFromSource, linked to the document as source system"
        + " \"document\" with the session's title as its external id, actors and glossary terms"
        + " first, then goals, stories and use cases (with their steps), then the goals each story"
        + " and use case serves. A candidate that matches an existing entity (matchedEntityId)"
        + " updates it and links it to the document, whether it was written in Requel or came from"
        + " another document; one that came from this document and was changed since gets a conflict"
        + " issue instead. A use case keeps its own steps when stepsKept is true (stepsNote says"
        + " why). Each"
        + " candidate is authorized and applied on its own, so one refused or failed candidate"
        + " doesn't undo the others. The session is deleted afterwards unless a candidate is left"
        + " CONFLICT or AMBIGUOUS. With keepRemaining true it is also kept while a candidate is"
        + " still to review, or was refused or failed: the applied ones become APPLIED and are not"
        + " applied again, and a later apply takes the ones accepted since. Returns each"
        + " candidate's outcome: CREATED, UPDATED, UNCHANGED, CONFLICT, AMBIGUOUS, REFUSED or"
        + " FAILED.",
        authorization = "Edit on the project, and Edit on each candidate's entity type")
public record ApplyDocumentImportInput(
        @NotBlank String projectName,
        @NotNull Long sessionId,
        /** #619: keep the session while something in it is left to do; null means false. */
        Boolean keepRemaining
) {
}
