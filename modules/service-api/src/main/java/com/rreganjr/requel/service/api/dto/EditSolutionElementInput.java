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

import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.service.api.AllowedValues;
import com.rreganjr.requel.service.api.CommandDescription;
import com.rreganjr.requel.service.api.CommandDescriptions;
import com.rreganjr.requel.service.api.RequiredOnCreate;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@CommandDescription("Creates or edits a solution element: a part of what the project builds. A"
        + " SYSTEM has no parent; a CONTAINER (an app, service or data store) sits in a SYSTEM; a"
        + " COMPONENT sits in a CONTAINER; a MODULE sits in a COMPONENT or another MODULE. Leave"
        + " solutionElementId null to create one: name and kind are required, and parentId is"
        + " required for everything but a SYSTEM. The kind can't change once created; use"
        + " MoveSolutionElement to change the parent. Names are unique among siblings, ignoring"
        + " case. Only a SYSTEM can be external (one the project uses but doesn't build)."
        + " technology is free text, such as \"Spring Boot\". An AI agent that is part of the"
        + " solution is an element (a CONTAINER or COMPONENT), not an actor."
        + CommandDescriptions.PARTIAL_UPDATE
        + CommandDescriptions.VERSION_CHECKED)
@RequiredOnCreate(id = "solutionElementId")
public record EditSolutionElementInput(
        @NotBlank String projectName,
        Long solutionElementId,
        @Size(max = ValidationLimits.ARTIFACT_NAME_MAX, message = ValidationLimits.LENGTH_MESSAGE)
        String name,
        String description,
        @AllowedValues(SolutionElementKind.class)
        String kind,
        Long parentId,
        @Size(max = 255, message = ValidationLimits.LENGTH_MESSAGE)
        String technology,
        Boolean external,
        Integer version
) {
}
