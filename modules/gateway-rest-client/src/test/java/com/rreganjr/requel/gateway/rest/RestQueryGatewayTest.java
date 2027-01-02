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
package com.rreganjr.requel.gateway.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.io.IOException;
import java.io.OutputStream;
import java.util.List;
import java.util.Map;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.ProjectContentTooLargeException;
import com.rreganjr.requel.service.api.dto.ProjectContentDto;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

class RestQueryGatewayTest {

    private record Fixture(RestQueryGateway gateway, MockRestServiceServer server) {
    }

    private static Fixture newFixture() {
        RestClient.Builder builder = RestClients.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        return new Fixture(new RestQueryGateway(builder.build()), server);
    }

    /** #649: which side failed decides what the CLI says, so the two aren't mixed up. */
    @Test
    void aHistoryExportTellsALostServerFromAFullDisk() {
        RestQueryGateway nobody = new RestQueryGateway("http://127.0.0.1:1", () -> "token");
        assertThatThrownBy(() -> nobody.exportBaselineHistory("Demo", OutputStream.nullOutputStream()))
                .isInstanceOf(ResourceAccessException.class);

        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/baselines/archive"))
                .andRespond(withSuccess("PK", MediaType.parseMediaType("application/zip")));
        OutputStream full = new OutputStream() {
            @Override
            public void write(int b) throws IOException {
                throw new IOException("No space left on device");
            }
        };
        assertThatThrownBy(() -> f.gateway().exportBaselineHistory("Demo", full))
                .isExactlyInstanceOf(IOException.class).hasMessage("No space left on device");
    }

    @Test
    void listProjectsCallsGatewayEndpoint() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        List<?> projects = f.gateway().listProjects();

