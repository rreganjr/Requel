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

import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayFile;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.gateway.rest.RestCommandGateway;
import com.rreganjr.requel.service.api.dto.BaselineDto;
import com.rreganjr.requel.service.api.dto.BaselineHistoryImportDto;
import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.text.SimpleDateFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;
import picocli.CommandLine.Parameters;
import picocli.CommandLine.ParentCommand;

/**
 * {@code requel baselines <project>} (#500): the project's baselines, newest first. #649:
 * {@code requel baselines export <project> <file>} and {@code requel baselines import <project>
 * <file>} write the whole history to an archive and read one back.
 */
@Command(name = "baselines", description = QueryDescriptions.LIST_BASELINES,
        subcommands = { BaselinesCommand.Export.class, BaselinesCommand.Import.class })
public class BaselinesCommand extends AbstractQueryCommand {

    /** Not required by picocli, which would then ask for it before export and import too. */
    @Parameters(index = "0", arity = "0..1", paramLabel = "PROJECT",
            description = QueryDescriptions.PROJECT_NAME)
    String projectName;

    /** Test seam: when set, used instead of a REST-backed gateway. */
    CommandGateway commandGatewayOverride;

    @Override
    public Integer call() {
        if (projectName == null) {
            System.err.println("Missing PROJECT. Use: requel baselines PROJECT, or requel baselines"
                    + " export|import PROJECT FILE. For a project named export or import: requel"
                    + " baselines -- PROJECT");
            return ExitCode.USAGE;
        }
        return super.call();
    }

    @Override
    protected Object query(QueryGateway gateway) {
        return gateway.listBaselines(projectName);
    }

    @Override
    @SuppressWarnings("unchecked")
    protected String renderText(Object result) {
        List<BaselineDto> baselines = (List<BaselineDto>) result;
        if (baselines.isEmpty()) {
            return "No baselines.";
        }
        SimpleDateFormat when = new SimpleDateFormat("yyyy-MM-dd HH:mm");
        StringBuilder sb = new StringBuilder();
        for (BaselineDto b : baselines) {
            if (sb.length() > 0) {
                sb.append('\n');
            }
            sb.append('#').append(b.id()).append("  ")
                    .append(b.createdAt() == null ? "" : when.format(b.createdAt())).append("  ")
                    .append(b.name() != null ? b.name() : "Automatic").append("  (")
                    .append(b.trigger())
                    .append(b.createdBy() != null ? ", " + b.createdBy()
                            : b.createdByName() != null ? ", " + b.createdByName() : "")
                    .append(", ").append(b.sizeBytes()).append(" bytes")
                    .append(b.importedAt() != null ? ", imported)" : ")");
        }
        return sb.toString();
    }

    /** {@code requel baselines export PROJECT FILE} (#649). */
    @Command(name = "export", description = "Write a project's whole baseline history, every baseline"
            + " with its name, reason, date and taker, to one zip file. Replaces FILE only once the"
            + " whole archive has arrived. Bring it back with requel baselines import.")
    static class Export implements Callable<Integer> {

        @ParentCommand
        BaselinesCommand baselines;

        @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
        String projectName;

        @Parameters(index = "1", paramLabel = "FILE", description = "The archive to write (.zip).")
        Path file;

        @Override
        public Integer call() {
            if (Files.isDirectory(file)) {
                System.err.println(file + " is a folder. Give the archive a name in it.");
                return ExitCode.USAGE;
            }
            AbstractQueryCommand query = new AbstractQueryCommand() {
                @Override
                protected Object query(QueryGateway gateway) {
                    try {
                        return Map.of("file", file.toString(), "bytes", write(gateway));
                    } catch (IOException e) {
                        throw new UncheckedIOException(e);
                    }
                }

                @Override
                protected String renderText(Object result) {
                    return "Wrote the baseline history of " + projectName + " to " + file + " ("
                            + ((Map<?, ?>) result).get("bytes") + " bytes).";
                }
            };
            query.parent = baselines.parent;
            query.queryOverride = baselines.queryOverride;
            try {
                return query.call();
            } catch (UncheckedIOException e) {
                System.err.println("Could not write " + file + ": " + e.getCause().getMessage());
                return ExitCode.REQUEST_ERROR;
            }
        }

