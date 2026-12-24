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

import java.util.Date;
import java.util.List;

/**
 * #503: a document import session. {@code candidates} is empty in a list of sessions.
 *
 * @param status EXTRACTING, READY, FAILED or APPLIED (applied with a candidate left to resolve)
 * @param mode EXTRACT (requirements a document states, #503) or PROPOSE (requirements a rough idea
 *        implies, #511)
 */
public record ImportSessionDto(
        Long id,
        String projectName,
        String sourceTitle,
        String fileName,
        String mediaType,
        String status,
        String errorSummary,
        String createdBy,
        Date dateCreated,
        Date dateUpdated,
        int candidateCount,
        int accepted,
        int rejected,
        int pending,
        List<String> warnings,
        List<ImportCandidateDto> candidates,
        String mode,
        /** #614: of the pending candidates, those that would change nothing (shown Unchanged). */
        int unchangedPending,
        /** #614: of the accepted candidates not applied yet, those that would change nothing. */
        int unchangedAccepted,
        /** #619: candidates an apply is done with; they aren't in {@code accepted}. */
        int applied,
        /** #619: of the accepted candidates, those an apply left in conflict, ambiguous, refused or failed. */
        int unresolved
) {
    /** Without the #619 applied and unresolved counts. */
    public ImportSessionDto(Long id, String projectName, String sourceTitle, String fileName,
            String mediaType, String status, String errorSummary, String createdBy, Date dateCreated,
            Date dateUpdated, int candidateCount, int accepted, int rejected, int pending,
            List<String> warnings, List<ImportCandidateDto> candidates, String mode,
            int unchangedPending, int unchangedAccepted) {
        this(id, projectName, sourceTitle, fileName, mediaType, status, errorSummary, createdBy,
                dateCreated, dateUpdated, candidateCount, accepted, rejected, pending, warnings,
                candidates, mode, unchangedPending, unchangedAccepted, 0, 0);
    }

    /** Without the #614 unchanged counts. */
    public ImportSessionDto(Long id, String projectName, String sourceTitle, String fileName,
            String mediaType, String status, String errorSummary, String createdBy, Date dateCreated,
            Date dateUpdated, int candidateCount, int accepted, int rejected, int pending,
            List<String> warnings, List<ImportCandidateDto> candidates, String mode) {
        this(id, projectName, sourceTitle, fileName, mediaType, status, errorSummary, createdBy,
                dateCreated, dateUpdated, candidateCount, accepted, rejected, pending, warnings,
                candidates, mode, 0, 0);
    }
}