        assertThat(projects).isEmpty();
        f.server().verify();
    }

    /** #514. */
    @Test
    void listDomainsAndGetDomainCallTheGatewayEndpoints() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/domains"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("[{\"key\":\"web-application\",\"name\":\"Web\","
                        + "\"version\":2,\"entityCount\":5,\"questionCount\":1}]",
                        MediaType.APPLICATION_JSON));
        f.server().expect(requestTo("/api/gateway/query/domains/web-application"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"key\":\"web-application\",\"name\":\"Web\","
                        + "\"version\":2,\"questions\":[]}", MediaType.APPLICATION_JSON));

        assertThat(f.gateway().listDomains()).singleElement()
                .satisfies(d -> assertThat(d.questionCount()).isEqualTo(1));
        assertThat(f.gateway().getDomain("web-application").version()).isEqualTo(2);
        f.server().verify();
    }

    /** Issue #449. */
    @Test
    void getServerInfoCallsGatewayEndpoint() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/server-info"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"version\":\"2.2.0\",\"commit\":\"8f67ab9\","
                        + "\"commitTime\":null,\"buildTime\":\"2026-11-18T23:00:00Z\"}",
                        MediaType.APPLICATION_JSON));

        ServerInfoDto info = f.gateway().getServerInfo();

        assertThat(info).isEqualTo(new ServerInfoDto("2.2.0", "8f67ab9", null, "2026-11-18T23:00:00Z"));
        f.server().verify();
    }

    @Test
    void getEntityPassesTypeAndIdAsQueryParams() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/entity?entityType=Goal&entityId=7"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"id\":7,\"name\":\"My Goal\"}", MediaType.APPLICATION_JSON));

        Object entity = f.gateway().getEntity("Demo", "Goal", 7L);

        assertThat(entity).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) entity).get("name")).isEqualTo("My Goal");
        f.server().verify();
    }

    /** #496: the generator's parameters go on the query string, encoded. */
    @Test
    void runReportPassesTheParametersEncoded() {
        Fixture f = newFixture();
        f.server().expect(requestTo(
                        "/api/gateway/query/projects/My%20Demo/reports/gherkin/run?tag=smoke%20test%7Bx%7D"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"name\":\"Gherkin Features\",\"mediaType\":\"text/x-gherkin\","
                        + "\"fileExtension\":\".feature\",\"content\":\"Feature: My Demo\\n\"}",
                        MediaType.APPLICATION_JSON));

        com.rreganjr.requel.service.api.dto.ReportOutputDto report = f.gateway().runReport(
                "My Demo", "gherkin", Map.of("tag", "smoke test{x}"));

        assertThat(report.fileExtension()).isEqualTo(".feature");
        assertThat(report.content()).isEqualTo("Feature: My Demo\n");
        f.server().verify();
    }

    @Test
    void runReportWithNoParametersHasNoQueryString() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/reports/12/run"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"name\":\"Ticket (Markdown)\",\"mediaType\":\"text/markdown\","
                        + "\"fileExtension\":\".md\",\"content\":\"# Demo\\n\"}",
                        MediaType.APPLICATION_JSON));

        assertThat(f.gateway().runReport("Demo", "12", null).mediaType()).isEqualTo("text/markdown");
        f.server().verify();
    }

    @Test
    void getProjectContextReturnsKeyedBundle() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/context"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"project\":{\"name\":\"Demo\"},\"openIssues\":[]}",
                        MediaType.APPLICATION_JSON));

        Map<String, Object> context = f.gateway().getProjectContext("Demo");

        assertThat(context).containsKeys("project", "openIssues");
        f.server().verify();
    }

    // ---- #338: the minimum-severity filter ------------------------------------------------------

    @Test
    void getOpenIssuesPassesTheMinimumSeverityWhenGiven() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/open-issues?minSeverity=MEDIUM"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(f.gateway().getOpenIssues("Demo", IssueSeverity.MEDIUM)).isEmpty();
        f.server().verify();
    }

    @Test
    void getOpenIssuesLeavesTheMinimumSeverityOffWhenAbsent() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/open-issues"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(f.gateway().getOpenIssues("Demo")).isEmpty();
        f.server().verify();
    }

    @Test
    void getProjectContextPassesTheMinimumSeverityWhenGiven() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/context?minSeverity=HIGH"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"openIssues\":[]}", MediaType.APPLICATION_JSON));

        assertThat(f.gateway().getProjectContext("Demo", IssueSeverity.HIGH))
                .containsKey("openIssues");
        f.server().verify();
    }

    // ---- #274: the project content read --------------------------------------------------------

    @Test
    void getProjectContentPassesTheAnnotationModeWhenGiven() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/content?annotations=open"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"annotations\":\"OPEN\",\"goals\":[{\"id\":7,"
                        + "\"name\":\"G\",\"text\":\"Goal text\"}]}", MediaType.APPLICATION_JSON));

        ProjectContentDto content = f.gateway().getProjectContent("Demo", "open");

        assertThat(content.annotations()).isEqualTo("OPEN");
        assertThat(content.goals()).singleElement()
                .satisfies(g -> assertThat(g.text()).isEqualTo("Goal text"));
        f.server().verify();
    }

    @Test
    void getProjectContentLeavesTheModeOffWhenAbsent() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/content"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"annotations\":\"ALL\"}", MediaType.APPLICATION_JSON));

        assertThat(f.gateway().getProjectContent("Demo", null).annotations()).isEqualTo("ALL");
        f.server().verify();
    }

    @Test
    void aContentTooLargeResponseComesBackAsTheTypedExceptionWithTheServersMessage() {
        Fixture f = newFixture();
        String message = "Project 'Demo' content is 900 characters; the cap is 100";
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/content"))
                .andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"CONTENT_TOO_LARGE\",\"message\":\"" + message
                                + "\",\"timestamp\":\"2026-09-29T00:00:00Z\"}"));

        assertThatThrownBy(() -> f.gateway().getProjectContent("Demo", null))
                .isInstanceOf(ProjectContentTooLargeException.class)
                .hasMessage(message);
    }

    @Test
    void anyOther422StaysAnHttpError() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/content"))
                .andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"OTHER\",\"message\":\"no\"}"));

        assertThatThrownBy(() -> f.gateway().getProjectContent("Demo", null))
                .isInstanceOf(RestClientResponseException.class);
    }

    // ---- #580: the lean project model read -----------------------------------------------------

    @Test
    void getProjectModelPassesEntityTypesWhenGivenAndReadsTheRefs() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/model?entityTypes=goals"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"goals\":[{\"id\":7,\"key\":\"GO-AAAAAA\",\"name\":\"G\","
                        + "\"relations\":[{\"type\":\"Supports\",\"key\":\"GO-BBBBBB\",\"name\":\"H\"}]}]}",
                        MediaType.APPLICATION_JSON));

        com.rreganjr.requel.service.api.dto.ProjectModelDto model =
                f.gateway().getProjectModel("Demo", "goals");

        assertThat(model.goals()).singleElement().satisfies(g -> {
            assertThat(g.key()).isEqualTo("GO-AAAAAA");
            assertThat(g.relations()).singleElement()
                    .satisfies(r -> assertThat(r.name()).isEqualTo("H"));
        });
        assertThat(model.actors()).isNull();
        f.server().verify();
    }

    @Test
    void aModelTooLargeResponseComesBackAsTheTypedException() {
        Fixture f = newFixture();
        String message = "Project 'Demo' content is 900 characters; the cap is 100";
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/model"))
                .andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"CONTENT_TOO_LARGE\",\"message\":\"" + message
                                + "\",\"timestamp\":\"2026-12-10T00:00:00Z\"}"));

        assertThatThrownBy(() -> f.gateway().getProjectModel("Demo", null))
                .isInstanceOf(ProjectContentTooLargeException.class)
                .hasMessage(message);
    }

    // ---- #565: every read goes to the URL the server maps it to -----------------------------

    /** One read: the URL it must call, the call, and a body to answer with. */
    private record Route(String url, java.util.function.Consumer<RestQueryGateway> call, String body) {
    }

    private static List<Route> routes() {
        return List.of(
                new Route("/api/gateway/query/projects/My%20Demo", g -> g.getProject("My Demo"), "{}"),
                new Route("/api/gateway/query/projects/Demo/tree", g -> g.getProjectTree("Demo"), "[]"),
                new Route("/api/gateway/query/projects/Demo/glossary", g -> g.getGlossaryTerms("Demo"), "[]"),
                new Route("/api/gateway/query/projects/Demo/annotations?entityType=Goal&entityId=7",
                        g -> g.getAnnotations("Demo", "Goal", 7), "{}"),
                new Route("/api/gateway/query/projects/Demo/source?system=jira&externalId=CON-1",
                        g -> g.getSource("Demo", "jira", "CON-1"), "{}"),
                new Route("/api/gateway/query/projects/Demo/source/entities?system=doc&externalId=spec.md",
                        g -> g.findEntitiesBySource("Demo", "doc", "spec.md", null), "{}"),
                new Route("/api/gateway/query/projects/Demo/source/entities?system=doc&externalId=spec.md&fragment=Goal%3Ax",
                        g -> g.findEntitiesBySource("Demo", "doc", "spec.md", "Goal:x"), "{}"),
                new Route("/api/gateway/query/projects/Demo/traceability",
                        g -> g.getTraceability("Demo", null), "{}"),
                new Route("/api/gateway/query/projects/Demo/traceability",
                        g -> g.getTraceability("Demo", " "), "{}"),
                new Route("/api/gateway/query/projects/Demo/traceability?kinds=NO_GOAL%2CNO_STORY",
                        g -> g.getTraceability("Demo", "NO_GOAL,NO_STORY"), "{}"),
                new Route("/api/gateway/query/projects/Demo/diagrams/goal-graph",
                        g -> g.getDiagram("Demo", "goal-graph", null, null, null, null, null, null), "{}"),
                new Route("/api/gateway/query/projects/Demo/diagrams/sequence?useCase=UC-1&scenarioId=4&goal=GO-2"
                        + "&depth=3&system=SE-1&format=mermaid",
                        g -> g.getDiagram("Demo", "sequence", "UC-1", 4L, "GO-2", 3, "SE-1", "mermaid"), "{}"),
                new Route("/api/gateway/query/projects/Demo/entities/by-key/GO-ABC123",
                        g -> g.getEntityByKey("Demo", "GO-ABC123"), "{}"),
                new Route("/api/gateway/query/projects/Demo/reports/agents-md/run",
                        g -> g.runReport("Demo", "agents-md", null), "{}"),
                new Route("/api/gateway/query/projects/Demo/baselines", g -> g.listBaselines("Demo"), "[]"),
                new Route("/api/gateway/query/projects/Demo/baselines/diff?from=3",
                        g -> g.diffBaselines("Demo", 3L, null), "{}"),
                new Route("/api/gateway/query/projects/Demo/baselines/diff?from=3",
                        g -> g.diffBaselines("Demo", 3L, " "), "{}"),
                new Route("/api/gateway/query/projects/Demo/baselines/diff?from=3&to=current",
                        g -> g.diffBaselines("Demo", 3L, "current"), "{}"),
                new Route("/api/gateway/query/projects/Demo/imports", g -> g.listImportSessions("Demo"), "[]"),
                new Route("/api/gateway/query/projects/Demo/imports/9", g -> g.getImportSession("Demo", 9L), "{}"),
                new Route("/api/gateway/query/projects/Demo/sources", g -> g.listSources("Demo"), "{}"),
                new Route("/api/gateway/query/projects/Demo/sources/compare?system=doc&externalId=a.md"
                        + "&otherSystem=doc&otherExternalId=b.md",
                        g -> g.compareSources("Demo", "doc", "a.md", "doc", "b.md"), "{}"),
                new Route("/api/gateway/query/projects/Demo/entity/sources?entityType=Story&entityId=5",
                        g -> g.getEntitySources("Demo", "Story", 5), "[]"),
                new Route("/api/gateway/query/projects/Demo/entity/neighbors?entityType=Goal&entityId=5",
                        g -> g.getEntityNeighbors("Demo", "Goal", 5), "{}"),
                new Route("/api/gateway/query/projects/Demo/search?q=tool",
                        g -> g.searchProjectEntities("Demo", "tool", null, null, null), "[]"),
                new Route("/api/gateway/query/projects/Demo/search?q=tool",
                        g -> g.searchProjectEntities("Demo", "tool", " ", null, null), "[]"),
                new Route("/api/gateway/query/projects/Demo/search?q=tool&type=Goal&offset=20&limit=10",
                        g -> g.searchProjectEntities("Demo", "tool", "Goal", 20, 10), "[]"),
                new Route("/api/gateway/query/projects/Demo/model",
                        g -> g.getProjectModel("Demo", null), "{}"));
    }

    @Test
    void eachReadCallsItsGatewayUrl() {
        for (Route route : routes()) {
            Fixture f = newFixture();
            f.server().expect(requestTo(route.url())).andExpect(method(HttpMethod.GET))
                    .andRespond(withSuccess(route.body(), MediaType.APPLICATION_JSON));
            route.call().accept(f.gateway());
            f.server().verify();
        }
    }

    /** A 422 whose body is not the content-too-large error stays an HTTP error. */
    @Test
    void aModel422WithAnotherBodyStaysAnHttpError() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/query/projects/Demo/model"))
                .andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY).contentType(MediaType.TEXT_PLAIN)
                        .body("not json"));
        assertThatThrownBy(() -> f.gateway().getProjectModel("Demo", null))
                .isInstanceOf(RestClientResponseException.class);
        f.server().verify();
    }

    @Test
    void theBaseUrlConstructorBuildsAWorkingClient() {
        assertThat(new RestQueryGateway("http://localhost:1", () -> "token")).isNotNull();
    }
}
