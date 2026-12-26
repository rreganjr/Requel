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

import com.rreganjr.requel.service.api.RequiredOnCreate;
import jakarta.validation.constraints.NotBlank;

import java.util.List;
import com.rreganjr.requel.service.api.CommandDescription;
import com.rreganjr.requel.service.api.CommandDescriptions;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;

/**
 * Input for EditScenario. {@code scenarioId} null = create. The {@code steps} array is the whole
 * step list: it replaces what the scenario had, so a step left out of it is removed.
 *
 * <p>Names are unique across both steps and scenarios within a project — they share one table and
 * one {@code (projectordomain_id, name)} constraint — and a name already in use is refused rather
 * than reused (issue #254). Link the existing entity by id instead: a step by its {@code stepId},
 * a nested scenario by its id as {@code stepId} with {@code isScenario} true.
 * <p>
 * On update, a null (or absent) {@code text} or {@code scenarioTypeName} leaves it as it
 * is; an empty {@code text} clears it (issue #316). An absent {@code steps} leaves the step list
 * as it is; a list, even an empty one, replaces it, and a plain step dropped from it is deleted
 * unless another scenario uses it (issue #325).
 * <p>
 * An entry in {@code steps} with only an id links that step without writing to it, and a new entry with
 * {@code copyOfStepId} is a copy that takes a shared step's place (#628; {@link EditStepInput}).
 */
@CommandDescription("Creates or edits a scenario and its list of steps. Pass scenarioId to edit an"
        + " existing scenario, or leave it null to create one."
        + " The steps array is the entire step list and replaces what the scenario had: an entry"
        + " with no stepId creates a step, an entry with a stepId and any other field edits that one,"
        + " an entry with only a stepId (and isScenario) keeps or links it without changing it, and a"
        + " step you leave out is removed from this scenario, and deleted unless another scenario"
        + " also uses it. Leave steps out altogether to keep the step list as it is."
        + " Step and scenario names are unique together within a project. A new entry whose name is"
        + " already taken is refused, not reused, because steps are shared between scenarios and"
        + " editing one through the wrong scenario would change it everywhere. Link the existing"
        + " one instead: send its stepId for a step, or its id as stepId with isScenario true to"
        + " nest an existing scenario. The refusal names the id to use."
        + " To give this scenario its own version of a step that other scenarios share, put a new entry"
        + " with a different name in its place, with copyOfStepId set to the shared step's id: the"
        + " others keep the original, and the save is refused if none of them uses it any more."
        + " A step's (or scenario's) actor can be a role: actorRole PRIMARY_ACTOR (the primary actor of the use case it is shown in), SYSTEM, or NAMED with actorName (an actor in the project); with a role, name is only the action (\"ends the room\") and reads with the actor filled in. NONE clears the role so the wording names the actor; null leaves it as it is. The scenario's own name and each steps entry take actorRole and"
        + " actorName the same way."
        + CommandDescriptions.PARTIAL_UPDATE)
@RequiredOnCreate(id = "scenarioId")
public record EditScenarioInput(
    @NotBlank String projectName,
    Long scenarioId,
    @Size(max = ValidationLimits.ARTIFACT_NAME_MAX, message = ValidationLimits.LENGTH_MESSAGE)
    String name,
    String text,
    String scenarioTypeName,
    Integer version,
    List<EditStepInput> steps,
    String actorRole,
    String actorName
) {}
