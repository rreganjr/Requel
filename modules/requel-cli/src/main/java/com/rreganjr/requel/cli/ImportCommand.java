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
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.gateway.rest.RestCommandGateway;
import com.rreganjr.requel.gateway.rest.RestQueryGateway;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;

import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.ParentCommand;

/**
 * #503: {@code requel import start|show|apply}: import requirements from a text or Markdown file.
 * The candidates can also be reviewed one by one with the typed {@code DecideImportCandidates}
 * command, or in the web app.
 */
@Command(name = "import", description = "Import requirements from a text or Markdown document:"
        + " start extracts candidates with the project's AI provider, show lists them, apply"
        + " creates the accepted ones.",
        subcommands = { ImportCommand.Start.class, ImportCommand.Show.class,
                ImportCommand.Apply.class })
public class ImportCommand implements Runnable {

    @ParentCommand
    RequelCli parent;

    /** Test seams: when set, used instead of building REST-backed gateways from the parent. */
    CommandGateway commandGatewayOverride;
    QueryGateway queryGatewayOverride;

    private final ObjectMapper mapper = new ObjectMapper();

    @Override
    public void run() {
        System.err.println("Use: requel import start|show|apply (requel import --help)");
    }

    CommandGateway commands() {
        return commandGatewayOverride != null ? commandGatewayOverride
                : new RestCommandGateway(parent.url, parent.tokenSource());
    }

    QueryGateway queries() {
        return queryGatewayOverride != null ? queryGatewayOverride
                : new RestQueryGateway(parent.url, parent.tokenSource());
    }

    boolean json() {
        return parent.output == OutputFormat.JSON;
    }

    void printJson(Object value) {
        try {
            System.out.println(mapper.writerWithDefaultPrettyPrinter().writeValueAsString(value));
        } catch (JsonProcessingException e) {
            System.out.println(String.valueOf(value));
        }
    }

    /** The media type of a file, by its extension. */
    static String mediaType(Path file) {
        String name = file.getFileName().toString().toLowerCase(Locale.ROOT);
        if (name.endsWith(".md") || name.endsWith(".markdown")) {
            return "text/markdown";
        }
        if (name.endsWith(".txt") || name.endsWith(".text")) {
            return "text/plain";
        }
        if (name.endsWith(".docx")) {
            return DOCX;
        }
        if (name.endsWith(".pdf")) {
            return PDF;
        }
        return null;
    }

    /** #563: Word and PDF, sent as base64 bytes for the server to read. */
    static final String DOCX =
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    static final String PDF = "application/pdf";

    static String summary(ImportSessionDto s) {
        StringBuilder sb = new StringBuilder("Import #").append(s.id()).append(" \"")
                .append(s.sourceTitle()).append('"')
                .append("PROPOSE".equals(s.mode()) ? " (drafted from an idea)" : "")
                .append(": ").append(s.status());
        if (s.errorSummary() != null) {
            sb.append(" (").append(s.errorSummary()).append(')');
        }
        if (!"EXTRACTING".equals(s.status())) {
            sb.append(", ").append(s.candidateCount()).append(" candidates (")
                    .append(s.accepted()).append(" accepted, ").append(s.rejected())
                    .append(" rejected, ").append(s.pending()).append(" pending)");
        }
        return sb.toString();
    }

    /** {@code requel import start --project P --file F [--title T] [--mode M] [--wait]}. */
    @Command(name = "start", description = "Start importing a .md or .txt file into a project,"
            + " or (--mode propose) drafting requirements from the rough idea it holds.")
    static class Start implements Callable<Integer> {

        @ParentCommand
        ImportCommand parent;

        @Option(names = { "--project", "-p" }, required = true, paramLabel = "NAME",
                description = "Target project name.")
        String project;

        @Option(names = "--file", required = true, paramLabel = "FILE",
                description = "The document: a Markdown (.md), text (.txt), Word (.docx) or PDF"
                        + " (.pdf) file.")
        Path file;

        @Option(names = "--title", paramLabel = "TITLE",
                description = "The document's title, which entities are linked to (default:"
                        + " the file name). Use the same title to re-import a revised version.")
        String title;

        @Option(names = "--mode", paramLabel = "MODE", defaultValue = "extract",
                description = "extract (default): the requirements the document states. propose:"
                        + " the requirements a rough idea implies, each quoting the idea or"
                        + " marked inferred with the assumption it rests on.")
        String mode;

        @Option(names = "--wait", description = "Wait for the extraction to finish.")
        boolean waitForIt;

        @Option(names = "--timeout", paramLabel = "SECONDS", defaultValue = "600",
                description = "With --wait, how long to wait (default ${DEFAULT-VALUE}).")
        int timeoutSeconds;

        /** Test seam: the pause between reads while waiting. */
        long pollMillis = 2_000;

