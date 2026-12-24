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

/**
 * #610: what restoring a baseline over its project did.
 *
 * @param projectName             the project, whose name doesn't change
 * @param preRestoreBaselineId    the baseline of the project as it was before the restore
 * @param restored                how many of each entity type came back, by type name
 * @param restoredParts           the settings that were replaced ({@code RestorePart} names)
 * @param skippedStakeholders     stakeholders left out because their account no longer exists
 * @param droppedStakeholderLinks goal links left out because their stakeholder isn't in the project
 */
public record RestoreBaselineResultDto(String projectName, Long preRestoreBaselineId,
        Map<String, Integer> restored, List<String> restoredParts,
        List<String> skippedStakeholders, List<DroppedLinksDto> droppedStakeholderLinks) {

    /** The goals a stakeholder had in the baseline. */
    public record DroppedLinksDto(String stakeholder, List<String> goals) {
    }
}
