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
 * @param inferred #511: no words of the idea or document back the candidate; the model inferred it.
 *        #587: for a model proposal, the model invented part of it
 * @param reason #587: why a proposed model element or relationship is needed, or null
 * @param sources #587: the keys of the requirements it comes from
 * @param sourcesFound #587: whether every cited key is in the requirements the model was sent
 * @param invented #587: what no requirement states: {@code element}, {@code technology}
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
        boolean inferred,
        String reason,
        java.util.List<String> sources,
        boolean sourcesFound,
        java.util.List<String> invented,
        /**
         * #609: it matches an entity this source already gave the project, from the same passage
         * (or with the same content), so applying it changes nothing.
         */
        boolean unchanged,
        /**
         * #718: what the matched entity has besides its name and text, in the words of a payload:
         * a story's {@code storyType} and {@code primaryActor}, a use case's {@code primaryActor}
         * and {@code steps}. Empty for the other types, null without a match.
         */
        Map<String, Object> matchedPayload,
        /**
         * #718: applying it leaves the matched use case's steps as they are: they didn't come from
         * this part of the source, or replacing them would lose more than their wording.
         */
        boolean stepsKept,
        /**
         * #718: what an update does with the steps, and why, in words for the reviewer. Null unless
         * both the candidate and the use case it matches have steps.
         */
        String stepsNote
) {
    /** Without the #609 unchanged flag. */
    public ImportCandidateDto(Long id, int ordinal, String entityType, String name,
            Map<String, Object> payload, Map<String, Object> editedPayload, String fragment,
            String sourceExcerpt, boolean excerptFound, Long matchedEntityId,
            String matchedEntityName, String matchedEntityText, String decision,
            String applyStatus, String applyMessage, Long appliedEntityId, String assumption,
            boolean inferred, String reason, java.util.List<String> sources, boolean sourcesFound,
            java.util.List<String> invented) {
        this(id, ordinal, entityType, name, payload, editedPayload, fragment, sourceExcerpt,
                excerptFound, matchedEntityId, matchedEntityName, matchedEntityText, decision,
                applyStatus, applyMessage, appliedEntityId, assumption, inferred, reason, sources,
                sourcesFound, invented, false, null, false, null);
    }

    /** #609: the same candidate, marked unchanged or not. */
    public ImportCandidateDto withUnchanged(boolean value) {
        return new ImportCandidateDto(id, ordinal, entityType, name, payload, editedPayload, fragment,
                sourceExcerpt, excerptFound, matchedEntityId, matchedEntityName, matchedEntityText,
                decision, applyStatus, applyMessage, appliedEntityId, assumption, inferred, reason,
                sources, sourcesFound, invented, value, matchedPayload, stepsKept, stepsNote);
    }

    /** #718: the same candidate, with what its matched entity has now. */
    public ImportCandidateDto withMatched(Map<String, Object> payloadNow, boolean keepsSteps,
            String noteOnSteps) {
        return new ImportCandidateDto(id, ordinal, entityType, name, payload, editedPayload, fragment,
                sourceExcerpt, excerptFound, matchedEntityId, matchedEntityName, matchedEntityText,
                decision, applyStatus, applyMessage, appliedEntityId, assumption, inferred, reason,
                sources, sourcesFound, invented, unchanged, payloadNow, keepsSteps, noteOnSteps);
    }

    /** Without the #587 model fields. */
    public ImportCandidateDto(Long id, int ordinal, String entityType, String name,
            Map<String, Object> payload, Map<String, Object> editedPayload, String fragment,
            String sourceExcerpt, boolean excerptFound, Long matchedEntityId,
            String matchedEntityName, String matchedEntityText, String decision,
            String applyStatus, String applyMessage, Long appliedEntityId, String assumption,
            boolean inferred) {
        this(id, ordinal, entityType, name, payload, editedPayload, fragment, sourceExcerpt,
                excerptFound, matchedEntityId, matchedEntityName, matchedEntityText, decision,
                applyStatus, applyMessage, appliedEntityId, assumption, inferred, null,
                java.util.List.of(), true, java.util.List.of());
    }
}
