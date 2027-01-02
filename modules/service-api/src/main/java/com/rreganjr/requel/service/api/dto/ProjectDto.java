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

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProjectDto(
        Long id,
        int version,
        String name,
        String description,
        String organizationName,
        String createdBy,
        String status,
        int stakeholderCount,
        int goalCount,
        int storyCount,
        int actorCount,
        int useCaseCount,
        int scenarioCount,
        // Plain steps; scenarios used as steps are counted as scenarios (#505).
        int stepCount,
        int glossaryTermCount,
        int reportGeneratorCount,
        // Words in the project's own dictionary (issue #319); installation words are not counted.
        int dictionaryWordCount,
        boolean canDelete,
        // #501: review status counts; on the single-project read only, absent from the list.
        ReviewSummaryDto reviewSummary,
        // #584: the solution model's size, for the Model entry's count.
        int solutionElementCount,
        int modelRelationshipCount,
        // #678: when anyone last changed the project through the API, or when it was created if
        // nobody has. On the list and the single-project read; absent from a command's result.
        // The pattern is what every other Date is written as (#705: Jackson 3 would end this one in Z).
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss.SSS'+00:00'",
                timezone = "UTC") Date lastActivityAt
) {
    /** Without the model counts (#584) and the last activity (#678). */
    public ProjectDto(Long id, int version, String name, String description, String organizationName,
            String createdBy, String status, int stakeholderCount, int goalCount, int storyCount,
            int actorCount, int useCaseCount, int scenarioCount, int stepCount,
            int glossaryTermCount, int reportGeneratorCount, int dictionaryWordCount,
            boolean canDelete, ReviewSummaryDto reviewSummary) {
        this(id, version, name, description, organizationName, createdBy, status, stakeholderCount,
                goalCount, storyCount, actorCount, useCaseCount, scenarioCount, stepCount,
                glossaryTermCount, reportGeneratorCount, dictionaryWordCount, canDelete,
                reviewSummary, 0, 0, null);
    }

    /** Without the review summary (#501): the project list and the builders that don't need it. */
    public ProjectDto(Long id, int version, String name, String description, String organizationName,
            String createdBy, String status, int stakeholderCount, int goalCount, int storyCount,
            int actorCount, int useCaseCount, int scenarioCount, int stepCount,
            int glossaryTermCount, int reportGeneratorCount, int dictionaryWordCount,
            boolean canDelete) {
        this(id, version, name, description, organizationName, createdBy, status, stakeholderCount,
                goalCount, storyCount, actorCount, useCaseCount, scenarioCount, stepCount,
                glossaryTermCount, reportGeneratorCount, dictionaryWordCount, canDelete, null, 0, 0,
                null);
    }

}
