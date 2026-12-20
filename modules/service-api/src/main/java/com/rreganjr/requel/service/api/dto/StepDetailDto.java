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

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Issue #476: a plain step on its own, for the step page: its fields, and the scenarios that use
 * it. A step can be shared, and an edit changes it in every scenario in {@code usedIn}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StepDetailDto(
    Long id,
    int version,
    String name,
    String text,
    String scenarioType,
    String createdBy,
    List<EntityReferenceDto> usedIn,
    /** #468: PRIMARY_ACTOR, SYSTEM or NAMED; absent when the name itself says who does it. */
    String actorRole,
    /** #468: the actor a NAMED role names. */
    Long actorId,
    String actorName,
    /** #468: the name as it reads with the actor filled in (the name itself when no role). */
    String displayName,
    /** #468: how the name reads in each use case the step is in, by use case name. */
    List<UseCaseReadingDto> readsIn,
    /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
    String entityKey
) {
    /** Without the #542 key. */
    public StepDetailDto(Long id, int version, String name, String text, String scenarioType, String createdBy, List<EntityReferenceDto> usedIn, String actorRole, Long actorId, String actorName, String displayName, List<UseCaseReadingDto> readsIn) {
        this(id, version, name, text, scenarioType, createdBy, usedIn, actorRole, actorId, actorName, displayName, readsIn, null);
    }
}
