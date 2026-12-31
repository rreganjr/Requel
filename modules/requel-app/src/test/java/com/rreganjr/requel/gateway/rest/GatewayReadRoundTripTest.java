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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.gateway.GatewayQueryController;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.client.MockMvcClientHttpRequestFactory;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

/**
 * Issue #565: the CLI's reads and the server's gateway endpoints agree. Each read goes from the
 * CLI's {@link RestQueryGateway}, over MockMvc, through {@link GatewayQueryController}, and must
 * reach the server's gateway with the arguments it was given: names with spaces, encoded keys,
 * optional parameters given and left out.
 */
class GatewayReadRoundTripTest {

    /** A read, made on the client and expected on the server. */
    private record Read(String name, Consumer<QueryGateway> call) {
    }

    private static List<Read> reads() {
        return List.of(
                new Read("server info", QueryGateway::getServerInfo),
                new Read("domains", QueryGateway::listDomains),
                new Read("domain", g -> g.getDomain("web-application")),
                new Read("projects", QueryGateway::listProjects),
                new Read("project", g -> g.getProject("My Demo")),
                new Read("tree", g -> g.getProjectTree("My Demo")),
                new Read("glossary", g -> g.getGlossaryTerms("My Demo")),
                new Read("open issues", g -> g.getOpenIssues("My Demo", IssueSeverity.HIGH)),
                new Read("open issues, all", g -> g.getOpenIssues("My Demo", null)),
                new Read("annotations", g -> g.getAnnotations("My Demo", "Goal", 7)),
                new Read("entity", g -> g.getEntity("My Demo", "Goal", 7)),
                new Read("neighbors", g -> g.getEntityNeighbors("My Demo", "Goal", 7)),
                new Read("search", g -> g.searchProjectEntities("My Demo", "tool & bench", "Goal", 20, 10)),
                new Read("search, plain", g -> g.searchProjectEntities("My Demo", "tool", null, null, null)),
                new Read("source", g -> g.getSource("My Demo", "doc", "spec v2.md")),
                new Read("source entities", g -> g.findEntitiesBySource("My Demo", "doc", "spec.md", "Goal:x")),
                new Read("source entities, whole", g -> g.findEntitiesBySource("My Demo", "doc", "spec.md", null)),
                new Read("traceability", g -> g.getTraceability("My Demo", "NO_GOAL,NO_STORY")),
                new Read("diagram", g -> g.getDiagram("My Demo", "sequence", "UC-1", 4L, "GO-2", 3, "SE-1", "plantuml")),
                new Read("diagram, plain", g -> g.getDiagram("My Demo", "goal-graph", null, null, null, null, null, null)),
                new Read("by key", g -> g.getEntityByKey("My Demo", "GO-ABC123")),
                new Read("report", g -> g.runReport("My Demo", "gherkin", Map.of("tag", "a&b"))),
                new Read("baselines", g -> g.listBaselines("My Demo")),
                new Read("baseline diff", g -> g.diffBaselines("My Demo", 3L, "current")),
                new Read("baseline diff to now", g -> g.diffBaselines("My Demo", 3L, null)),
                new Read("imports", g -> g.listImportSessions("My Demo")),
                new Read("import", g -> g.getImportSession("My Demo", 9L)),
                new Read("sources", g -> g.listSources("My Demo")),
                new Read("compare sources", g -> g.compareSources("My Demo", "doc", "a.md", "jira", "CON-1")),
                new Read("entity sources", g -> g.getEntitySources("My Demo", "Story", 5)),
                new Read("content", g -> g.getProjectContent("My Demo", "open")),
                new Read("model", g -> g.getProjectModel("My Demo", "Goal,Story")),
                new Read("context", g -> g.getProjectContext("My Demo", IssueSeverity.LOW)));
    }

    @Test
    void eachReadReachesTheServersGatewayWithTheSameArguments() {
        for (Read read : reads()) {
            QueryGateway server = mock(QueryGateway.class);
            MockMvc mvc = MockMvcBuilders.standaloneSetup(new GatewayQueryController(server)).build();
            RestQueryGateway client = new RestQueryGateway(RestClient.builder()
                    .requestFactory(new MockMvcClientHttpRequestFactory(mvc)).build());

            read.call().accept(client);

            read.call().accept(verify(server));
        }
    }

    /** #649: the history is a file, so it is streamed rather than read as JSON. */
    @Test
    void theBaselineHistoryIsStreamedAndARefusalKeepsItsStatus() throws Exception {
        QueryGateway server = mock(QueryGateway.class);
        doAnswer(call -> {
            call.getArgument(1, java.io.OutputStream.class).write(new byte[] { 'P', 'K', 3 });
            return null;
        }).when(server).exportBaselineHistory(eq("My Demo"), any());
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN, "no")).when(server)
                .exportBaselineHistory(eq("Secret"), any());
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new GatewayQueryController(server)).build();
        RestQueryGateway client = new RestQueryGateway(RestClient.builder()
                .requestFactory(new MockMvcClientHttpRequestFactory(mvc)).build());

        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        client.exportBaselineHistory("My Demo", out);
        assertThat(out.toByteArray()).containsExactly('P', 'K', 3);

        assertThatThrownBy(() -> client.exportBaselineHistory("Secret", out))
                .isInstanceOfSatisfying(RestClientResponseException.class,
                        e -> assertThat(e.getStatusCode().value()).isEqualTo(403));
    }
}
