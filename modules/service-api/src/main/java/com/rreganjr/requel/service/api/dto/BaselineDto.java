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

/**
 * #500: a project baseline, a stored copy of the project's XML export.
 *
 * @param name               null for an automatic baseline nobody has named
 * @param trigger            MANUAL, DAILY, PRE_IMPORT or PRE_RESTORE
 * @param createdBy          who took it (display name); null for the daily job
 * @param contentFingerprint the Emit fingerprint (#275) of the project when it was taken
 * @param sizeBytes          the gzipped size of the stored export
 * @param createdByName      #649: who took it, as a username; {@code createdBy} is null when they
 *                           have no account here
 * @param importedAt         #649: when it was imported from a history archive, null when it was
 *                           taken here
 */
public record BaselineDto(
        Long id,
        String name,
        String trigger,
        String createdBy,
        Date createdAt,
        String contentFingerprint,
        long sizeBytes,
        String createdByName,
        Date importedAt
) {
}
