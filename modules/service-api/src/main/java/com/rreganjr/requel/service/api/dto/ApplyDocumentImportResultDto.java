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

/**
 * #503: what applying a document import did: counts by outcome, and each applied candidate.
 *
 * @param sessionKept whether the session was kept: for a candidate left CONFLICT or AMBIGUOUS, or
 *        (#619, with keepRemaining) for any that is left to review, apply again or resolve
 * @param remaining #619: how many candidates of a kept session are left to review, apply again or
 *        resolve; 0 when it was deleted
 */
public record ApplyDocumentImportResultDto(
        Long sessionId,
        boolean sessionKept,
        int created,
        int updated,
        int unchanged,
        int conflicts,
        int ambiguous,
        int refused,
        int failed,
        List<ImportCandidateDto> candidates,
        int remaining
) {
    /** Without the #619 remaining count. */
    public ApplyDocumentImportResultDto(Long sessionId, boolean sessionKept, int created, int updated,
            int unchanged, int conflicts, int ambiguous, int refused, int failed,
            List<ImportCandidateDto> candidates) {
        this(sessionId, sessionKept, created, updated, unchanged, conflicts, ambiguous, refused,
                failed, candidates, 0);
    }
}
