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

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import com.rreganjr.requel.domain.format.DomainCheck;
import com.rreganjr.requel.domain.format.DomainFileChecker;
import com.rreganjr.requel.domain.format.DomainProblem;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.gateway.rest.RestCommandGateway;
import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntitiesDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntityDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainOptionDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainQuestionDto;
import com.rreganjr.requel.service.api.dto.DomainLoadResultDto;

import picocli.CommandLine.Command;
import picocli.CommandLine.Parameters;
import picocli.CommandLine.ParentCommand;

/**
 * {@code requel domain show KEY} and {@code requel domain load FILE} (#514), and
 * {@code requel domain validate FILE} (#517).
 */
@Command(name = "domain", description = "Show a domain, check a domain file, or load one (system"
        + " administrators).",
        subcommands = { DomainCommand.Show.class, DomainCommand.Validate.class, DomainCommand.Load.class })
public class DomainCommand implements Runnable {

    @ParentCommand
    RequelCli parent;

    CommandGateway commandGatewayOverride;

    private final ObjectMapper mapper = JsonMapper.builderWithJackson2Defaults().build();

    @Override
    public void run() {
        System.err.println("Use: requel domain show|load (requel domain --help)");
    }

    CommandGateway commands() {
        return commandGatewayOverride != null ? commandGatewayOverride
                : new RestCommandGateway(parent.url, parent.tokenSource());
    }

    /** {@code requel domain show KEY}. */
    @Command(name = "show", description = QueryDescriptions.GET_DOMAIN)
    static class Show implements Callable<Integer> {

        @ParentCommand
        DomainCommand domainParent;

        @Parameters(index = "0", paramLabel = "KEY", description = QueryDescriptions.DOMAIN_KEY)
        String key;

        /** Test seam, as AbstractQueryCommand's. */
        QueryGateway queryOverride;

        @Override
        public Integer call() {
            AbstractQueryCommand query = new AbstractQueryCommand() {
                @Override
                protected Object query(QueryGateway gateway) {
                    return gateway.getDomain(key);
                }

                @Override
                protected String renderText(Object result) {
                    return render((DomainDto) result);
                }
            };
            query.parent = domainParent.parent;
            query.queryOverride = queryOverride;
            return query.call();
        }

        static String render(DomainDto domain) {
            StringBuilder sb = new StringBuilder();
            sb.append(domain.name()).append("  (").append(domain.key()).append(" v")
                    .append(domain.version()).append(')');
            if (domain.description() != null && !domain.description().isBlank()) {
                sb.append('\n').append(domain.description());
            }
            sb.append("\n\nBase set:");
            entities(sb, domain.base(), "  ");
            if (!domain.questions().isEmpty()) {
                sb.append("\n\nQuestions:");
                for (DomainQuestionDto question : domain.questions()) {
                    question(sb, question, "  ");
                }
            }
            return sb.toString();
        }

        static void question(StringBuilder sb, DomainQuestionDto question, String indent) {
            sb.append('\n').append(indent).append("? [").append(question.severity()).append("] ")
                    .append(question.text());
            if (question.openText()) { // #647
                sb.append('\n').append(indent).append("  = answered in writing")
                        .append("STAKEHOLDER_NAME".equals(question.fills()) ? ", can fill a stakeholder's name" : "");
            }
            for (DomainOptionDto option : question.options()) {
                sb.append('\n').append(indent).append("  - ").append(option.text());
                entities(sb, option.adds(), indent + "      + ");
                for (DomainQuestionDto raised : option.questions()) {
                    question(sb, raised, indent + "    ");
                }
            }
        }

        static void entities(StringBuilder sb, DomainEntitiesDto entities, String indent) {
            for (List<DomainEntityDto> list : List.of(entities.goals(), entities.actors(),
                    entities.stories(), entities.useCases(), entities.scenarios(),
                    entities.glossaryTerms(), entities.stakeholders(), entities.solutionElements(),
                    entities.modelRelationships())) {
                for (DomainEntityDto entity : list) {
                    sb.append('\n').append(indent).append(label(entity.type())).append(' ')
                            .append(entity.name());
                    if ("SOLUTION_ELEMENT".equals(entity.type())) { // #645
                        sb.append(" (").append(entity.kind())
                                .append(entity.parent() == null ? "" : " in " + entity.parent()).append(')');
                    }
                    if (!entity.tags().isEmpty()) {
                        sb.append("  ").append(entity.tags());
                    }
                }
            }
        }