        @Override
        public Integer call() {
            String normalizedMode = mode == null ? "EXTRACT" : mode.strip().toUpperCase(Locale.ROOT);
            if (!normalizedMode.equals("EXTRACT") && !normalizedMode.equals("PROPOSE")) {
                System.err.println("--mode must be extract or propose, not " + mode);
                return ExitCode.USAGE;
            }
            String mediaType = mediaType(file);
            if (mediaType == null) {
                System.err.println("Only .md, .txt, .docx and .pdf files can be imported"
                        + (file.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".doc")
                                ? " (save a .doc as .docx in Word)" : "") + ": " + file);
                return ExitCode.USAGE;
            }
            Map<String, Object> input = new HashMap<>();
            try {
                if (DOCX.equals(mediaType) || PDF.equals(mediaType)) {
                    input.put("contentBase64",
                            Base64.getEncoder().encodeToString(Files.readAllBytes(file)));
                } else {
                    input.put("text", Files.readString(file, StandardCharsets.UTF_8));
                }
            } catch (IOException e) {
                System.err.println("Could not read " + file + ": " + e.getMessage());
                return ExitCode.USAGE;
            }
            input.put("projectName", project);
            input.put("sourceTitle", title != null ? title : file.getFileName().toString());
            input.put("mediaType", mediaType);
            input.put("fileName", file.getFileName().toString());
            input.put("mode", normalizedMode);
            try {
                ImportSessionDto session = parent.mapper.convertValue(parent.commands()
                        .execute(new GatewayRequest("StartDocumentImport", input)).result(),
                        ImportSessionDto.class);
                if (waitForIt) {
                    long deadline = System.currentTimeMillis() + timeoutSeconds * 1000L;
                    QueryGateway queries = parent.queries();
                    while ("EXTRACTING".equals(session.status())
                            && System.currentTimeMillis() < deadline) {
                        Thread.sleep(pollMillis);
                        session = queries.getImportSession(project, session.id());
                    }
                }
                if (parent.json()) {
                    parent.printJson(session);
                } else {
                    System.out.println(summary(session));
                    if ("READY".equals(session.status())) {
                        System.out.println("Review with: requel import show --project \"" + project
                                + "\" --session " + session.id());
                    }
                }
                return "FAILED".equals(session.status()) ? ExitCode.REQUEST_ERROR : ExitCode.SUCCESS;
            } catch (GatewayException e) {
                parent.parent.printError(e);
                return ExitCode.forKind(e.getKind());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return ExitCode.REQUEST_ERROR;
            }
        }
    }

    /** {@code requel import show --project P --session ID}. */
    @Command(name = "show", description = "List an import's candidates and their decisions.")
    static class Show implements Callable<Integer> {

        @ParentCommand
        ImportCommand parent;

        @Option(names = { "--project", "-p" }, required = true, paramLabel = "NAME",
                description = "Project name.")
        String project;

        @Option(names = "--session", required = true, paramLabel = "ID",
                description = "The import session's id.")
        Long session;

        @Override
        public Integer call() {
            ImportSessionDto s = parent.queries().getImportSession(project, session);
            if (parent.json()) {
                parent.printJson(s);
                return ExitCode.SUCCESS;
            }
            System.out.println(summary(s));
            for (String warning : s.warnings()) {
                System.out.println("  ! " + warning);
            }
            for (ImportCandidateDto c : s.candidates()) {
                System.out.println("  #" + c.id() + "  " + c.decision() + "  " + c.entityType()
                        + " \"" + c.name() + "\"" + (c.matchedEntityId() != null
                                ? "  (updates " + c.entityType() + " " + c.matchedEntityId() + ")"
                                : "")
                        + (c.inferred() ? "  [inferred]"
                                : c.excerptFound() ? "" : "  [excerpt not in the document]")
                        + (c.applyStatus() != null ? "  -> " + c.applyStatus() : ""));
                if (c.assumption() != null && !c.assumption().isBlank()) {
                    System.out.println("      assumes: " + c.assumption());
                }
            }
            return ExitCode.SUCCESS;
        }
    }

    /** {@code requel import apply --project P --session ID [--accept-all]}. */
    @Command(name = "apply", description = "Create the accepted candidates of an import.")
    static class Apply implements Callable<Integer> {

        @ParentCommand
        ImportCommand parent;

        @Option(names = { "--project", "-p" }, required = true, paramLabel = "NAME",
                description = "Project name.")
        String project;

        @Option(names = "--session", required = true, paramLabel = "ID",
                description = "The import session's id.")
        Long session;

        @Option(names = "--accept-all", description = "Accept every pending candidate first.")
        boolean acceptAll;

        @Override
        public Integer call() {
            try {
                CommandGateway commands = parent.commands();
                if (acceptAll) {
                    List<Long> pending = parent.queries().getImportSession(project, session)
                            .candidates().stream()
                            .filter(c -> "PENDING".equals(c.decision()))
                            .map(ImportCandidateDto::id).toList();
                    if (!pending.isEmpty()) {
                        Map<String, Object> decide = new HashMap<>();
                        decide.put("projectName", project);
                        decide.put("sessionId", session);
                        decide.put("candidateIds", pending);
                        decide.put("decision", "ACCEPTED");
                        commands.execute(new GatewayRequest("DecideImportCandidates", decide));
                    }
                }
                ApplyDocumentImportResultDto result = parent.mapper.convertValue(commands.execute(
                        new GatewayRequest("ApplyDocumentImport", Map.of("projectName", project,
                                "sessionId", session))).result(),
                        ApplyDocumentImportResultDto.class);
                if (parent.json()) {
                    parent.printJson(result);
                } else {
                    System.out.println("Created " + result.created() + ", updated "
                            + result.updated() + ", unchanged " + result.unchanged()
                            + ", conflicts " + result.conflicts() + ", ambiguous "
                            + result.ambiguous() + ", refused " + result.refused() + ", failed "
                            + result.failed() + (result.sessionKept()
                                    ? ". The import is kept until its conflicts are resolved."
                                    : "."));
                    for (ImportCandidateDto c : result.candidates()) {
                        if (c.applyMessage() != null) {
                            System.out.println("  #" + c.id() + " " + c.entityType() + " \""
                                    + c.name() + "\": " + c.applyStatus() + " - "
                                    + c.applyMessage());
                        }
                    }
                }
                return result.refused() + result.failed() > 0 ? ExitCode.REQUEST_ERROR
                        : ExitCode.SUCCESS;
            } catch (GatewayException e) {
                parent.parent.printError(e);
                return ExitCode.forKind(e.getKind());
            }
        }
    }
}
