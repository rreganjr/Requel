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

import java.util.Map;

/**
 * #503: one candidate of a document import.
 *
 * @param payload what was extracted: name, text and the type's own fields
 * @param editedPayload the reviewer's edit, or null
 * @param sourceExcerpt the document's words it came from
 * @param excerptFound whether those words are in the document (false flags a candidate the
 *        model may have invented)
 * @param matchedEntityId the project's entity of this type with this name, if any: the candidate
 *        updates it rather than creating one
 * @param matchedEntityText that entity's text, for the comparison
 * @param assumption #511: for an inferred proposal, the assumption the model made
 * @param inferred #511: no words of the idea or document back the candidate; the model inferred it
 * @param applyStatus after an apply: CREATED, UPDATED, UNCHANGED, CONFLICT, AMBIGUOUS, REFUSED or
 *        FAILED
 */
public record ImportCandidateDto(
        Long id,
        int ordinal,
        String entityType,
        String name,
        Map<String, Object> payload,
        Map<String, Object> editedPayload,
        String fragment,
        String sourceExcerpt,
        boolean excerptFound,
        Long matchedEntityId,
        String matchedEntityName,
        String matchedEntityText,
        String decision,
        String applyStatus,
        String applyMessage,
        Long appliedEntityId,
        String assumption,
        boolean inferred
) {
}
