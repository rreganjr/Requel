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
import com.rreganjr.requel.service.api.dto.BaselineDiffDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.EntityChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.IssueChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.TextSegmentDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import java.util.List;
import java.util.stream.Collectors;
import picocli.CommandLine.Command;
import picocli.CommandLine.Parameters;

/**
 * {@code requel baseline-diff <project> <from> [<to>]} (#500): what changed from baseline
 * {@code from} to {@code to} (default: now), one line per change, grouped by type, then the
 * issues. In a text diff, removed words are shown as {@code [-...-]} and added ones as
 * {@code {+...+}}.
 */
@Command(name = "baseline-diff", description = QueryDescriptions.DIFF_BASELINES)
public class BaselineDiffCommand extends AbstractQueryCommand {

    @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
    String projectName;

    @Parameters(index = "1", paramLabel = "FROM", description = QueryDescriptions.BASELINE_FROM)
    Long from;

    @Parameters(index = "2", paramLabel = "TO", arity = "0..1", defaultValue = "now",
            description = QueryDescriptions.BASELINE_TO)
    String to;

    @Override
    protected Object query(QueryGateway gateway) {
        return gateway.diffBaselines(projectName, from, to);
    }

    @Override
    protected String renderText(Object result) {
        BaselineDiffDto diff = (BaselineDiffDto) result;
        StringBuilder sb = new StringBuilder("From baseline #").append(diff.from().id())
                .append(" to ").append(diff.to() == null ? "now" : "baseline #" + diff.to().id());
        if (diff.entities().isEmpty() && diff.issues().isEmpty()) {
            return sb.append("\n  No changes.").toString();
        }
        String type = null;
        for (EntityChangeDto change : diff.entities()) {
            if (!change.type().equals(type)) {
                type = change.type();
                sb.append("\n").append(type);
            }
            sb.append("\n  ").append(change.change()).append(' ').append(type).append(" #")
                    .append(change.id()).append(' ').append(change.name());
            if (!change.nameDiff().isEmpty()) {
                sb.append("\n    name: ").append(render(change.nameDiff()));
            }
            if (!change.textDiff().isEmpty()) {
                sb.append("\n    text: ").append(render(change.textDiff()));
            }
            appendRefs(sb, "links added", change.linksAdded());
            appendRefs(sb, "links removed", change.linksRemoved());
            if (change.reviewStatusTo() != null) {
                sb.append("\n    review: ").append(change.reviewStatusFrom()).append(" -> ")
                        .append(change.reviewStatusTo());
            }
        }
        if (!diff.issues().isEmpty()) {
            sb.append("\nIssues");
            for (IssueChangeDto issue : diff.issues()) {
                sb.append("\n  ").append(issue.change()).append(" #").append(issue.id()).append(' ')
                        .append(issue.text() == null ? "" : issue.text().strip());
                if (!issue.on().isEmpty()) {
                    sb.append("  (on ").append(issue.on().stream()
                            .map(e -> e.entityType() + " " + e.name())
                            .collect(Collectors.joining(", "))).append(')');
                }
            }
        }
        return sb.toString();
    }

    static String render(List<TextSegmentDto> segments) {
        return segments.stream().map(s -> switch (s.op()) {
            case "ADDED" -> "{+" + s.text() + "+}";
            case "REMOVED" -> "[-" + s.text() + "-]";
            default -> s.text();
        }).collect(Collectors.joining(" "));
    }

    private static void appendRefs(StringBuilder sb, String label, List<EntityReferenceDto> refs) {
        if (!refs.isEmpty()) {
            sb.append("\n    ").append(label).append(": ").append(refs.stream()
                    .map(r -> r.entityType() + " " + r.name()).collect(Collectors.joining(", ")));
        }
    }
}
