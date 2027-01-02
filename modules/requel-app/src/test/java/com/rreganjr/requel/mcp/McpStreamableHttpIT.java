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
package com.rreganjr.requel.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import tools.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;

/**
 * Issue #555 (found by #509): an MCP call over the Streamable HTTP transport, through the MCP
 * security chain. The transport answers a request over SSE, which completes on an ASYNC dispatch;
 * that dispatch has to be let through. When it was denied, every tool call threw on its async
 * dispatch and leaked a pooled database connection, so the 11th call on a default pool was a 401.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@AutoConfigureMockMvc
public class McpStreamableHttpIT extends AbstractIntegrationTestCase {

	private static final String ACCEPT = "application/json, text/event-stream";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	private String jwt;
	private String sessionId;

	@BeforeAll
	void setUp() throws Exception {
		initializeBaselineData();
		MvcResult login = mockMvc.perform(post("/api/auth/login")
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(
								Map.of("username", "admin", "password", "admin"))))
				.andExpect(status().isOk()).andReturn();
		jwt = objectMapper.readTree(login.getResponse().getContentAsString()).get("token").asString();
		MvcResult init = complete(rpc(null, Map.of("jsonrpc", "2.0", "id", 1, "method", "initialize",
				"params", Map.of("protocolVersion", "2025-06-18", "capabilities", Map.of(),
						"clientInfo", Map.of("name", "McpStreamableHttpIT", "version", "1")))));
		sessionId = init.getResponse().getHeader("Mcp-Session-Id");
		assertThat(sessionId).as("initialize returns a session id").isNotBlank();
		complete(rpc(sessionId, Map.of("jsonrpc", "2.0", "method", "notifications/initialized")));
	}

	@Test
	void aToolCallsAsyncDispatchIsLetThroughAndAnswers() throws Exception {
		for (int id = 2; id < 14; id++) {
			MvcResult result = complete(rpc(sessionId, Map.of("jsonrpc", "2.0", "id", id,
					"method", "tools/call", "params", Map.of("name", "listProjects",
							"arguments", Map.of()))));
			assertThat(result.getResponse().getStatus()).as("call %d", id).isEqualTo(200);
			assertThat(result.getResponse().getContentAsString()).as("call %d", id)
					.contains("\"id\":" + id).contains("\"result\"");
		}
	}

	/** #705: the MCP SDK could refuse a wrong argument itself, with a text that names no other. */
	@Test
	void aWrongArgumentIsRefusedInRequelsWords() throws Exception {
		assertThat(getProject(Map.of("project", "Requel"))).contains("\"isError\":true",
				"Unknown argument \\\"project\\\" for getProject. Valid arguments: projectName.");
		assertThat(getProject(Map.of())).contains("\"isError\":true",
				"Missing required string field: projectName");
	}

	/** #705: Spring Security 7 adds the address as well, and a client may refuse one that is there twice. */
	@Test
	void aCallWithoutATokenIsToldOnceWhereToSignIn() throws Exception {
		MvcResult refused = mockMvc.perform(post("/api/mcp").contentType(MediaType.APPLICATION_JSON)
				.content("{}")).andExpect(status().isUnauthorized()).andReturn();
		assertThat(refused.getResponse().getHeaders("WWW-Authenticate")).containsExactly(
				"Bearer resource_metadata=\"http://localhost/.well-known/oauth-protected-resource\"");
	}

	private String getProject(Map<String, Object> arguments) throws Exception {
		return complete(rpc(sessionId, Map.of("jsonrpc", "2.0", "id", 20, "method", "tools/call",
				"params", Map.of("name", "getProject", "arguments", arguments))))
				.getResponse().getContentAsString();
	}

	private MvcResult rpc(String session, Map<String, Object> body) throws Exception {
		var request = post("/api/mcp").header("Authorization", "Bearer " + jwt)
				.contentType(MediaType.APPLICATION_JSON).header("Accept", ACCEPT)
				.content(objectMapper.writeValueAsString(body));
		if (session != null) {
			request.header("Mcp-Session-Id", session);
		}
		return mockMvc.perform(request).andReturn();
	}

	/** Runs the async dispatch through the filter chain, as the servlet container does. */
	private MvcResult complete(MvcResult result) throws Exception {
		if (!result.getRequest().isAsyncStarted()) {
			return result;
		}
		return mockMvc.perform(asyncDispatch(result)).andReturn();
	}
}