        private static String label(String type) {
            return switch (type) {
                case "GOAL" -> "Goal:";
                case "ACTOR" -> "Actor:";
                case "STORY" -> "Story:";
                case "USE_CASE" -> "Use case:";
                case "SCENARIO" -> "Scenario:";
                case "GLOSSARY_TERM" -> "Term:";
                case "STAKEHOLDER" -> "Stakeholder:";
                case "SOLUTION_ELEMENT" -> "Element:";
                case "MODEL_RELATIONSHIP" -> "Relationship:";
                default -> type + ":";
            };
        }
    }

    /**
     * {@code requel domain validate FILE} (#517): checks a domain file against domain.xsd and the
     * rules the server's loader applies, here, without a server or a login. Prints
     * {@code FILE:LINE: message} for each problem.
     */
    @Command(name = "validate", description = "Check a domain file against domain.xsd and the loader's"
            + " rules (refs, steps, primary actors, empty questions, follow-on cycles), offline. Prints"
            + " FILE:LINE: message for each problem. Another domain's name and the loaded version are"
            + " checked by the server when the file is loaded.")
    static class Validate implements Callable<Integer> {

        @ParentCommand
        DomainCommand parent;

        @Parameters(index = "0", paramLabel = "FILE", description = "The domain file (.xml).")
        Path file;

        @Override
        public Integer call() {
            byte[] xml;
            try {
                xml = Files.readAllBytes(file);
            } catch (IOException e) {
                System.err.println("Could not read " + file + ": " + e.getMessage());
                return ExitCode.USAGE;
            }
            DomainCheck check = DomainFileChecker.check(xml);
            if (parent != null && parent.parent != null && parent.parent.output == OutputFormat.JSON) {
                try {
                    Map<String, Object> out = new java.util.LinkedHashMap<>();
                    out.put("file", file.toString());
                    out.put("valid", check.valid());
                    out.put("key", check.key());
                    out.put("version", check.version());
                    out.put("problems", check.problems());
                    System.out.println(parent.mapper.writerWithDefaultPrettyPrinter()
                            .writeValueAsString(out));
                } catch (JacksonException e) {
                    System.out.println(check);
                }
            } else if (check.valid()) {
                System.out.println(file + " is a valid domain file (" + check.key() + " v"
                        + check.version() + ").");
            } else {
                for (DomainProblem problem : check.problems()) {
                    System.out.println(file + ":" + (problem.line() > 0 ? problem.line() + ": " : " ")
                            + problem.message());
                }
            }
            return check.valid() ? ExitCode.SUCCESS : ExitCode.REQUEST_ERROR;
        }
    }

    /** {@code requel domain load FILE}. */
    @Command(name = "load", description = "Load a domain file (system administrators): a newer"
            + " version replaces the loaded one; the same or an older version changes nothing.")
    static class Load implements Callable<Integer> {

        @ParentCommand
        DomainCommand parent;

        @Parameters(index = "0", paramLabel = "FILE", description = "The domain file (.xml).")
        Path file;

        @Override
        public Integer call() {
            String content;
            try {
                content = Base64.getEncoder().encodeToString(Files.readAllBytes(file));
            } catch (IOException e) {
                System.err.println("Could not read " + file + ": " + e.getMessage());
                return ExitCode.USAGE;
            }
            try {
                DomainLoadResultDto result = parent.mapper.convertValue(parent.commands()
                        .execute(new GatewayRequest("LoadDomain", Map.of("contentBase64", content)))
                        .result(), DomainLoadResultDto.class);
                if (parent.parent.output == OutputFormat.JSON) {
                    try {
                        System.out.println(parent.mapper.writerWithDefaultPrettyPrinter()
                                .writeValueAsString(result));
                    } catch (JacksonException e) {
                        System.out.println(result);
                    }
                } else {
                    System.out.println(describe(result));
                }
                return ExitCode.SUCCESS;
            } catch (GatewayException e) {
                parent.parent.printError(e);
                return ExitCode.forKind(e.getKind());
            }
        }

        static String describe(DomainLoadResultDto result) {
            return switch (result.outcome()) {
                case "LOADED" -> "Loaded " + result.key() + " v" + result.version() + ".";
                case "REPLACED" -> "Loaded " + result.key() + " v" + result.version()
                        + ", replacing v" + result.previousVersion() + ".";
                case "UNCHANGED" -> result.key() + " v" + result.version()
                        + " is already loaded; nothing changed.";
                case "OLDER" -> result.key() + " v" + result.previousVersion()
                        + " is loaded, newer than v" + result.version() + "; nothing changed.";
                default -> result.key() + " v" + result.version() + ": " + result.outcome();
            };
        }
    }
}
