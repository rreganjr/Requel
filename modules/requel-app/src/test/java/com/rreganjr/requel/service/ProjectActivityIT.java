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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.stream.StreamSupport;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;

import jakarta.persistence.EntityManagerFactory;

/**
 * Issue #678: {@code lastActivityAt} on the project reads, which the sidebar orders its projects by and
 * hides the inactive ones with.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ProjectActivityIT extends AbstractIntegrationTestCase {

	private static final Instant LONG_AGO = Instant.parse("2020-02-03T04:05:06Z");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private EntityManagerFactory entityManagerFactory;

	private String admin;
	private String owner;
	private String project;
	private int projects;

	@BeforeAll
	void signIn() throws Exception {
		initializeBaselineData();
		admin = login("admin", "admin");
		String username = "activity-" + System.currentTimeMillis();
		command(admin, "EditUser", Map.of("username", username, "name", "Project owner", "emailAddress",
				username + "@example.invalid", "organizationName", "ActivityOrg", "editable", true, "password", "owner-pw-678",
				"repassword", "owner-pw-678", "userRoleNames", List.of("ProjectUserRole"), "userRolePermissionNames",
				Map.of("ProjectUserRole", List.of("createProjects"))));
		owner = login(username, "owner-pw-678");
	}

	@BeforeEach
	void newProject() throws Exception {
		project = createProject("activity-" + System.currentTimeMillis() + "-" + ++projects);
	}

	@Test
	void aChangeIsActivityWhoeverMadeIt() throws Exception {
		changedLongAgo(project);
		assertThat(listed(admin, project)).isEqualTo(LONG_AGO);

		Instant before = Instant.now();
		command(owner, "EditGoal", Map.of("projectName", project, "name", "Keep fares accessible", "text", "t"));

		assertThat(listed(admin, project)).satisfies(at -> isSince(at, before));
		assertThat(listed(owner, project)).isEqualTo(listed(admin, project));
		assertThat(lastActivity(read(admin, "/api/projects/" + project))).isEqualTo(listed(admin, project));
	}

	@Test
	void aProjectWithNoCommandsWasActiveWhenItWasCreated() throws Exception {
		jdbc.update("delete from command_audit_log where project_id = ?", id(project));
		jdbc.update("update pods set date_created = ? where id = ?", Timestamp.from(LONG_AGO), id(project));

		assertThat(listed(admin, project)).isEqualTo(LONG_AGO);
		assertThat(lastActivity(read(admin, "/api/projects/" + project))).isEqualTo(LONG_AGO);
	}

	/** The file says when the original was created, which isn't when this one last changed. */
	@Test
	void aProjectJustImportedIsActive() throws Exception {
		String xml = mockMvc.perform(get("/api/projects/{name}/export", project).header("Authorization", "Bearer " + admin))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
		String old = xml.replaceAll("dateCreated=\"[^\"]*\"", "dateCreated=\"2020-02-03T04:05:06Z\"");
		assertThat(old).contains("dateCreated=\"2020-02-03T04:05:06Z\"");
		String copy = "Copy of " + project;

		Instant before = Instant.now();
		mockMvc.perform(multipart("/api/commands/ImportProject")
				.file(new MockMultipartFile("input", "", "application/json", objectMapper.writeValueAsBytes(Map.of("name", copy))))
				.file(new MockMultipartFile("file", "project.xml", "application/xml", old.getBytes(StandardCharsets.UTF_8)))
				.header("Authorization", "Bearer " + admin)).andExpect(status().isOk());

		assertThat(listed(admin, copy)).satisfies(at -> isSince(at, before));
	}

	@Test
	void theListIsByNameAndReadsTheActivityOnce() throws Exception {
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		boolean enabled = statistics.isStatisticsEnabled();
		statistics.setStatisticsEnabled(true);
		try {
			long before = activityQueries(statistics);
			read(owner, "/api/projects");
			assertThat(activityQueries(statistics) - before).isEqualTo(1);

			String later = createProject("A " + project);
			createProject("B " + project);
			before = activityQueries(statistics);
			JsonNode list = read(owner, "/api/projects");
			assertThat(activityQueries(statistics) - before).isEqualTo(1);
			assertThat(StreamSupport.stream(list.spliterator(), false).map(p -> p.get("name").asText()).toList())
					.isSorted().contains(later, project);
		} finally {
			statistics.setStatisticsEnabled(enabled);
		}
	}

	/** Saving a goal as it was is a command, but the project's content, and so its version, is the same. */
	@Test
	void activityAloneIsNotANewProjectVersion() throws Exception {
		Map<String, Object> goal = Map.of("projectName", project, "name", "Keep fares accessible", "text", "t");
		long goalId = command(owner, "EditGoal", goal).get("id").asLong();
		String version = baselineFingerprint("before");
		changedLongAgo(project);

		command(owner, "EditGoal", Map.of("projectName", project, "goalId", goalId, "name", "Keep fares accessible",
				"text", "t"));

		assertThat(listed(admin, project)).isAfter(LONG_AGO);
		assertThat(baselineFingerprint("after")).isEqualTo(version);
	}

	// ---- helpers ------------------------------------------------------------------------------

	private void changedLongAgo(String name) throws Exception {
		assertThat(jdbc.update("update command_audit_log set executed_at = ? where project_id = ?", Timestamp.from(LONG_AGO),
				id(name))).isPositive();
	}

	/** MySQL keeps whole seconds, rounded. */
	private static void isSince(Instant at, Instant before) {
		assertThat(at).isBetween(before.minus(1, ChronoUnit.SECONDS), Instant.now().plus(1, ChronoUnit.SECONDS));
	}

	private static long activityQueries(Statistics statistics) {
		long count = 0;
		for (String query : statistics.getQueries()) {
			if (query.contains("CommandAuditLog")) {
				count += statistics.getQueryStatistics(query).getExecutionCount();
			}
		}
		return count;
	}

	private Instant listed(String token, String name) throws Exception {
		for (JsonNode p : read(token, "/api/projects")) {
			if (p.get("name").asText().equals(name)) {
				return lastActivity(p);
			}
		}
		throw new AssertionError("no project " + name);
	}

	private static Instant lastActivity(JsonNode project) {
		return OffsetDateTime.parse(project.get("lastActivityAt").asText()).toInstant();
	}

	private String baselineFingerprint(String name) throws Exception {
		return command(owner, "CreateBaseline", Map.of("projectName", project, "name", name)).get("contentFingerprint").asText();
	}

	private String createProject(String name) throws Exception {
		JsonNode created = command(owner, "EditProject", Map.of("name", name, "text", "#678", "organizationName", "ActivityOrg"));
		assertThat(created.has("lastActivityAt")).as("on the reads only").isFalse();
		return name;
	}

	private long id(String name) throws Exception {
		return read(admin, "/api/projects/" + name).get("id").asLong();
	}

	private String login(String username, String password) throws Exception {
		MvcResult login = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
				.andExpect(status().isOk()).andReturn();
		return objectMapper.readTree(login.getResponse().getContentAsString()).get("token").asText();
	}

	private JsonNode read(String token, String path) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get(path).header("Authorization", "Bearer " + token))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
	}

	private JsonNode command(String token, String command, Map<String, Object> input) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/commands/" + command).header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(input))).andReturn();
		assertThat(result.getResponse().getStatus())
				.as("%s: %s", command, result.getResponse().getContentAsString()).isEqualTo(200);
		return objectMapper.readTree(result.getResponse().getContentAsString()).get("entity");
	}
}
