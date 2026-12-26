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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;

/**
 * Issue #514: no project read, list or command returns a domain or a domain's entities. As the
 * system administrator, who can read every project, each project path is tried with the fixture
 * domain's goal: by id, by key, by search, by the gateway's entity and annotation reads, and with
 * an edit and an annotation command. None of them finds it.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DomainIsolationIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private com.rreganjr.requel.project.DomainLoader loader;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private String token;
	private String project;
	private long goalId;
	private String goalKey;

	@BeforeAll
	void setUp() throws Exception {
		initializeBaselineData();
		User admin = getUserRepository().findUserByUsername("admin");
		project = "domain-isolation-" + System.currentTimeMillis();
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(project);
		command.setText("domain isolation test");
		Project created = getCommandHandler().execute(command).getProject();
		assertThat(created).isNotNull();
		Map<String, Object> goal = jdbcTemplate.queryForMap("SELECT g.id, g.entity_key FROM goals g"
				+ " JOIN pods p ON p.id = g.projectordomain_id WHERE p.domain_key = 'fixture-domain'"
				+ " AND g.name = 'Pages load fast'");
		goalId = ((Number) goal.get("id")).longValue();
		goalKey = (String) goal.get("entity_key");
		token = login();
	}

	@Test
	void theProjectListAndProjectReadsDontSeeTheDomain() throws Exception {
		assertThat(body("/api/projects")).doesNotContain("Fixture Domain");
		assertThat(body("/api/gateway/query/projects")).doesNotContain("Fixture Domain");
		mockMvc.perform(get("/api/projects/Fixture Domain").header("Authorization", bearer()))
				.andExpect(status().isNotFound());
		assertThatThrownBy(() -> getProjectRepository().findProjectByName("Fixture Domain"))
				.isInstanceOf(EntityException.class);
	}

	@Test
	void aProjectReadDoesntFindTheDomainsGoal() throws Exception {
		expectStatus("/api/projects/" + project + "/goals/" + goalId, 404);
		expectStatus("/api/projects/" + project + "/entities/by-key/" + goalKey, 404);
		expectStatus("/api/gateway/query/projects/" + project + "/entities/by-key/" + goalKey, 404);
		assertThat(body("/api/projects/" + project + "/search?q=Pages")).doesNotContain(goalKey);
		assertThat(statusOf("/api/gateway/query/projects/" + project + "/entity?entityType=Goal&entityId="
				+ goalId)).isBetween(400, 499);
		assertThat(statusOf("/api/gateway/query/projects/" + project
				+ "/annotations?entityType=Goal&entityId=" + goalId)).isBetween(400, 499);
	}

	@Test
	void findByIdDoesntReturnTheDomainsGoal() {
		assertThatThrownBy(() -> getProjectRepository().findById(Goal.class, goalId))
				.isInstanceOf(EntityException.class);
	}

	/** #645: nor a domain's stakeholders, elements and relationships. */
	@Test
	void aProjectDoesntSeeTheDomainsModelOrStakeholders() throws Exception {
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.MODEL_FIXTURE), "fixture-model-isolation",
				"Fixture Model Isolation"), getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME));
		Map<Class<?>, String> tables = Map.of(com.rreganjr.requel.project.SolutionElement.class, "solution_elements",
				com.rreganjr.requel.project.ModelRelationship.class, "model_relationships",
				com.rreganjr.requel.project.NonUserStakeholder.class, "stakeholders");
		for (Map.Entry<Class<?>, String> type : tables.entrySet()) {
			Long id = jdbcTemplate.queryForObject("SELECT MIN(e.id) FROM " + type.getValue()
					+ " e JOIN pods p ON p.id = e.projectordomain_id WHERE p.domain_key = 'fixture-model-isolation'",
					Long.class);
			assertThatThrownBy(() -> getProjectRepository().findById(type.getKey(), id)).as(type.getValue())
					.isInstanceOf(EntityException.class);
		}
		assertThat(body("/api/projects/" + project + "/stakeholders")).doesNotContain("Finance Team");
		assertThat(body("/api/projects/" + project + "/search?q=Finance")).doesNotContain("Finance Team");
	}

	@Test
	void aProjectCommandCantReachTheDomainsGoal() throws Exception {
		assertThat(command("EditGoal", Map.of("projectName", project, "goalId", goalId,
				"name", "Renamed"))).isBetween(400, 499);
		assertThat(command("EditNote", Map.of("projectName", project, "entityType", "Goal",
				"entityId", goalId, "text", "A note on a domain goal"))).isBetween(400, 499);
		assertThat(jdbcTemplate.queryForObject("SELECT name FROM goals WHERE id = ?", String.class,
				goalId)).isEqualTo("Pages load fast");
	}

	private String bearer() {
		return "Bearer " + token;
	}

	private String body(String path) throws Exception {
		return mockMvc.perform(get(path).header("Authorization", bearer()))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
	}

	private int statusOf(String path) throws Exception {
		return mockMvc.perform(get(path).header("Authorization", bearer())).andReturn()
				.getResponse().getStatus();
	}

	private void expectStatus(String path, int expected) throws Exception {
		assertThat(statusOf(path)).as(path).isEqualTo(expected);
	}

	private int command(String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type).header("Authorization", bearer())
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input))).andReturn().getResponse()
				.getStatus();
	}

	private String login() throws Exception {
		MvcResult result = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", "admin",
						"password", "admin"))))
				.andExpect(status().isOk()).andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString()).get("token")
				.asText();
	}
}
