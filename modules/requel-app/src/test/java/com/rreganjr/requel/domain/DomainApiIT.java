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
package com.rreganjr.requel.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;

/**
 * Issue #514 over HTTP: anyone signed in lists and reads domains, through the app's API and the
 * gateway; a SystemAdmin loads one with LoadDomain, as JSON or a multipart upload; anyone else
 * gets a 403; an invalid file is a 422 with every problem.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DomainApiIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	private String adminToken;
	private String projectToken;

	@BeforeAll
	void signIn() throws Exception {
		initializeBaselineData();
		adminToken = login("admin", "admin");
		projectToken = login("project", "project");
	}

	@Test
	void anyoneSignedInListsAndReadsDomains() throws Exception {
		JsonNode list = read(projectToken, "/api/domains");
		JsonNode fixture = byKey(list, "fixture-domain");
		assertThat(fixture.path("name").asString()).isEqualTo("Fixture Domain");
		assertThat(fixture.path("version").asInt()).isEqualTo(1);
		assertThat(fixture.path("entityCount").asInt()).isEqualTo(10);
		assertThat(fixture.path("questionCount").asInt()).isEqualTo(2);

		JsonNode domain = read(projectToken, "/api/domains/fixture-domain");
		// #644: the list counts what the domain's page shows
		assertThat(fixture.path("starterItemCount").asInt()).isEqualTo(4).isEqualTo(size(domain.path("base")));
		assertThat(fixture.path("initialQuestionCount").asInt()).isEqualTo(1)
				.isEqualTo(domain.path("questions").size());
		assertThat(domain.path("base").path("goals").findValuesAsString("name"))
				.containsExactly("Pages load fast");
		assertThat(domain.path("questions").get(0).path("options").findValuesAsString("text"))
				.contains("Self-hosted", "A site builder");
	}

	@Test
	void aDomainWithNothingInItCountsNothing() throws Exception {
		command(adminToken, Map.of("content", "<domain xmlns=\"http://www.rreganjr.com/requel\""
				+ " key=\"fixture-empty\" version=\"1\"><name>Fixture Empty</name></domain>"))
				.andExpect(status().isOk());

		JsonNode empty = byKey(read(projectToken, "/api/domains"), "fixture-empty");
		assertThat(empty.path("starterItemCount").asInt(-1)).isZero();
		assertThat(empty.path("initialQuestionCount").asInt(-1)).isZero();
		assertThat(size(read(projectToken, "/api/domains/fixture-empty").path("base"))).isZero();
	}

	@Test
	void addingAnotherVersionThanTheOneReviewedIsA409WithItsOwnCode() throws Exception {
		String name = "Reviewed " + System.nanoTime();
		command(projectToken, "EditProject", Map.of("name", name, "organizationName", "DomainApiOrg"))
				.andExpect(status().isOk());
		Map<String, Object> input = Map.of("projectName", name, "domainKey", "fixture-domain",
				"expectedVersion", 7);

		MvcResult refused = command(projectToken, "AddDomain", input).andExpect(status().isConflict())
				.andReturn();
		JsonNode body = objectMapper.readTree(refused.getResponse().getContentAsString());
		assertThat(body.path("error").asString()).isEqualTo("DOMAIN_VERSION_CHANGED");
		assertThat(body.path("message").asString()).contains("Fixture Domain").contains("version 1")
				.contains("version 7");
		mockMvc.perform(post("/api/gateway/commands/AddDomain")
				.header("Authorization", "Bearer " + projectToken)
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(input)))
				.andExpect(status().isConflict());
	}

	@Test
	void anUnknownKeyIsNotFound() throws Exception {
		mockMvc.perform(get("/api/domains/no-such-domain")
				.header("Authorization", "Bearer " + projectToken)).andExpect(status().isNotFound());
	}

	@Test
	void theGatewayReadsDomainsToo() throws Exception {
		assertThat(byKey(read(projectToken, "/api/gateway/query/domains"), "fixture-domain")
				.path("version").asInt()).isEqualTo(1);
		assertThat(read(projectToken, "/api/gateway/query/domains/fixture-domain").path("key")
				.asString()).isEqualTo("fixture-domain");
	}

	@Test
	void aSystemAdminLoadsADomainAndLoadingItAgainChangesNothing() throws Exception {
		String xml = new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE),
				"fixture-api", "Fixture Api"), StandardCharsets.UTF_8);

		JsonNode loaded = entity(command(adminToken, Map.of("content", xml))
				.andExpect(status().isOk()));
		assertThat(loaded.path("key").asString()).isEqualTo("fixture-api");
		assertThat(loaded.path("outcome").asString()).isEqualTo("LOADED");

		String base64 = Base64.getEncoder().encodeToString(xml.getBytes(StandardCharsets.UTF_8));
		JsonNode again = entity(command(adminToken, Map.of("contentBase64", base64))
				.andExpect(status().isOk()));
		assertThat(again.path("outcome").asString()).isEqualTo("UNCHANGED");
		assertThat(again.path("previousVersion").asInt()).isEqualTo(1);

		assertThat(byKey(read(projectToken, "/api/domains"), "fixture-api").path("name").asString())
				.isEqualTo("Fixture Api");
	}

	@Test
	void aSystemAdminCanUploadTheFile() throws Exception {
		byte[] xml = DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE),
				"fixture-upload", "Fixture Upload");
		MvcResult result = mockMvc.perform(multipart("/api/commands/LoadDomain")
				.file(new MockMultipartFile("file", "fixture-upload.xml", "application/xml", xml))
				.header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk())
				.andReturn();
		assertThat(objectMapper.readTree(result.getResponse().getContentAsString())
				.path("entity").path("outcome").asString()).isEqualTo("LOADED");
	}

	@Test
	void theGatewayLoadsADomainForASystemAdminOnly() throws Exception {
		String xml = new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE),
				"fixture-gateway", "Fixture Gateway"), StandardCharsets.UTF_8);
		String input = objectMapper.writeValueAsString(Map.of("content", xml));
		mockMvc.perform(post("/api/gateway/commands/LoadDomain")
				.header("Authorization", "Bearer " + projectToken)
				.contentType(MediaType.APPLICATION_JSON).content(input))
				.andExpect(status().is4xxClientError());
		MvcResult result = mockMvc.perform(post("/api/gateway/commands/LoadDomain")
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON).content(input))
				.andExpect(status().isOk()).andReturn();
		assertThat(objectMapper.readTree(result.getResponse().getContentAsString())
				.path("outcome").asString()).isEqualTo("LOADED");
	}

	@Test
	void anyoneElseCannotLoadADomain() throws Exception {
		String xml = new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE),
				"fixture-denied", "Fixture Denied"), StandardCharsets.UTF_8);
		command(projectToken, Map.of("content", xml)).andExpect(status().isForbidden());
		mockMvc.perform(get("/api/domains/fixture-denied")
				.header("Authorization", "Bearer " + adminToken)).andExpect(status().isNotFound());
	}

	@Test
	void anInvalidFileIsA422WithEveryProblem() throws Exception {
		String xml = new String(DomainLoaderIT.rekey(
				DomainLoaderIT.read("xml/domains/fixture-domain-bad-severity.xml"), "fixture-invalid",
				"Fixture Invalid"), StandardCharsets.UTF_8);
		MvcResult result = command(adminToken, Map.of("content", xml))
				.andExpect(status().isUnprocessableEntity()).andReturn();
		JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
		assertThat(body.toString()).contains("URGENT");
		mockMvc.perform(get("/api/domains/fixture-invalid")
				.header("Authorization", "Bearer " + adminToken)).andExpect(status().isNotFound());
	}

	@Test
	void noFileIsRefused() throws Exception {
		command(adminToken, Map.of()).andExpect(status().is4xxClientError());
	}

	private ResultActions command(String token, Map<String, Object> input) throws Exception {
		return command(token, "LoadDomain", input);
	}

	private ResultActions command(String token, String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input)));
	}

	private JsonNode entity(ResultActions actions) throws Exception {
		return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString())
				.path("entity");
	}

	private JsonNode read(String token, String path) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get(path)
				.header("Authorization", "Bearer " + token)).andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString());
	}

	/** How many entities a domain read's base set or answer holds, of every type. */
	private static int size(JsonNode entities) {
		int size = 0;
		for (JsonNode ofOneType : entities) {
			size += ofOneType.size();
		}
		return size;
	}

	private static JsonNode byKey(JsonNode list, String key) {
		for (JsonNode node : list) {
			if (key.equals(node.path("key").asString())) {
				return node;
			}
		}
		throw new AssertionError("no domain " + key + " in " + list);
	}

	private String login(String username, String password) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username,
						"password", password))))
				.andExpect(status().isOk()).andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString()).get("token")
				.asString();
	}
}
