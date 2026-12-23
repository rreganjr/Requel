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

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record UseCaseDto(
        Long id,
        int version,
        String name,
        String text,
        String primaryActorName,
        String createdBy,
        Long scenarioId,
        String scenarioName,
        Integer scenarioStepCount,
        List<GoalDto> goals,
        List<ActorDto> actors,
        List<StoryDto> stories,
        List<ScenarioDto> additionalScenarios,
        /** #501: the review status and approval; absent where a DTO is built without it. */
        ReviewDto review,
        /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
        String entityKey,
        /** #583: the relationships that cite this use case as realized; absent where not built. */
        List<RelationshipSummaryDto> relationships,
        /** #648: the primary scenario's key, for the link to it. */
        String scenarioKey
) {
    /** Without the #583 relationships. */
    public UseCaseDto(Long id, int version, String name, String text, String primaryActorName, String createdBy, Long scenarioId, String scenarioName, Integer scenarioStepCount, List<GoalDto> goals, List<ActorDto> actors, List<StoryDto> stories, List<ScenarioDto> additionalScenarios, ReviewDto review, String entityKey) {
        this(id, version, name, text, primaryActorName, createdBy, scenarioId, scenarioName, scenarioStepCount, goals, actors, stories, additionalScenarios, review, entityKey, null, null);
    }

    /** Without the #542 key. */
    public UseCaseDto(Long id, int version, String name, String text, String primaryActorName, String createdBy, Long scenarioId, String scenarioName, Integer scenarioStepCount, List<GoalDto> goals, List<ActorDto> actors, List<StoryDto> stories, List<ScenarioDto> additionalScenarios, ReviewDto review) {
        this(id, version, name, text, primaryActorName, createdBy, scenarioId, scenarioName, scenarioStepCount, goals, actors, stories, additionalScenarios, review, null);
    }

    /** Without the review status (#501): the builders that don't need it. */
    public UseCaseDto(Long id, int version, String name, String text, String primaryActorName, String createdBy, Long scenarioId, String scenarioName, Integer scenarioStepCount, List<GoalDto> goals, List<ActorDto> actors, List<StoryDto> stories, List<ScenarioDto> additionalScenarios) {
        this(id, version, name, text, primaryActorName, createdBy, scenarioId, scenarioName, scenarioStepCount, goals, actors, stories, additionalScenarios, null);
    }
}
