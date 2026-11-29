/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.imports.project;

/**
 * #501: a requirement's review status and approval as an export recorded them. All strings, since
 * this module sits below {@code project-domain}; the assembler parses the status and the date and
 * resolves the approver by username, keeping the status when the approver is unknown here.
 *
 * @param status      Draft, InReview or Approved; null reads as Draft
 * @param approvedBy  the approver's username
 * @param approvedAt  the approval time as exported
 * @param fingerprint the fingerprint of the wording approved
 */
public record ReviewImportState(String status, String approvedBy, String approvedAt,
        String fingerprint) {

    /** Null when the element carried none of the review attributes (a draft, or an older export). */
    public static ReviewImportState of(String status, String approvedBy, String approvedAt,
            String fingerprint) {
        if (status == null && approvedBy == null && approvedAt == null && fingerprint == null) {
            return null;
        }
        return new ReviewImportState(status, approvedBy, approvedAt, fingerprint);
    }
}
