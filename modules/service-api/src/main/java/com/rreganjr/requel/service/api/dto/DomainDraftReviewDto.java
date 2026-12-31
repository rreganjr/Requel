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

import com.rreganjr.requel.domain.format.DomainChanges;
import com.rreganjr.requel.project.DomainDrafts.AffectedAnswer;

/**
 * #646: what publishing a domain's draft would do.
 *
 * @param changes against the loaded version
 * @param affected the answers it changes that projects have open questions about; publishing needs a
 *        decision for each
 */
public record DomainDraftReviewDto(
        DomainDraftDto draft,
        DomainChanges changes,
        List<AffectedAnswer> affected
) {
}
