/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import com.rreganjr.requel.service.api.CommandDescription;

import jakarta.validation.constraints.NotBlank;

/**
 * Input for re-running the assistants on a whole project (issue #268).
 *
 * @param projectName the project to analyze
 * @param assistantIds #638: the only checks to run, for this run, even one switched off in the
 *        project; ids of the automatic ones in GET /api/projects/{name}/assistants. Left out, the
 *        run follows the project's switches. An empty list is refused.
 */
@CommandDescription("Re-runs the assistants on every goal, story, actor, use case, scenario, step"
        + " and glossary term in the project. The runs are queued and finish in the background;"
        + " findings appear as issues. By default every check the project has switched on runs."
        + " assistantIds limits this one run to the checks it names, even ones the project has"
        + " switched off, and leaves the project's settings and the other checks' issues alone.")
public record AnalyzeProjectInput(
        @NotBlank String projectName,
        List<String> assistantIds
) {

    /** An ordinary run, which follows the project's switches. */
    public AnalyzeProjectInput(String projectName) {
        this(projectName, null);
    }
}
