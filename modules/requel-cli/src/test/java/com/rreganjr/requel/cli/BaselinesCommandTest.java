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

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.GatewayResult;
import com.rreganjr.requel.gateway.QueryGateway;

import picocli.CommandLine;

/** #649: {@code requel baselines export} and {@code import}, parsed as they are typed. */
class BaselinesCommandTest {

    @TempDir
    Path dir;

    private final QueryGateway queries = mock(QueryGateway.class);
    private final List<GatewayRequest> sent = new ArrayList<>();
    private CommandGateway commands;
    private String out;
    private String err;

    @Test
    void exportWritesTheArchive() throws Exception {
        doAnswer(call -> {
            call.getArgument(1, OutputStream.class).write(new byte[] { 1, 2, 3 });
            return null;
        }).when(queries).exportBaselineHistory(eq("My Demo"), any());
        Path file = dir.resolve("demo.zip");

        assertThat(run("export", "My Demo", file.toString())).isEqualTo(ExitCode.SUCCESS);

        assertThat(Files.readAllBytes(file)).containsExactly(1, 2, 3);
        assertThat(out).contains("Wrote the baseline history of My Demo to " + file + " (3 bytes).");
        assertThat(files()).containsExactly("demo.zip");
    }

    /** A scheduled backup that fails must not cost the last good one. */
    @Test
    void anExportThatFailsLeavesTheLastArchiveAlone() throws Exception {
        Path file = Files.write(dir.resolve("demo.zip"), new byte[] { 9 });
        doAnswer(call -> {
            call.getArgument(1, OutputStream.class).write(1);
            throw new IOException("disk full");
        }).when(queries).exportBaselineHistory(eq("Dropped"), any());
        doAnswer(call -> {
            throw new RestClientResponseException("403", HttpStatusCode.valueOf(403), "Forbidden",
                    null, new byte[0], null);
        }).when(queries).exportBaselineHistory(eq("Secret"), any());

        assertThat(run("export", "Dropped", file.toString())).isEqualTo(ExitCode.REQUEST_ERROR);
        assertThat(err).contains("disk full");
        assertThat(run("export", "Secret", file.toString())).isEqualTo(ExitCode.AUTH);
        assertThat(run("export", "Dropped", dir.toString())).isEqualTo(ExitCode.USAGE);
        assertThat(run("export", "Dropped", dir.resolve("no/such/folder.zip").toString()))
                .isEqualTo(ExitCode.REQUEST_ERROR);

        assertThat(Files.readAllBytes(file)).containsExactly(9);
        assertThat(files()).containsExactly("demo.zip");
    }

    @Test
    void importSendsTheFileAndSaysWhatHappened() throws Exception {
        Path file = Files.write(dir.resolve("demo.zip"), new byte[] { 1, 2 });
        commands = request -> {
            sent.add(request);
            return new GatewayResult(request.commandType(), Map.of("projectName", "Demo",
                    "archiveProjectName", "Demo", "imported", 12, "alreadyThere", 3, "refused",
                    List.of(), "toBePruned", 2, "automaticKept", 30));
        };

        assertThat(run("import", "Demo", file.toString())).isEqualTo(ExitCode.SUCCESS);

        assertThat(sent.get(0).commandType()).isEqualTo("ImportBaselineHistory");
        assertThat(sent.get(0).input()).isEqualTo(Map.of("projectName", "Demo",
                "confirmOtherProject", false));
        assertThat(sent.get(0).file().name()).isEqualTo("demo.zip");
        assertThat(sent.get(0).file().size()).isEqualTo(2);
        assertThat(out).contains("Imported 12 baselines into Demo. It already had 3.")
                .contains("keeps 30 automatic baselines, so its next one removes the oldest 2.");
        commands = request -> new GatewayResult(request.commandType(), Map.of("projectName", "Demo",
                "archiveProjectName", "Demo", "imported", 0, "alreadyThere", 15, "refused", List.of(),
                "toBePruned", 0, "automaticKept", 30));
        run("import", "Demo", file.toString());
        assertThat(out).contains("Nothing new to import. Demo already has 15 baselines from this archive.");
        assertThat(run("import", "Demo", dir.resolve("none.zip").toString())).isEqualTo(ExitCode.USAGE);
    }

