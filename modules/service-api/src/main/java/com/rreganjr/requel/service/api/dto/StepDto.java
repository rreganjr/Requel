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

/**
 * Represents a single step in a scenario's step list.
 * When isScenario=true, scenarioId points to the sub-scenario and children
 * are not populated here — navigate to /scenarios/{scenarioId} to see them. A plain step has its
 * own page and read, /steps/{id} (#476).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StepDto(
    Long id,
    int version,
    String name,
    String text,
    String scenarioType,
    boolean isScenario,
    Long scenarioId,
    /** #476: the step's (or sub-scenario's) open issues, for the scenario editor's warning icon. */
    int openIssues,
    /** #476: LOW, MEDIUM or HIGH, the highest of those; absent when there are none. */
    String highestOpenSeverity,
    /** #468: PRIMARY_ACTOR, SYSTEM or NAMED; absent when the name itself says who does it. */
    String actorRole,
    /** #468: the actor a NAMED role names. */
    Long actorId,
    String actorName,
    /** #468: the name as it reads with the actor filled in (the name itself when no role). */
    String displayName,
    /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
    String entityKey
) {
    /** Without the #542 key. */
    public StepDto(Long id, int version, String name, String text, String scenarioType, boolean isScenario, Long scenarioId, int openIssues, String highestOpenSeverity, String actorRole, Long actorId, String actorName, String displayName) {
        this(id, version, name, text, scenarioType, isScenario, scenarioId, openIssues, highestOpenSeverity, actorRole, actorId, actorName, displayName, null);
    }
}
