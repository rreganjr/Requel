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
 * #610: who would gain, lose or change access to the project if a baseline's stakeholders were
 * restored over it. A user who is a stakeholder now keeps their own access, so they aren't listed
 * when they ask.
 *
 * @param changes         one per person whose access would change, by name
 * @param missingAccounts usernames in the baseline that no longer have an account; they'd be skipped
 * @param ownAccessKept   whether the user asking is a stakeholder now, whose access stays as it is;
 *                        an administrator needn't be one, and would get what the baseline gave them
 */
public record BaselineAccessPreviewDto(List<AccessChangeDto> changes, List<String> missingAccounts,
        boolean ownAccessKept) {

    /**
     * @param change             {@code ADDED}, {@code REMOVED} or {@code CHANGED}
     * @param permissionsAdded   permissions gained, such as {@code Goal Edit}; for {@code ADDED},
     *                           all they'd have
     * @param permissionsRemoved permissions lost; for {@code REMOVED}, all they have now
     */
    public record AccessChangeDto(String username, String name, String change,
            List<String> permissionsAdded, List<String> permissionsRemoved) {
    }
}
