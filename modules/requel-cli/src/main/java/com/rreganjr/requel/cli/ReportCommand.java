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
import com.rreganjr.requel.service.api.dto.ReportOutputDto;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.Parameters;

/**
 * {@code requel report <project> <generator> [--tag TAG] [--param NAME=VALUE]... [-o FILE]}
 * (#496): run a report generator and print its document, or write it to a file. With
 * {@code --output json} the document comes wrapped with its media type and extension.
 */
@Command(name = "report", description = QueryDescriptions.RUN_REPORT)
public class ReportCommand extends AbstractQueryCommand {

    @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
    String projectName;

    @Parameters(index = "1", paramLabel = "GENERATOR", description = QueryDescriptions.REPORT_GENERATOR)
    String generator;

    @Option(names = "--tag", paramLabel = "TAG", description = QueryDescriptions.REPORT_TAG)
    String tag;

    @Option(names = "--param", paramLabel = "NAME=VALUE",
            description = "A parameter of the generator; repeat for more.")
    Map<String, String> params = new LinkedHashMap<>();

    @Option(names = {"-o", "--out"}, paramLabel = "FILE",
            description = "Write the document to FILE instead of printing it.")
    Path out;

    @Override
    protected Object query(QueryGateway gateway) {
        Map<String, String> parameters = new LinkedHashMap<>(params);
        if (tag != null) {
            parameters.put("tag", tag);
        }
        return gateway.runReport(projectName, generator, parameters);
    }

    @Override
    protected String renderText(Object result) {
        ReportOutputDto report = (ReportOutputDto) result;
        String content = report.content() == null ? "" : report.content();
        if (out != null) {
            try {
                Files.writeString(out, content, StandardCharsets.UTF_8);
            } catch (IOException e) {
                throw new UncheckedIOException("Could not write " + out + ": " + e.getMessage(), e);
            }
            return "Wrote " + report.name() + " (" + report.mediaType() + ") to " + out;
        }
        // The document ends with its own newline; println adds another.
        return content.endsWith("\n") ? content.substring(0, content.length() - 1) : content;
    }
}
