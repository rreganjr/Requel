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
 * Issue #483: a plain step in the project's step list, which the scenario editor suggests when a
 * new step is named, so an existing step can be reused. {@code usedIn} is the number of scenarios
 * that use the step.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StepSummaryDto(
    Long id,
    String name,
    String text,
    String scenarioType,
    int usedIn,
    /** #505: unresolved issues on the step. */
    int openIssues,
    /** #505: the highest severity among them; absent when there are none. */
    String highestOpenSeverity,
    /** #468: PRIMARY_ACTOR, SYSTEM or NAMED; absent when the name itself says who does it. */
    String actorRole,
    /** #468: the actor a NAMED role names. */
    Long actorId,
    String actorName,
    /** #468: the name as it reads with the actor filled in (the name itself when no role). */
    String displayName,
    /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
    String entityKey,
    /** #628: the names of the scenarios that use the step, in order; {@code usedIn} counts them. */
    List<String> usedInNames
) {
    /** Without the #542 key. */
    public StepSummaryDto(Long id, String name, String text, String scenarioType, int usedIn, int openIssues, String highestOpenSeverity, String actorRole, Long actorId, String actorName, String displayName) {
        this(id, name, text, scenarioType, usedIn, openIssues, highestOpenSeverity, actorRole, actorId, actorName, displayName, null, null);
    }
}
