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

import java.util.Set;

import com.rreganjr.requel.project.RestorePart;
import com.rreganjr.requel.service.api.CommandDescription;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * #610: RestoreBaselineOverProject input.
 *
 * @param expectedProjectVersion the project version the caller read; left out, it isn't checked
 * @param restore                the settings to replace as well as the requirements content
 */
@CommandDescription(value = "Restores a baseline (baselineId) over its own project (projectName):"
        + " deletes the project's goals, stories, actors, use cases, scenarios, glossary, solution"
        + " elements, reports, sources and annotations and brings back the baseline's, with their"
        + " keys. A PRE_RESTORE baseline of the project as it is now is taken first, so restoring"
        + " that one undoes it. The project keeps its name and baselines. restore lists the"
        + " settings to replace too, each otherwise kept as it is: STAKEHOLDERS (stakeholders,"
        + " teams and project access), ORGANIZATION, AI_DEFINITIONS, DICTIONARY, IGNORED_FINDINGS."
        + " STAKEHOLDERS and AI_DEFINITIONS can only be restored in the Requel app."
        + " Open document import reviews are discarded. To restore into a new project instead, use"
        + " RestoreBaseline.",
        authorization = "Project[Delete], or a system administrator")
public record RestoreBaselineOverProjectInput(
        @NotBlank String projectName,
        @NotNull Long baselineId,
        Integer expectedProjectVersion,
        Set<RestorePart> restore
) {
}
