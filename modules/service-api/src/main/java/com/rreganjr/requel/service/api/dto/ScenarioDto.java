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
public record ScenarioDto(
    Long id,
    int version,
    String name,
    String text,
    String scenarioType,
    String createdBy,
    List<StepDto> steps,
    List<EntityReferenceDto> referencedBy,
    /** #468: PRIMARY_ACTOR, SYSTEM or NAMED; absent when the name itself says who does it. */
    String actorRole,
    /** #468: the actor a NAMED role names. */
    Long actorId,
    String actorName,
    /** #468: the name as it reads with the actor filled in (the name itself when no role). */
    String displayName,
    /** #468: how the name reads in each use case the scenario is in (detail read only). */
    List<UseCaseReadingDto> readsIn,
    /**
     * #468: the one primary actor of every use case the scenario is in, which a step's
     * PRIMARY_ACTOR role reads as here; absent when there is none or they differ.
     */
    String primaryActorName,
        /** #501: the review status and approval; absent where a DTO is built without it. */
        ReviewDto review,
    /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
    String entityKey,
    /**
     * #578: the use cases this is the primary scenario of (detail read only). Apart from
     * referencedBy, whose entries (additional scenario of a use case, acceptance criterion of a
     * story) can be removed from here.
     */
    List<EntityReferenceDto> primaryOf
) {
    /** Without the #578 primary use cases. */
    public ScenarioDto(Long id, int version, String name, String text, String scenarioType, String createdBy, List<StepDto> steps, List<EntityReferenceDto> referencedBy, String actorRole, Long actorId, String actorName, String displayName, List<UseCaseReadingDto> readsIn, String primaryActorName, ReviewDto review, String entityKey) {
        this(id, version, name, text, scenarioType, createdBy, steps, referencedBy, actorRole, actorId, actorName, displayName, readsIn, primaryActorName, review, entityKey, null);
    }

    /** Without the #542 key. */
    public ScenarioDto(Long id, int version, String name, String text, String scenarioType, String createdBy, List<StepDto> steps, List<EntityReferenceDto> referencedBy, String actorRole, Long actorId, String actorName, String displayName, List<UseCaseReadingDto> readsIn, String primaryActorName, ReviewDto review) {
        this(id, version, name, text, scenarioType, createdBy, steps, referencedBy, actorRole, actorId, actorName, displayName, readsIn, primaryActorName, review, null);
    }

    /** Without the review status (#501): the builders that don't need it. */
    public ScenarioDto(Long id, int version, String name, String text, String scenarioType, String createdBy, List<StepDto> steps, List<EntityReferenceDto> referencedBy, String actorRole, Long actorId, String actorName, String displayName, List<UseCaseReadingDto> readsIn, String primaryActorName) {
        this(id, version, name, text, scenarioType, createdBy, steps, referencedBy, actorRole, actorId, actorName, displayName, readsIn, primaryActorName, null);
    }
}
