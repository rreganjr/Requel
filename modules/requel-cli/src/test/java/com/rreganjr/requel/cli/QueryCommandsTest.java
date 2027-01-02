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
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.ProjectContentTooLargeException;
import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.GoalTraceDto;
import com.rreganjr.requel.service.api.dto.TraceGapDto;
import com.rreganjr.requel.service.api.dto.TraceabilityDto;
import com.rreganjr.requel.service.api.dto.ProjectSearchResultDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.ProjectContentDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import picocli.CommandLine;
import picocli.CommandLine.Model.CommandSpec;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;

class QueryCommandsTest {

    private static RequelCli parent(OutputFormat output) {
        RequelCli p = new RequelCli();
        p.url = "http://localhost:8080";
        p.output = output;
        return p;
    }

    private static ProjectDto project(String name) {
        return new ProjectDto(1L, 0, name, "A demo project", "Org", "ron", "ACTIVE",
                2, 3, 4, 5, 6, 7, 11, 8, 0, 0, false, null, 0, 0,
                Date.from(Instant.parse("2026-12-26T17:30:00Z")));
    }

    /**
     * Issue #296: the read commands' help comes from {@link QueryDescriptions}, the same text the
     * MCP read tools publish, so the two surfaces say the same thing.
     */
    @Test
    void readCommandHelpComesFromTheSharedQueryDescriptions() {
        CommandSpec entity = new CommandLine(new EntityCommand()).getCommandSpec();
        assertThat(entity.usageMessage().description())
                .containsExactly(QueryDescriptions.GET_ENTITY);
        assertThat(entity.findOption("--neighbors").description())
                .containsExactly(QueryDescriptions.GET_ENTITY_NEIGHBORS);
        assertThat(entity.positionalParameters().get(1).description())
                .containsExactly(QueryDescriptions.READABLE_ENTITY_TYPE);

        CommandSpec project = new CommandLine(new ProjectCommand()).getCommandSpec();
        assertThat(project.usageMessage().description())
                .containsExactly(QueryDescriptions.GET_PROJECT);
        assertThat(project.findOption("--tree").description())
                .containsExactly(QueryDescriptions.GET_PROJECT_TREE);
        assertThat(project.positionalParameters().get(0).description())
                .containsExactly(QueryDescriptions.PROJECT_NAME);

        assertThat(new CommandLine(new OpenIssuesCommand()).getCommandSpec().usageMessage()
                .description()).containsExactly(QueryDescriptions.GET_OPEN_ISSUES);
    }

    /** Picocli formats help text, so rendering every read command's usage must not throw. */
    @Test
    void readCommandUsageRenders() {
        for (Object command : List.of(new ProjectsCommand(), new ProjectCommand(),
                new GlossaryCommand(), new OpenIssuesCommand(), new EntityCommand(),
                new SearchCommand(), new ContextCommand(), new ContentCommand(),
                new ServerInfoCommand())) {
            assertThat(new CommandLine(command).getUsageMessage()).isNotBlank();
        }
    }

