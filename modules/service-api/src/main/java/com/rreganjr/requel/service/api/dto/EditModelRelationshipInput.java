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

import com.rreganjr.requel.service.api.AllowedValues;
import com.rreganjr.requel.service.api.CommandDescription;
import com.rreganjr.requel.service.api.CommandDescriptions;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

@CommandDescription("Creates or edits a relationship in the solution model: an arrow from an"
        + " actor or solution element to another, with what flows along it (description), the"
        + " technology (such as \"HTTPS\" or \"JDBC\") and the use cases it realizes. Leave"
        + " relationshipId null to create one: fromType/fromId and toType/toId are required, each"
        + " type Actor or SolutionElement. Two actors can't be related, nor an element to itself"
        + " or to an element inside it or containing it. There is one relationship per direction:"
        + " a second A to B is refused, so cite more use cases on the existing one. On an existing"
        + " relationship, fromType/fromId or toType/toId change that end (both, exchanged, swap"
        + " it) under the same rules. useCaseIds, when given, replaces the cited use cases; to add or"
        + " remove one use AddUseCaseToRelationship or RemoveUseCaseFromRelationship."
        + CommandDescriptions.PARTIAL_UPDATE
        + CommandDescriptions.VERSION_CHECKED)
public record EditModelRelationshipInput(
        @NotBlank String projectName,
        Long relationshipId,
        @AllowedValues(RelationshipEndType.class)
        String fromType,
        Long fromId,
        @AllowedValues(RelationshipEndType.class)
        String toType,
        Long toId,
        String description,
        @Size(max = 255, message = com.rreganjr.validator.ValidationLimits.LENGTH_MESSAGE)
        String technology,
        List<Long> useCaseIds,
        Integer version
) {
}
