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
package com.rreganjr.requel.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #640: the reads behind the References pages, over REST: a source named by a path-like external id with
 * what is linked to it, two sources compared, and who may read them.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class ProjectReferencesIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	private User admin;
	private String ts;
	private String adminToken;
	private Project project;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
		adminToken = login("admin", "admin");
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName("references-" + ts);
		cmd.setText("references test project");
		cmd.setOrganizationName("ReferencesOrg-" + ts);
		project = getCommandHandler().execute(cmd).getProject();
	}

	@Test
	void aSourceIsReadByItsPathLikeIdWithEveryLink() throws Exception {
		String spec = "docs/pilot 2026/Reader (v2) 50%.pdf";
		record("doc", spec, "Pilot specification", null);
		long goal = goal("Honor the daily cap " + ts);
		link(goal, "doc", spec, "§ 2.1", "DERIVED_FROM");
		link(goal, "doc", spec, "§ 2.2", "DERIVED_FROM");
		link(goal, "doc", spec, null, "CITES");

		JsonNode read = json(items(adminToken, "DOC", spec));
		assertThat(read.at("/source/title").asText()).isEqualTo("Pilot specification");
		assertThat(read.at("/source/externalId").asText()).isEqualTo(spec);
		assertThat(read.get("links")).hasSize(3);
		assertThat(read.at("/links/0/entityName").asText()).isEqualTo("Honor the daily cap " + ts);
		assertThat(read.at("/links/0/entityKey").asText()).startsWith("GO-");

		JsonNode listed = json(get("/api/projects/{name}/sources", project.getName())
				.header("Authorization", "Bearer " + adminToken)).at("/sources/0");
		assertThat(listed.get("derivedItemCount").asInt()).isEqualTo(1);
		assertThat(listed.get("citingItemCount").asInt()).isEqualTo(1);
		assertThat(listed.get("derivedCount").asInt()).isEqualTo(2);
	}

	@Test
	void aSourceWithNoLinksIsReadAndOneThatIsNotThereIsA404() throws Exception {
		record("doc", "runbook.md", null, null);
		assertThat(json(items(adminToken, "doc", "runbook.md")).get("links")).isEmpty();
		assertThat(httpStatus(items(adminToken, "doc", "Runbook.md"))).as("an external id keeps its case").isEqualTo(404);
		assertThat(httpStatus(get("/api/projects/{name}/sources/items", "no-such-" + ts).param("system", "doc")
				.param("externalId", "runbook.md").header("Authorization", "Bearer " + adminToken))).isEqualTo(404);
	}

	@Test
	void twoSourcesAreComparedInEitherOrder() throws Exception {
		for (String id : List.of("notes/workshop.md", "pilot-spec", "fare-policy", "runbook")) {
			record("doc", id, null, null);
		}
		defer("notes/workshop.md", "pilot-spec", "The specification was agreed after the workshop.");
		defer("pilot-spec", "fare-policy", null);

		JsonNode up = json(comparison(adminToken, "notes/workshop.md", "fare-policy"));
		assertThat(up.get("winner").asText()).isEqualTo("B");
		assertThat(up.get("chain").findValuesAsText("externalId"))
				.containsExactly("notes/workshop.md", "pilot-spec", "fare-policy");
		JsonNode down = json(comparison(adminToken, "fare-policy", "notes/workshop.md"));
		assertThat(down.get("winner").asText()).isEqualTo("A");
		assertThat(down.get("chain")).isEqualTo(up.get("chain"));

		JsonNode none = json(comparison(adminToken, "runbook", "fare-policy"));
		assertThat(none.get("winner").asText()).isEqualTo("NONE");
		assertThat(none.get("chain")).isEmpty();
		assertThat(httpStatus(comparison(adminToken, "runbook", "missing"))).isEqualTo(404);
	}

	@Test
	void someoneOutsideTheProjectReadsNeither() throws Exception {
		record("doc", "a", null, null);
		record("doc", "b", null, null);
		String outsider = outsider();
		assertThat(httpStatus(items(outsider, "doc", "a"))).isEqualTo(403);
		assertThat(httpStatus(comparison(outsider, "a", "b"))).isEqualTo(403);
	}

	// ---- helpers -----------------------------------------------------------------------------------

	private MockHttpServletRequestBuilder items(String token, String system, String externalId) {
		return get("/api/projects/{name}/sources/items", project.getName()).param("system", system)
				.param("externalId", externalId).header("Authorization", "Bearer " + token);
	}

	private MockHttpServletRequestBuilder comparison(String token, String externalId, String other) {
		return get("/api/projects/{name}/sources/comparison", project.getName()).param("system", "doc")
				.param("externalId", externalId).param("otherSystem", "doc")
				.param("otherExternalId", other).header("Authorization", "Bearer " + token);
	}

	private JsonNode json(MockHttpServletRequestBuilder request) throws Exception {
		return objectMapper.readTree(mockMvc.perform(request).andExpect(status().isOk()).andReturn()
				.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
	}

	private int httpStatus(MockHttpServletRequestBuilder request) throws Exception {
		return mockMvc.perform(request).andReturn().getResponse().getStatus();
	}

	private void record(String system, String externalId, String title, String note) throws Exception {
		command("RecordSource", input("system", system, "externalId", externalId, "title", title, "note", note));
	}

	private void link(long goal, String system, String externalId, String fragment, String relation)
			throws Exception {
		command("LinkSource", input("entityType", "Goal", "entityId", goal, "system", system,
				"externalId", externalId, "fragment", fragment, "relation", relation));
	}

	private void defer(String externalId, String to, String note) throws Exception {
		command("AddSourceAuthority", input("system", "doc", "externalId", externalId,
				"defersToSystem", "doc", "defersToExternalId", to, "note", note));
	}

	private long goal(String name) throws Exception {
		return command("EditGoal", input("name", name, "text", name)).at("/entity/id").asLong();
	}

	/** The project's name with the given names and values; a null value is left out. */
	private Map<String, Object> input(Object... pairs) {
		Map<String, Object> input = new HashMap<>(Map.of("projectName", project.getName()));
		for (int i = 0; i < pairs.length; i += 2) {
			if (pairs[i + 1] != null) {
				input.put((String) pairs[i], pairs[i + 1]);
			}
		}
		return input;
	}

	private JsonNode command(String type, Map<String, Object> input) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/commands/{type}", type)
				.header("Authorization", "Bearer " + adminToken).contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input))).andReturn();
		String body = result.getResponse().getContentAsString();
		assertThat(result.getResponse().getStatus()).as(type + ": " + body).isEqualTo(200);
		return objectMapper.readTree(body);
	}

	private String login(String username, String password) throws Exception {
		return objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asText();
	}

	/** A project user who is on none of this project's teams. */
	private String outsider() throws Exception {
		String username = "references-outsider-" + ts;
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy(admin);
		cmd.setUsername(username);
		cmd.setPassword("outsider-pw");
		cmd.setRepassword("outsider-pw");
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("ReferencesOrg-" + ts);
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
		return login(username, "outsider-pw");
	}
}
