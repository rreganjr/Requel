/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;

/**
 * Issue #631: what the redesigned stakeholder pages rely on. The list counts each stakeholder's goals,
 * and the page saves a project user's team and their permissions separately.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StakeholderPagesIT extends AbstractIntegrationTestCase {

	private static final String GOAL_EDIT = "com.rreganjr.requel.project.Goal[Edit]";
	private static final String GOAL_DELETE = "com.rreganjr.requel.project.Goal[Delete]";
	private static final String STORY_EDIT = "com.rreganjr.requel.project.Story[Edit]";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	private long ts;
	private String token;
	private String project;

	@BeforeAll
	void setUpFixture() throws Exception {
		initializeBaselineData();
		ts = System.currentTimeMillis();
		MvcResult login = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"admin\",\"password\":\"admin\"}")).andExpect(status().isOk()).andReturn();
		token = objectMapper.readTree(login.getResponse().getContentAsString()).get("token").asText();
		project = "stakeholder-pages-" + ts;
		createProject(project);
	}

	@Test
	void theListCountsEachStakeholdersGoals() throws Exception {
		long fares = goal(project, "Keep fares accessible");
		long cap = goal(project, "Honor the daily fare cap");
		long board = stakeholder(project, "Transit board").get("id").asLong();
		long riders = stakeholder(project, "Riders").get("id").asLong();
		stakeholder(project, "Auditors");
		link("AddGoalToGoalContainer", project, board, fares);
		link("AddGoalToGoalContainer", project, board, cap);
		link("AddGoalToGoalContainer", project, riders, fares);
		// Another project's stakeholder has the same name and goals of its own.
		String other = project + "-other";
		createProject(other);
		long elsewhere = stakeholder(other, "Transit board").get("id").asLong();
		link("AddGoalToGoalContainer", other, elsewhere, goal(other, "Keep fares accessible"));

		assertThat(goalCounts(project)).containsEntry("Transit board", 2).containsEntry("Riders", 1)
				.containsEntry("Auditors", 0);
		assertThat(goalCounts(other)).containsEntry("Transit board", 1);

		link("RemoveGoalFromGoalContainer", project, board, fares);
		assertThat(goalCounts(project)).containsEntry("Transit board", 1).containsEntry("Riders", 1);
		JsonNode detail = read("/api/projects/" + project + "/stakeholders/" + board);
		assertThat(detail.get("goalCount").asInt()).isEqualTo(1);
		assertThat(detail.get("goals")).hasSize(1);
	}

	@Test
	void savingTheTeamLeavesThePermissionsAndSavingThePermissionsLeavesTheTeam() throws Exception {
		JsonNode created = userStakeholder("maya", Map.of("teamName", "Operations", "permissionKeys",
				List.of(GOAL_EDIT, STORY_EDIT)));
		assertThat(permissions(created)).containsExactlyInAnyOrder(GOAL_EDIT, STORY_EDIT);

		// Save details: the team, without permissionKeys.
		JsonNode moved = userStakeholder("maya", Map.of("teamName", "Customer experience", "version",
				created.get("version").asInt()));
		assertThat(team(moved)).isEqualTo("Customer experience");
		assertThat(permissions(moved)).containsExactlyInAnyOrder(GOAL_EDIT, STORY_EDIT);

		// Save access: every permission, with the team as it was last saved.
		JsonNode granted = userStakeholder("maya", Map.of("teamName", "Customer experience", "permissionKeys",
				List.of(GOAL_EDIT, GOAL_DELETE, STORY_EDIT), "version", moved.get("version").asInt()));
		assertThat(team(granted)).isEqualTo("Customer experience");
		assertThat(permissions(granted)).containsExactlyInAnyOrder(GOAL_EDIT, GOAL_DELETE, STORY_EDIT);

		// No team clears it, and still leaves the permissions.
		JsonNode cleared = userStakeholder("maya", Map.of("version", granted.get("version").asInt()));
		assertThat(team(cleared)).isNull();
		assertThat(permissions(cleared)).containsExactlyInAnyOrder(GOAL_EDIT, GOAL_DELETE, STORY_EDIT);
	}

	/** Each save changes the version, so the page has to send the one the save before it answered with. */
	@Test
	void eachOfTheTwoSavesRefusesAnOldVersion() throws Exception {
		JsonNode created = userStakeholder("nina", Map.of("teamName", "Operations", "permissionKeys",
				List.of(GOAL_EDIT)));
		int old = created.get("version").asInt();
		JsonNode moved = userStakeholder("nina", Map.of("teamName", "Design", "version", old));
		assertThat(moved.get("version").asInt()).isGreaterThan(old);

		assertThat(statusOf("EditUserStakeholder", stakeholderInput("nina", Map.of("teamName", "Operations",
				"permissionKeys", List.of(GOAL_EDIT, GOAL_DELETE), "version", old)))).isEqualTo(409);
		int current = userStakeholder("nina", Map.of("teamName", "Design", "permissionKeys",
				List.of(GOAL_EDIT, GOAL_DELETE), "version", moved.get("version").asInt())).get("version").asInt();
		assertThat(current).isGreaterThan(moved.get("version").asInt());
		assertThat(statusOf("EditUserStakeholder", stakeholderInput("nina", Map.of("teamName", "Sales",
				"version", moved.get("version").asInt())))).isEqualTo(409);
	}

	// ---- helpers ------------------------------------------------------------------------------

	private Map<String, Integer> goalCounts(String projectName) throws Exception {
		Map<String, Integer> counts = new HashMap<>();
		for (JsonNode s : read("/api/projects/" + projectName + "/stakeholders")) {
			counts.put(s.get("name").asText(), s.get("goalCount").asInt());
			assertThat(s.has("goals")).as("the list has the counts, not the goals").isFalse();
		}
		return counts;
	}

	private void createProject(String name) throws Exception {
		command("EditProject", Map.of("name", name, "text", "#631", "organizationName", "StakeholderPagesOrg"));
	}

	private long goal(String projectName, String name) throws Exception {
		return command("EditGoal", Map.of("projectName", projectName, "name", name, "text", "t")).get("id").asLong();
	}

	private JsonNode stakeholder(String projectName, String name) throws Exception {
		return command("EditNonUserStakeholder", Map.of("projectName", projectName, "name", name, "text", "t"));
	}

	private void link(String command, String projectName, long stakeholder, long goal) throws Exception {
		command(command, Map.of("projectName", projectName, "goalContainerId", stakeholder, "goalId", goal,
				"containerType", "Stakeholder"));
	}

	private JsonNode userStakeholder(String user, Map<String, Object> input) throws Exception {
		if (!input.containsKey("version")) {
			String username = user + "-" + ts;
			command("EditUser", Map.of("username", username, "name", user, "password", "pw-" + username,
					"repassword", "pw-" + username, "emailAddress", username + "@example.com",
					"organizationName", "StakeholderPagesOrg", "userRoleNames", List.of("ProjectUserRole")));
		}
		return command("EditUserStakeholder", stakeholderInput(user, input));
	}

	private Map<String, Object> stakeholderInput(String user, Map<String, Object> input) {
		Map<String, Object> body = new HashMap<>(input);
		body.put("projectName", project);
		body.put("username", user + "-" + ts);
		return body;
	}

	private static String team(JsonNode stakeholder) {
		return stakeholder.get("userDetails").path("teamName").textValue();
	}

	private static List<String> permissions(JsonNode stakeholder) {
		List<String> keys = new ArrayList<>();
		stakeholder.get("userDetails").get("permissionKeys").forEach(key -> keys.add(key.asText()));
		return keys;
	}

	private JsonNode read(String path) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get(path).header("Authorization", "Bearer " + token))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
	}

	private int statusOf(String command, Map<String, Object> input) throws Exception {
		return send(command, input).getResponse().getStatus();
	}

	private JsonNode command(String command, Map<String, Object> input) throws Exception {
		MvcResult result = send(command, input);
		assertThat(result.getResponse().getStatus())
				.as("%s: %s", command, result.getResponse().getContentAsString()).isEqualTo(200);
		return objectMapper.readTree(result.getResponse().getContentAsString()).get("entity");
	}

	private MvcResult send(String command, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + command).header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(input))).andReturn();
	}
}