    @Test
    void projectsListsNamesInText() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.listProjects()).thenReturn(List.of(project("Demo"), project("Other")));
        ProjectsCommand cmd = new ProjectsCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("Demo").contains("Other").contains("goals=3");
    }

    @Test
    void projectsEmptyMessage() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.listProjects()).thenReturn(List.of());
        ProjectsCommand cmd = new ProjectsCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("No projects.");
    }

    @Test
    void projectsJsonOutput() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.listProjects()).thenReturn(List.of(project("Demo")));
        ProjectsCommand cmd = new ProjectsCommand();
        cmd.parent = parent(OutputFormat.JSON);
        cmd.queryOverride = gw;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out.trim()).startsWith("[").contains("\"name\" : \"Demo\"")
                // #678: a date, as the server writes it.
                .contains("\"lastActivityAt\" : \"2026-12-26T17:30:00.000+00:00\"");
    }

    /** Issue #449. */
    @Test
    void serverInfoShowsVersionCommitAndBuildTime() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getServerInfo()).thenReturn(new ServerInfoDto("2.2.0", "8f67ab9",
                "2026-11-18T22:00:00Z", "2026-11-18T23:00:00Z"));
        ServerInfoCommand cmd = new ServerInfoCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("version: 2.2.0")
                .contains("commit:  8f67ab9 (2026-11-18T22:00:00Z)")
                .contains("built:   2026-11-18T23:00:00Z");
    }

    /** Issue #449: a build without git or build-info shows the version only. */
    @Test
    void serverInfoWithoutBuildFilesShowsTheVersionOnly() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getServerInfo()).thenReturn(new ServerInfoDto("unknown", null, null, null));
        ServerInfoCommand cmd = new ServerInfoCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out.trim()).isEqualTo("version: unknown");
    }

    /** Issue #449. */
    @Test
    void serverInfoAsJson() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getServerInfo()).thenReturn(new ServerInfoDto("2.2.0", "8f67ab9", null, null));
        ServerInfoCommand cmd = new ServerInfoCommand();
        cmd.parent = parent(OutputFormat.JSON);
        cmd.queryOverride = gw;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("\"version\" : \"2.2.0\"").contains("\"commit\" : \"8f67ab9\"");
    }

    /** Issue #449: registered on the root command, with the shared description. */
    @Test
    void serverInfoIsASubcommandWithTheSharedDescription() {
        CommandLine root = new CommandLine(new RequelCli());
        assertThat(root.getSubcommands()).containsKey("server-info");
        assertThat(root.getSubcommands().get("server-info").getCommandSpec().usageMessage()
                .description()).containsExactly(QueryDescriptions.GET_SERVER_INFO);
    }

    @Test
    void projectSummary() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getProject("Demo")).thenReturn(project("Demo"));
        ProjectCommand cmd = new ProjectCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("Demo").contains("stakeholders=2").contains("A demo project")
                .contains("scenarios=7 steps=11");
    }

    @Test
    void projectTreeIndented() {
        QueryGateway gw = mock(QueryGateway.class);
        ProjectTreeNodeDto child = new ProjectTreeNodeDto(9L, "Goal", "G1");
        ProjectTreeNodeDto group = new ProjectTreeNodeDto("GoalGroup", "Goals", List.of(child));
        when(gw.getProjectTree("Demo")).thenReturn(List.of(group));
        ProjectCommand cmd = new ProjectCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.tree = true;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("- Goals").contains("  - G1 [Goal #9]");
    }

    @Test
    void glossaryTerms() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getGlossaryTerms("Demo")).thenReturn(List.of(
                new GlossaryTermDto(1L, 0, "SLA", "Service level agreement", "ron", null, null, null, null, null)));
        GlossaryCommand cmd = new GlossaryCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("SLA — Service level agreement");
    }

    @Test
    void openIssues() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getOpenIssues("Demo", null)).thenReturn(List.of(
                new OpenIssueDto(5L, "Ambiguous wording", true, "HIGH", "Goal", 3L, "Login goal",
                        null, false, null),
                new OpenIssueDto(6L, "Untestable", false, "MEDIUM", "Goal", 3L, "Login goal",
                        "ASSISTANT:requirements-review", true, null)));
        OpenIssuesCommand cmd = new OpenIssuesCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("HIGH   [Goal Login goal] Ambiguous wording  (must resolve)\n")
                // #270: a stale issue says so; a fresh one does not.
                .contains("MEDIUM [Goal Login goal] Untestable  (may no longer apply)")
                .doesNotContain("Ambiguous wording  (must resolve)  (may no longer apply)");
    }

    /** #338: the level is accepted in any case, as RequelCli configures picocli, and passed on. */
    @Test
    void openIssuesPassesTheMinimumSeverity() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getOpenIssues("Demo", IssueSeverity.MEDIUM)).thenReturn(List.of(
                new OpenIssueDto(5L, "Ambiguous wording", true, "HIGH", "Goal", 3L, "Login goal",
                        null, false, null)));
        OpenIssuesCommand cmd = new OpenIssuesCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cli(cmd).parseArgs("Demo", "--min-severity", "medium");

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("Ambiguous wording");
        verify(gw).getOpenIssues("Demo", IssueSeverity.MEDIUM);
    }

    @Test
    void contextPassesTheMinimumSeverity() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getProjectContext("Demo", IssueSeverity.HIGH)).thenReturn(Map.of("openIssues",
                List.of()));
        ContextCommand cmd = new ContextCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cli(cmd).parseArgs("Demo", "--min-severity", "HIGH");

        capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        verify(gw).getProjectContext("Demo", IssueSeverity.HIGH);
    }

    /** #338: an unknown level is an option error naming the option, before any call. */
    @Test
    void anUnknownMinimumSeverityIsAnOptionErrorNamingIt() {
        for (Object command : List.of(new OpenIssuesCommand(), new ContextCommand())) {
            CommandLine.ParameterException e = org.junit.jupiter.api.Assertions.assertThrows(
                    CommandLine.ParameterException.class,
                    () -> cli(command).parseArgs("Demo", "--min-severity", "urgent"));
            assertThat(e.getMessage()).contains("--min-severity").contains("urgent")
                    .contains("LOW").contains("MEDIUM").contains("HIGH");
        }
    }

    /** The command line as {@link RequelCli#main} builds it: enum values in any case. */
    private static CommandLine cli(Object command) {
        return new CommandLine(command).setCaseInsensitiveEnumValuesAllowed(true);
    }

    @Test
    void search() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.searchProjectEntities("Demo", "log", null, null, null)).thenReturn(List.of(
                new ProjectSearchResultDto("Goal", 3L, "Login goal", "name", "Login goal", 0, 3,
                        null, null, null, null),
                new ProjectSearchResultDto("Issue", 9L, "The log is missing", "text",
                        "The log is missing", 4, 3, false, "Story", 5L, "Sign in")));
        SearchCommand cmd = new SearchCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.queryText = "log";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("Goal #3  Login goal\n    name: Login goal")
                .contains("Issue #9  The log is missing  (on Story #5)\n    text: The log is missing");
    }

    @Test
    void searchPassesTheTypeOffsetAndLimit() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.searchProjectEntities("Demo", "log", "Issue", 200, 50)).thenReturn(List.of());
        SearchCommand cmd = new SearchCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.queryText = "log";
        cmd.entityType = "Issue";
        cmd.offset = 200;
        cmd.limit = 50;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("No matches.");
    }

    @Test
    void traceabilityListsGoalsThenGapsByKind() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getTraceability("Demo", null)).thenReturn(new TraceabilityDto(
                List.of(new GoalTraceDto(1L, "Fast checkout", true, List.of(),
                                List.of(new EntityReferenceDto("Actor", 5L, "Clerk")),
                                List.of(new EntityReferenceDto("Story", 6L, "Clerk scans")), List.of()),
                        new GoalTraceDto(2L, "Fewer refunds", false, List.of(), List.of(), List.of(),
                                List.of())),
                List.of(new TraceGapDto(TraceGapDto.GOAL_NOT_REALIZED,
                                new EntityReferenceDto("Goal", 2L, "Fewer refunds")),
                        new TraceGapDto(TraceGapDto.STORY_NOT_IN_USE_CASE,
                                new EntityReferenceDto("Story", 6L, "Clerk scans")))));
        TraceabilityCommand cmd = new TraceabilityCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("Goal #1 Fast checkout\n    actors: Clerk\n    stories: Clerk scans")
                .contains("Goal #2 Fewer refunds  (not realized)")
                .contains("Goals no story or use case realizes (1)\n    Goal #2 Fewer refunds")
                .contains("Stories in no use case (1)\n    Story #6 Clerk scans")
                .doesNotContain("Actors nothing uses");
    }

    /** #575: the diagram's source alone, so it can be piped into a file or a renderer. */
    @Test
    void diagramPrintsJustTheSource() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getDiagram("Demo", "sequence", "UC-6PZ68X", null, null, null, null, "plantuml")).thenReturn(
                new com.rreganjr.requel.service.api.dto.DiagramDto("sequence", "plantuml", "Check out",
                        "@startuml\nP -> System : pays\n@enduml\n"));
        DiagramCommand cmd = new DiagramCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.type = "sequence";
        cmd.useCase = "UC-6PZ68X";
        cmd.format = "plantuml";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).isEqualTo("@startuml\nP -> System : pays\n@enduml\n");
    }

    /** #577: --goal and --depth reach the gateway for the goal graph. */
    @Test
    void diagramPassesTheGoalAndDepthForTheGoalGraph() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getDiagram("Demo", "goals", null, null, "GO-7Q2K9M", 2, null, null)).thenReturn(
                new com.rreganjr.requel.service.api.dto.DiagramDto("goals", "mermaid", "Demo: goals",
                        "flowchart BT\n"));
        DiagramCommand cmd = new DiagramCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.type = "goals";
        cmd.goal = "GO-7Q2K9M";
        cmd.depth = 2;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).isEqualTo("flowchart BT\n");
    }

    @Test
    void entityKeyShowsTheKeyTypeIdAndName() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getEntityByKey("Demo", "go-7q2k9m")).thenReturn(
                new com.rreganjr.requel.service.api.dto.EntityReferenceDto("Goal", 12L,
                        "Fewer returns", "GO-7Q2K9M"));
        EntityKeyCommand cmd = new EntityKeyCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.key = "go-7q2k9m";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("GO-7Q2K9M  Goal #12  Fewer returns");
    }

    @Test
    void baselinesListsEachWithItsTriggerAndWhoTookIt() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.listBaselines("Demo")).thenReturn(List.of(
                new com.rreganjr.requel.service.api.dto.BaselineDto(3L, null, "DAILY", null,
                        new java.util.Date(0), "abc", 4096L, null, null),
                new com.rreganjr.requel.service.api.dto.BaselineDto(2L, "Signed off", "MANUAL", "Ron",
                        new java.util.Date(0), "def", 900L, "ron", null),
                new com.rreganjr.requel.service.api.dto.BaselineDto(1L, null, "PRE_IMPORT", null,
                        new java.util.Date(0), "ghi", 800L, "ana", new java.util.Date(0))));
        BaselinesCommand cmd = new BaselinesCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("#3").contains("Automatic  (DAILY, 4096 bytes)")
                .contains("Signed off  (MANUAL, Ron, 900 bytes)")
                .contains("Automatic  (PRE_IMPORT, ana, 800 bytes, imported)");
    }

    @Test
    void baselineDiffListsChangesByTypeThenIssues() {
        QueryGateway gw = mock(QueryGateway.class);
        var seg = (java.util.function.BiFunction<String, String,
                com.rreganjr.requel.service.api.dto.BaselineDiffDto.TextSegmentDto>)
                com.rreganjr.requel.service.api.dto.BaselineDiffDto.TextSegmentDto::new;
        when(gw.diffBaselines("Demo", 2L, "now")).thenReturn(new com.rreganjr.requel.service.api.dto.BaselineDiffDto(
                new com.rreganjr.requel.service.api.dto.BaselineDiffDto.BaselineRefDto(2L, "Signed off", new java.util.Date(0)),
                null,
                List.of(new com.rreganjr.requel.service.api.dto.BaselineDiffDto.EntityChangeDto("Goal", 1L, "Fewer returns",
                                "CHANGED", List.of(),
                                List.of(seg.apply("EQUAL", "Cut by"), seg.apply("REMOVED", "ten"),
                                        seg.apply("ADDED", "twenty"), seg.apply("EQUAL", "percent")),
                                List.of(new EntityReferenceDto("Story", 6L, "Gift returns")), List.of(),
                                "Draft", "Approved", null)),
                List.of(new com.rreganjr.requel.service.api.dto.BaselineDiffDto.IssueChangeDto(9L, "Of what?",
                        "RESOLVED", List.of(new EntityReferenceDto("Goal", 1L, "Fewer returns"))))));
        BaselineDiffCommand cmd = new BaselineDiffCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.from = 2L;
        cmd.to = "now";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("From baseline #2 to now")
                .contains("Goal\n  CHANGED Goal #1 Fewer returns")
                .contains("text: Cut by [-ten-] {+twenty+} percent")
                .contains("links added: Story Gift returns")
                .contains("review: Draft -> Approved")
                .contains("Issues\n  RESOLVED #9 Of what?  (on Goal Fewer returns)");
    }

    @Test
    void traceabilitySaysWhenEverythingTraces() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getTraceability("Demo", null)).thenReturn(new TraceabilityDto(List.of(), List.of()));
        TraceabilityCommand cmd = new TraceabilityCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("Goals\n  (none)").contains("None: everything traces.");
    }

    /** #586: --kinds reaches the gateway; the model columns and the new gap kinds read as lines. */
    @Test
    void traceabilityPassesKindsAndShowsTheModel() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getTraceability("Demo", "ELEMENT_WITHOUT_USE_CASE")).thenReturn(new TraceabilityDto(
                List.of(new GoalTraceDto(1L, "Fast checkout", true, List.of(), List.of(), List.of(),
                        List.of(new EntityReferenceDto("UseCase", 3L, "Check out")), null,
                        List.of(new EntityReferenceDto("SolutionElement", 7L, "Till")),
                        List.of(new EntityReferenceDto("ModelRelationship", 8L, "Clerk → Till")))),
                List.of(new TraceGapDto(TraceGapDto.ELEMENT_WITHOUT_USE_CASE,
                        new EntityReferenceDto("SolutionElement", 9L, "Ledger"))), true));
        TraceabilityCommand cmd = new TraceabilityCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.kinds = "ELEMENT_WITHOUT_USE_CASE";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("    solution elements: Till\n    relationships: Clerk → Till")
                .contains("Solution elements that realize no use case (1)\n    SolutionElement #9 Ledger");
    }

    @Test
    void entityNeighborsGrouped() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getEntityNeighbors("Demo", "Goal", 3L)).thenReturn(Map.of(
                "refinedBy", List.of(new EntityReferenceDto("Goal", 4L, "Sub goal"))));
        EntityCommand cmd = new EntityCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.entityType = "Goal";
        cmd.entityId = 3L;
        cmd.neighbors = true;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("refinedBy:").contains("Goal #4").contains("Sub goal");
    }

    @Test
    void entitySingleRendersAsJson() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getEntity("Demo", "Goal", 3L)).thenReturn(Map.of("id", 3, "name", "Login goal"));
        EntityCommand cmd = new EntityCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.entityType = "Goal";
        cmd.entityId = 3L;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("\"name\" : \"Login goal\"");
    }

    @Test
    void contextRendersBundle() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getProjectContext("Demo", null)).thenReturn(Map.of("project", Map.of("name", "Demo"),
                "openIssues", List.of()));
        ContextCommand cmd = new ContextCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("\"project\"").contains("Demo");
    }

    @Test
    void contentPassesTheAnnotationModeAndRendersJson() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getProjectContent("Demo", "open")).thenReturn(new ProjectContentDto(
                project("Demo"), "OPEN", 12, 400000, List.of(), List.of(), List.of(), List.of(),
                List.of(), List.of(), List.of(), List.of()));
        ContentCommand cmd = new ContentCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        new CommandLine(cmd).parseArgs("Demo", "--annotations", "open");

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
        assertThat(out).contains("\"annotations\" : \"OPEN\"").contains("Demo");
    }

    @Test
    void contentOverTheCapPrintsTheServersMessage() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getProjectContent("Demo", null)).thenThrow(
                new ProjectContentTooLargeException("Project 'Demo' content is 900 characters"));
        ContentCommand cmd = new ContentCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        PrintStream original = System.err;
        ByteArrayOutputStream err = new ByteArrayOutputStream();
        System.setErr(new PrintStream(err, true, StandardCharsets.UTF_8));
        try {
            assertThat(cmd.call()).isEqualTo(ExitCode.REQUEST_ERROR);
        } finally {
            System.setErr(original);
        }
        assertThat(err.toString(StandardCharsets.UTF_8))
                .contains("Project 'Demo' content is 900 characters");
    }

    @Test
    void unauthorizedReturnsAuthCode() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.listProjects()).thenThrow(new HttpClientErrorException(HttpStatus.UNAUTHORIZED));
        ProjectsCommand cmd = new ProjectsCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;

        assertThat(cmd.call()).isEqualTo(ExitCode.AUTH);
    }

    @Test
    void otherHttpErrorReturnsRequestErrorCode() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.getProject("Demo")).thenThrow(new HttpClientErrorException(HttpStatus.NOT_FOUND));
        ProjectCommand cmd = new ProjectCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";

        assertThat(cmd.call()).isEqualTo(ExitCode.REQUEST_ERROR);
    }

    /** #496: the document is printed as it is, with the tag and the other parameters passed on. */
    @Test
    void reportPrintsTheDocumentAndPassesTheParameters() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.runReport("Demo", "gherkin", Map.of("tag", "smoke", "lang", "en"))).thenReturn(
                new com.rreganjr.requel.service.api.dto.ReportOutputDto("Gherkin Features",
                        "text/x-gherkin", ".feature", "Feature: Demo\n"));
        ReportCommand cmd = new ReportCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.generator = "gherkin";
        cmd.tag = "smoke";
        cmd.params = new java.util.LinkedHashMap<>(Map.of("lang", "en"));

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).isEqualTo("Feature: Demo" + System.lineSeparator());
    }

    @Test
    void reportWritesTheDocumentToAFile() throws Exception {
        java.nio.file.Path file = java.nio.file.Files.createTempFile("requel-report", ".feature");
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.runReport("Demo", "gherkin", Map.of())).thenReturn(
                new com.rreganjr.requel.service.api.dto.ReportOutputDto("Gherkin Features",
                        "text/x-gherkin", ".feature", "Feature: Demo\n"));
        ReportCommand cmd = new ReportCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.generator = "gherkin";
        cmd.out = file;

        String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));

        assertThat(out).contains("Wrote Gherkin Features (text/x-gherkin) to " + file);
        assertThat(java.nio.file.Files.readString(file)).isEqualTo("Feature: Demo\n");
        java.nio.file.Files.deleteIfExists(file);
    }

    /** #496: a server error with a message says why, not just the status. */
    @Test
    void anErrorWithAMessageSaysWhy() {
        QueryGateway gw = mock(QueryGateway.class);
        when(gw.runReport("Demo", "ticket-markdown", Map.of("tag", "x"))).thenThrow(
                HttpClientErrorException.create(HttpStatus.BAD_REQUEST, "Bad Request",
                        org.springframework.http.HttpHeaders.EMPTY,
                        "{\"error\":\"BAD_REQUEST\",\"message\":\"it takes none.\"}"
                                .getBytes(StandardCharsets.UTF_8), StandardCharsets.UTF_8));
        ReportCommand cmd = new ReportCommand();
        cmd.parent = parent(OutputFormat.TEXT);
        cmd.queryOverride = gw;
        cmd.projectName = "Demo";
        cmd.generator = "ticket-markdown";
        cmd.tag = "x";

        PrintStream original = System.err;
        ByteArrayOutputStream err = new ByteArrayOutputStream();
        System.setErr(new PrintStream(err, true, StandardCharsets.UTF_8));
        try {
            assertThat(cmd.call()).isEqualTo(ExitCode.REQUEST_ERROR);
        } finally {
            System.setErr(original);
        }
        assertThat(err.toString(StandardCharsets.UTF_8)).contains("Error: 400 Bad Request: it takes none.");
    }

    /** #705: an error page that isn't the server's JSON leaves the status, not a parse error. */
    @Test
    void anErrorWhoseBodyIsNotAnErrorResponseHasNoMessage() {
        for (String body : List.of("<html>Bad Gateway</html>", "{\"message\":", "[1]", "{\"message\":7}",
                "{\"message\":\" \"}", "")) {
            assertThat(AbstractQueryCommand.serverMessage(HttpClientErrorException.create(
                    HttpStatus.BAD_REQUEST, "Bad Request", org.springframework.http.HttpHeaders.EMPTY,
                    body.getBytes(StandardCharsets.UTF_8), StandardCharsets.UTF_8))).as(body).isNull();
        }
    }

    private static String capture(Runnable body) {
        PrintStream original = System.out;
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        System.setOut(new PrintStream(buf, true, StandardCharsets.UTF_8));
        try {
            body.run();
        } finally {
            System.setOut(original);
        }
        return buf.toString(StandardCharsets.UTF_8);
    }
}
