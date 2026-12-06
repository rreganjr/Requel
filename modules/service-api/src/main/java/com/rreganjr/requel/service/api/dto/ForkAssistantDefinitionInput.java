/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import com.rreganjr.requel.service.api.CommandDescription;

import jakarta.validation.constraints.NotBlank;

/**
 * Input for copying a bundled assistant definition into a project to customize it (issue #264).
 * Needs AssistantDefinition[Edit].
 */
@CommandDescription("Copies the definition a project sees below its own - its organization's,"
        + " else the bundled one - into the project so it can be customized there. The copy"
        + " records the layer and version it came from. With organizationName instead of"
        + " projectName (SystemAdmin only, #370) it copies a bundled definition into the"
        + " organization.")
public record ForkAssistantDefinitionInput(
        String projectName,
        @NotBlank String key,
        String organizationName
) {
    /** A project's fork (before #370's organizationName). */
    public ForkAssistantDefinitionInput(String projectName, String key) {
        this(projectName, key, null);
    }
}
