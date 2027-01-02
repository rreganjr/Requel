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
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayFile;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.GatewayResult;
import java.io.ByteArrayInputStream;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class RestCommandGatewayTest {

    private record Fixture(RestCommandGateway gateway, MockRestServiceServer server) {
    }

    private static Fixture newFixture() {
        RestClient.Builder builder = RestClients.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        return new Fixture(new RestCommandGateway(builder.build()), server);
    }

    @Test
    void dispatchesToGatewayEndpointAndReturnsResult() throws Exception {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/EditGoal"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Requel-Client", "requel-cli"))
                .andExpect(jsonPath("$.name").value("My Goal"))
                .andRespond(withSuccess("{\"id\":7,\"name\":\"My Goal\"}", MediaType.APPLICATION_JSON));

        GatewayResult result = f.gateway().execute(new GatewayRequest("EditGoal", Map.of("name", "My Goal")));

        assertThat(result.commandType()).isEqualTo("EditGoal");
        assertThat(result.result()).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) result.result()).get("id")).isEqualTo(7);
        f.server().verify();
    }

    /** #649: the input as JSON and the file beside it, which a command with a file takes. */
    @Test
    void aFileIsSentBesideTheInput() throws Exception {
        Fixture f = newFixture();
        byte[] zip = { 'P', 'K', 3 };
        f.server().expect(requestTo("/api/gateway/commands/ImportBaselineHistory"))
                .andExpect(header("X-Requel-Client", "requel-cli"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.MULTIPART_FORM_DATA))
                .andExpect(request -> assertThat(((MockClientHttpRequest) request).getBodyAsString())
                        .contains("name=\"input\"").contains("Content-Type: application/json")
                        .contains("{\"projectName\":\"Demo\"}")
                        .contains("name=\"file\"; filename=\"history.zip\"").contains("PK\u0003"))
                .andRespond(withSuccess("{\"imported\":2}", MediaType.APPLICATION_JSON));

        GatewayResult result = f.gateway().execute(new GatewayRequest("ImportBaselineHistory",
                Map.of("projectName", "Demo"), null, new GatewayFile("history.zip", zip.length,
                        () -> new ByteArrayInputStream(zip))));

        assertThat(result.result()).isEqualTo(Map.of("imported", 2));
        f.server().verify();
    }

    /** #649: a refusal from before the gateway, such as a file over the server's limit. */
    @Test
    void aPlainErrorResponseGivesItsMessage() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/ImportBaselineHistory"))
                .andRespond(withStatus(HttpStatus.PAYLOAD_TOO_LARGE).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"TOO_LARGE\",\"message\":\"The file is larger.\"}"));
        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("ImportBaselineHistory", Map.of())))
                .isInstanceOf(GatewayException.class).hasMessage("The file is larger.");
    }

    @Test
    void notAllowedKindComesFromErrorBody() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/DeleteUser"))
                .andRespond(withStatus(HttpStatus.FORBIDDEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"kind\":\"NOT_ALLOWED\",\"message\":\"command 'DeleteUser' is denylisted\"}"));

        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("DeleteUser", Map.of())))
                .isInstanceOf(GatewayException.class)
                .satisfies(e -> {
                    assertThat(((GatewayException) e).getKind()).isEqualTo(GatewayException.Kind.NOT_ALLOWED);
                    assertThat(e.getMessage()).contains("denylisted");
                });
    }

    @Test
    void unauthorizedAndNotAllowedShareStatusButAreDistinguishedByBodyKind() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/EditGoal"))
                .andRespond(withStatus(HttpStatus.FORBIDDEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"kind\":\"UNAUTHORIZED\",\"message\":\"no permission\"}"));

        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("EditGoal", Map.of())))
                .isInstanceOf(GatewayException.class)
                .satisfies(e -> assertThat(((GatewayException) e).getKind())
                        .isEqualTo(GatewayException.Kind.UNAUTHORIZED));
    }

    @Test
    void notFoundKindComesFromErrorBody() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/NoSuchCommand"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"kind\":\"NOT_FOUND\",\"message\":\"Unknown command type: NoSuchCommand\"}"));

        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("NoSuchCommand", Map.of())))
                .isInstanceOf(GatewayException.class)
                .satisfies(e -> assertThat(((GatewayException) e).getKind())
                        .isEqualTo(GatewayException.Kind.NOT_FOUND));
    }

    @Test
    void emptyBodyFallsBackToStatusMapping() {
        // Simulates a 401 from the security layer (before the request reaches the gateway controller),
        // which has no GatewayErrorBody — the client falls back to mapping the status.
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/EditGoal"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("EditGoal", Map.of())))
                .isInstanceOf(GatewayException.class)
                .satisfies(e -> assertThat(((GatewayException) e).getKind())
                        .isEqualTo(GatewayException.Kind.UNAUTHORIZED));
    }

    /** #345: the gateway answers 409 with kind CONFLICT for a name taken or a stale version. */
    @Test
    void conflictKindComesFromErrorBody() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/EditGoal"))
                .andRespond(withStatus(HttpStatus.CONFLICT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"kind\":\"CONFLICT\",\"message\":\"The name conflicts with an existing Goal\"}"));

        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("EditGoal", Map.of())))
                .isInstanceOf(GatewayException.class)
                .satisfies(e -> assertThat(((GatewayException) e).getKind())
                        .isEqualTo(GatewayException.Kind.CONFLICT));
    }

    /** #345: a bare 409 (no error body) maps to CONFLICT too. */
    @Test
    void bareConflictStatusFallsBackToConflict() {
        Fixture f = newFixture();
        f.server().expect(requestTo("/api/gateway/commands/EditGoal"))
                .andRespond(withStatus(HttpStatus.CONFLICT));

        assertThatThrownBy(() -> f.gateway().execute(new GatewayRequest("EditGoal", Map.of())))
                .isInstanceOf(GatewayException.class)
                .satisfies(e -> assertThat(((GatewayException) e).getKind())
                        .isEqualTo(GatewayException.Kind.CONFLICT));
    }
}
