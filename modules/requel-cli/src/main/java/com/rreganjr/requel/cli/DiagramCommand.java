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
package com.rreganjr.requel.cli;

import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.DiagramDto;

import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.Parameters;

/**
 * #575: {@code requel diagram PROJECT usecases|activity|sequence|goals|context|container
 * [--use-case ID|KEY] [--scenario ID] [--goal ID|KEY] [--depth N] [--system ID|KEY]
 * [--format mermaid|plantuml|c4plantuml]} (#585 the C4 views): prints the diagram
 * source (#577 adds the goal graph), ready to save as a
 * {@code .mmd} or {@code .puml} file.
 */
@Command(name = "diagram", description = QueryDescriptions.GET_DIAGRAM)
public class DiagramCommand extends AbstractQueryCommand {

    @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
    String projectName;

    @Parameters(index = "1", paramLabel = "TYPE", description = QueryDescriptions.DIAGRAM_TYPE)
    String type;

    @Option(names = "--use-case", paramLabel = "ID|KEY", description = QueryDescriptions.DIAGRAM_USE_CASE)
    String useCase;

    @Option(names = "--scenario", paramLabel = "ID", description = QueryDescriptions.DIAGRAM_SCENARIO)
    Long scenarioId;

    @Option(names = "--goal", paramLabel = "ID|KEY", description = QueryDescriptions.DIAGRAM_GOAL)
    String goal;

    @Option(names = "--depth", paramLabel = "N", description = QueryDescriptions.DIAGRAM_DEPTH)
    Integer depth;

    @Option(names = "--system", paramLabel = "ID|KEY", description = QueryDescriptions.DIAGRAM_SYSTEM)
    String system;

    @Option(names = "--format", paramLabel = "FORMAT", description = QueryDescriptions.DIAGRAM_FORMAT)
    String format;

    @Override
    protected Object query(QueryGateway gateway) {
        return gateway.getDiagram(projectName, type, useCase, scenarioId, goal, depth, system, format);
    }

    /** Just the source, so the output can be piped into a renderer or a file. */
    @Override
    protected String renderText(Object result) {
        String text = ((DiagramDto) result).text();
        return text.endsWith("\n") ? text.substring(0, text.length() - 1) : text;
    }
}