    @Test
    void importListsWhatWasRefused() throws Exception {
        Path file = Files.write(dir.resolve("demo.zip"), new byte[] { 1 });
        commands = request -> new GatewayResult(request.commandType(), Map.of("projectName", "Demo",
                "archiveProjectName", "Demo", "imported", 1, "alreadyThere", 0, "refused",
                List.of(Map.of("baseline", "v2", "reason", "Its file is missing from the archive.")),
                "toBePruned", 0, "automaticKept", 30));

        assertThat(run("import", "Demo", file.toString())).isEqualTo(ExitCode.REQUEST_ERROR);

        assertThat(out).contains("Imported 1 baseline into Demo.")
                .contains("Not imported: v2. Its file is missing from the archive.");
    }

    @Test
    void anotherProjectsArchiveNamesTheOptionThatAllowsIt() throws Exception {
        Path file = Files.write(dir.resolve("demo.zip"), new byte[] { 1 });
        commands = request -> {
            sent.add(request);
            throw new GatewayException(GatewayException.Kind.CONFLICT, "This is the baseline history"
                    + " of \"Demo\", not \"Copy\".");
        };

        assertThat(run("import", "Copy", file.toString()))
                .isEqualTo(ExitCode.forKind(GatewayException.Kind.CONFLICT));
        assertThat(err).contains("not \"Copy\"").contains("--other-project");
        run("import", "Copy", file.toString(), "--other-project");
        assertThat(sent.get(1).input()).isEqualTo(Map.of("projectName", "Copy",
                "confirmOtherProject", true));
    }

    @Test
    void baselinesAloneStillNeedsAProject() {
        assertThat(run()).isEqualTo(ExitCode.USAGE);
        assertThat(err).contains("Missing PROJECT").contains("requel baselines -- PROJECT");
    }

    @Test
    void aProjectCanBeNamedLikeASubcommand() {
        when(queries.listBaselines("export")).thenReturn(List.of());
        assertThat(run("--", "export")).isEqualTo(ExitCode.SUCCESS);
        assertThat(out).contains("No baselines.");
    }

    /** Losing the server isn't a problem with the file. */
    @Test
    void anUnreachableServerIsNotBlamedOnTheFile() throws Exception {
        doAnswer(call -> {
            throw new ResourceAccessException("I/O error on GET request: Connection refused");
        }).when(queries).exportBaselineHistory(any(), any());
        assertThat(run("export", "Demo", dir.resolve("x.zip").toString()))
                .isEqualTo(ExitCode.REQUEST_ERROR);
        assertThat(err).contains("Failed to reach Requel").doesNotContain("Could not write");
        assertThat(files()).isEmpty();
    }

    private List<String> files() throws IOException {
        try (var list = Files.list(dir)) {
            return list.map(p -> p.getFileName().toString()).toList();
        }
    }

    /** {@code requel baselines ARGS...}, through picocli. */
    private int run(String... args) {
        CommandLine cli = new CommandLine(new RequelCli());
        ((BaselinesCommand) cli.getSubcommands().get("baselines").getCommand()).queryOverride = queries;
        ((BaselinesCommand) cli.getSubcommands().get("baselines").getCommand())
                .commandGatewayOverride = commands;
        List<String> line = new ArrayList<>(List.of("baselines"));
        line.addAll(List.of(args));
        PrintStream oldOut = System.out;
        PrintStream oldErr = System.err;
        ByteArrayOutputStream outBytes = new ByteArrayOutputStream();
        ByteArrayOutputStream errBytes = new ByteArrayOutputStream();
        System.setOut(new PrintStream(outBytes));
        System.setErr(new PrintStream(errBytes));
        try {
            return cli.execute(line.toArray(String[]::new));
        } finally {
            System.setOut(oldOut);
            System.setErr(oldErr);
            out = outBytes.toString();
            err = errBytes.toString();
        }
    }
}
