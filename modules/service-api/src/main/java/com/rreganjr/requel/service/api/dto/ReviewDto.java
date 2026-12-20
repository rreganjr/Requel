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

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * #501: where a goal, story, use case, scenario, actor or glossary term stands in review.
 *
 * @param status               {@code Draft}, {@code InReview} or {@code Approved}
 * @param approvedBy           the approver's display name; absent when not approved, or when
 *                             approved by someone unknown on this install (an imported project)
 * @param approvedAt           when it was approved; absent when not approved
 * @param changedSinceApproval approved, and the wording no longer matches what was approved
 * @param blockingIssues       open must-resolve issues that block approval (for a scenario, its
 *                             steps' too); on the detail read only, absent on list rows
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReviewDto(
        String status,
        String approvedBy,
        Date approvedAt,
        boolean changedSinceApproval,
        List<BlockingIssueDto> blockingIssues
) {
    /** An open must-resolve issue that blocks approval, and what it's on. */
    public record BlockingIssueDto(Long issueId, String text, String entityType, Long entityId,
            String entityName) {
    }
}
