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

import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;

/**
 * One entry in the steps list when saving a scenario.
 * stepId=null means create new. isScenario=true means this step is a sub-scenario;
 * the registrar will use EditScenarioCommand instead of EditScenarioStepCommand.
 * <p>
 * On update, a null (or absent) {@code name}, {@code text} or {@code scenarioTypeName}
 * leaves it as it is; an empty {@code text} clears it (issue #316).
 * <p>
 * #468: {@code actorRole} says who does the step: PRIMARY_ACTOR (the use case's primary actor),
 * SYSTEM, NAMED (with {@code actorName}, an actor in the project), or NONE when the wording names
 * the actor. With a role, {@code name} is only the action ("ends the room"). Null leaves it as it is.
 * <p>
 * #628: an entry with a {@code stepId} and none of the content fields ({@code name}, {@code text},
 * {@code scenarioTypeName}, {@code actorRole}, {@code actorName}) is a reference: it puts that step or
 * sub-scenario in its place in the list and writes nothing to it. {@code copyOfStepId} is for a new
 * step that takes the place of a shared one: the save is refused (409 {@code SHARED_STEP_CHANGED})
 * when that step has left the scenario or no other scenario uses it any more.
 */
public record EditStepInput(
    Long stepId,
    @Size(max = ValidationLimits.ARTIFACT_NAME_MAX, message = ValidationLimits.LENGTH_MESSAGE)
    String name,
    String text,
    String scenarioTypeName,
    boolean isScenario,
    String actorRole,
    String actorName,
    Long copyOfStepId
) {
    /** Without the #628 copy. */
    public EditStepInput(Long stepId, String name, String text, String scenarioTypeName, boolean isScenario,
            String actorRole, String actorName) {
        this(stepId, name, text, scenarioTypeName, isScenario, actorRole, actorName, null);
    }

    /** #628: whether this only puts an existing step in its place, with nothing to write to it. */
    public boolean referenceOnly() {
        return stepId != null && name == null && text == null && scenarioTypeName == null
                && actorRole == null && actorName == null;
    }
}
