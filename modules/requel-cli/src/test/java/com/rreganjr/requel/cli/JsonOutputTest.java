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

import com.rreganjr.requel.gateway.GatewayResult;
import com.rreganjr.requel.gateway.rest.CommandInfo;
import com.rreganjr.requel.gateway.rest.RestGatewayCatalog;
import com.rreganjr.requel.service.api.dto.DomainLoadResultDto;
import com.rreganjr.requel.service.api.dto.UpsertFromSourceResultDto;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * #705: {@code --output json}. Jackson 3's exception is unchecked, so nothing but a test says that a
 * result it can't write is still printed.
 */
class JsonOutputTest {

    /** Jackson can't write it: its getter fails. */
    private static final class Unwritable {
        public String getName() {
            throw new IllegalStateException("not loaded");
        }

        @Override
        public String toString() {
            return "goal 7";
        }
    }

    private final RequelCli root = new RequelCli();

    JsonOutputTest() {
        root.url = "http://localhost:8080";
        root.output = OutputFormat.JSON;
    }

    @Test
    void aCommandResultThatCantBeWrittenIsPrintedAsText() {
        assertThat(printed(() -> root.printResult(new GatewayResult("EditGoal", new Unwritable()))))
                .isEqualTo("goal 7");
        assertThat(json(printed(() -> root.printResult(new GatewayResult("EditGoal", Map.of("id", 7)))))
                .path("id").asInt()).isEqualTo(7);
    }

    @Test
    void anImportResultThatCantBeWrittenIsPrintedAsText() {
        assertThat(printed(() -> new ImportCommand().printJson(new Unwritable()))).isEqualTo("goal 7");
    }

    @Test
    void aReviewThatCantBeWrittenIsPrintedAsText() {
        ReviewCommand review = new ReviewCommand();
        review.parent = root;
        assertThat(printed(() -> review.print(new Unwritable(), "the text output"))).isEqualTo("goal 7");
    }

    @Test
    void aQueryResultThatCantBeWrittenIsPrintedAsText() {
        assertThat(new ProjectsCommand().json(new Unwritable())).isEqualTo("goal 7");
    }

    @Test
    void commandsThatCantBeWrittenArePrintedAsText() {
        CommandsCommand commands = new CommandsCommand();
        commands.parent = root;
        commands.catalogOverride = new RestGatewayCatalog("http://unused", () -> null) {
            @Override
            public List<CommandInfo> descriptors() {
                return List.of(new CommandInfo("EditGoal", "EditGoalInput", "Edit Goal", null, true,
                        null, Map.of("properties", new Unwritable())));
            }
        };

        assertThat(printed(() -> assertThat(commands.call()).isEqualTo(ExitCode.SUCCESS)))
                .startsWith("[CommandInfo[commandType=EditGoal").contains("goal 7");
    }

    @Test
    void aLoadedDomainIsPrintedAsJson(@TempDir Path dir) throws Exception {
        DomainCommand domain = new DomainCommand();
        domain.parent = root;
        domain.commandGatewayOverride = request -> new GatewayResult(request.commandType(),
                new DomainLoadResultDto("web-application", 2, "OLDER", 3));
        DomainCommand.Load load = new DomainCommand.Load();
        load.parent = domain;
        load.file = Files.writeString(dir.resolve("web.xml"), "<domain/>");

        JsonNode out = json(printed(() -> assertThat(load.call()).isEqualTo(ExitCode.SUCCESS)));

        assertThat(out.path("key").asString()).isEqualTo("web-application");
        assertThat(out.path("outcome").asString()).isEqualTo("OLDER");
        assertThat(out.path("previousVersion").asInt()).isEqualTo(3);
    }

    @Test
    void anUpsertedGoalIsPrintedAsJson() {
        UpsertGoalCommand upsert = UpsertGoalCommandTest.command(request -> new GatewayResult(
                request.commandType(), new UpsertFromSourceResultDto("CREATED", "Goal", 7L, "Export reports",
                        null, false, null, List.of(), null)), new UpsertGoalCommandTest.EmptyQueryGateway());
        upsert.parent.output = OutputFormat.JSON;

        JsonNode out = json(printed(() -> assertThat(upsert.call()).isEqualTo(ExitCode.SUCCESS)));

        assertThat(out.path("status").asString()).isEqualTo("CREATED");
        assertThat(out.path("goalId").asLong()).isEqualTo(7L);
        assertThat(out.path("goalName").asString()).isEqualTo("Export reports");
    }

    private static JsonNode json(String text) {
        return new ObjectMapper().readTree(text);
    }

    private static String printed(Runnable body) {
        PrintStream original = System.out;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        System.setOut(new PrintStream(out, true, StandardCharsets.UTF_8));
        try {
            body.run();
        } finally {
            System.setOut(original);
        }
        return out.toString(StandardCharsets.UTF_8).strip();
    }
}