        /** To a file beside it first, so a download that fails leaves the last backup alone. */
        private long write(QueryGateway gateway) throws IOException {
            Path part = file.resolveSibling(file.getFileName() + "."
                    + Long.toHexString(System.nanoTime()) + ".part");
            try {
                try (OutputStream out = Files.newOutputStream(part)) {
                    gateway.exportBaselineHistory(projectName, out);
                }
                long bytes = Files.size(part);
                Files.move(part, file, StandardCopyOption.REPLACE_EXISTING);
                return bytes;
            } finally {
                Files.deleteIfExists(part);
            }
        }
    }

    /** {@code requel baselines import PROJECT FILE} (#649). */
    @Command(name = "import", description = "Import an archive written by requel baselines export into"
            + " a project, on any server. Baselines the project already has are skipped, and the"
            + " project itself doesn't change.")
    static class Import implements Callable<Integer> {

        /** A server drops the connection on a larger upload, so its reason may never arrive. */
        private static final long DEFAULT_LIMIT = 100L * 1024 * 1024;

        @ParentCommand
        BaselinesCommand baselines;

        @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
        String projectName;

        @Parameters(index = "1", paramLabel = "FILE", description = "The archive (.zip).")
        Path file;

        @Option(names = "--other-project", description = "Import an archive that was exported from a"
                + " project with another name.")
        boolean otherProject;

        @Override
        public Integer call() {
            RequelCli cli = baselines.parent;
            CommandGateway gateway = baselines.commandGatewayOverride != null
                    ? baselines.commandGatewayOverride
                    : new RestCommandGateway(cli.url, cli.tokenSource());
            GatewayFile archive;
            try {
                archive = GatewayFile.of(file);
            } catch (IOException e) {
                System.err.println("Could not read " + file + ": " + e.getMessage());
                return ExitCode.USAGE;
            }
            ObjectMapper mapper = JsonMapper.builderWithJackson2Defaults().build();
            try {
                BaselineHistoryImportDto result = mapper.convertValue(gateway.execute(
                        new GatewayRequest("ImportBaselineHistory", Map.of("projectName", projectName,
                                "confirmOtherProject", otherProject), null, archive)).result(),
                        BaselineHistoryImportDto.class);
                System.out.println(cli.output == OutputFormat.JSON ? baselines.json(result)
                        : describe(result));
                return result.refused().isEmpty() ? ExitCode.SUCCESS : ExitCode.REQUEST_ERROR;
            } catch (GatewayException e) {
                cli.printError(e);
                if (e.getKind() == GatewayException.Kind.CONFLICT && !otherProject) {
                    System.err.println("Use --other-project to import it anyway.");
                }
                if (e.getKind() == GatewayException.Kind.EXECUTION_ERROR && archive.size() > DEFAULT_LIMIT) {
                    System.err.println("The archive is over 100 MB, which a server refuses unless its limit"
                            + " was raised (REQUEL_BASELINES_IMPORT_MAX_BYTES).");
                }
                return ExitCode.forKind(e.getKind());
            }
        }

        static String describe(BaselineHistoryImportDto result) {
            StringBuilder sb = new StringBuilder();
            if (result.imported() == 0 && result.alreadyThere() > 0) {
                sb.append("Nothing new to import. ").append(result.projectName()).append(" already has ")
                        .append(count(result.alreadyThere())).append(" from this archive.");
            } else {
                sb.append("Imported ").append(count(result.imported())).append(" into ")
                        .append(result.projectName()).append('.');
                if (result.alreadyThere() > 0) {
                    sb.append(" It already had ").append(result.alreadyThere()).append('.');
                }
            }
            if (result.toBePruned() > 0) {
                sb.append("\nA project keeps ").append(result.automaticKept())
                        .append(" automatic baselines, so its next one removes the oldest ")
                        .append(result.toBePruned()).append(". Name any you want to keep.");
            }
            for (BaselineHistoryImportDto.RefusedBaselineDto refused : result.refused()) {
                sb.append("\nNot imported: ").append(refused.baseline()).append(". ")
                        .append(refused.reason());
            }
            return sb.toString();
        }

        private static String count(int n) {
            return n == 1 ? "1 baseline" : n + " baselines";
        }
    }
}
