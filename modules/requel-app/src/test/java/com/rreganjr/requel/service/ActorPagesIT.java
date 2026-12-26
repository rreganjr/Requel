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
import java.util.stream.StreamSupport;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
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

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;

/**
 * Issue #630: where an actor is used, and as what. The Actors list counts the same use cases and stories
 * the actor's page lists, from what each of those says its actors are.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ActorPagesIT extends AbstractIntegrationTestCase {

	private static final String PRIMARY = "primary";
	private static final String ADDITIONAL = "additional";
	private static final String BOTH = "primary and additional";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private JdbcTemplate jdbc;

	private String token;
	private String project;
	private int projects;

	@BeforeAll
	void signIn() throws Exception {
		initializeBaselineData();
		MvcResult login = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"admin\",\"password\":\"admin\"}")).andExpect(status().isOk()).andReturn();
		token = objectMapper.readTree(login.getResponse().getContentAsString()).get("token").asText();
	}

	@BeforeEach
	void newProject() throws Exception {
		project = createProject("actor-pages-" + System.currentTimeMillis() + "-" + ++projects);
	}

	@Test
	void theListCountsTheUsesTheActorsPageShows() throws Exception {
		long rider = actor("Rider");
		long attendant = actor("Station attendant");
		actor("Auditor");
		useCase("Tap a fare card", "Rider");
		add(attendant, "UseCase", useCase("Report a damaged card", "Rider"));
		long both = useCase("Buy a fare card", "Rider");
		add(rider, "UseCase", both);
		long paid = story("Tap without cash", "Rider");
		add(attendant, "Story", paid);
		add(attendant, "Story", story("Help at the gate", null));
		add("AddGoalToGoalContainer", Map.of("goalId", goal("Keep fares accessible"), "goalContainerId", rider,
				"containerType", "Actor"));
		// Another project's actor and use case have the same names.
		String here = project;
		project = createProject(here + "-other");
		actor("Rider");
		useCase("Tap a fare card", "Rider");
		project = here;

		assertThat(uses(rider)).containsExactly("UseCase Buy a fare card: " + BOTH,
				"UseCase Report a damaged card: " + PRIMARY, "UseCase Tap a fare card: " + PRIMARY,
				"Story Tap without cash: " + PRIMARY);
		assertThat(uses(attendant)).containsExactly("UseCase Report a damaged card: " + ADDITIONAL,
				"Story Help at the gate: " + ADDITIONAL, "Story Tap without cash: " + ADDITIONAL);
		assertThat(listed("Rider")).isEqualTo("3 use cases, 1 stories");
		assertThat(listed("Station attendant")).isEqualTo("1 use cases, 2 stories");
		assertThat(listed("Auditor")).isEqualTo("0 use cases, 0 stories");
		// The project's traceability gaps agree: an actor that is only a story's primary one is used too.
		actor("Host");
		story("Greet the riders", "Host");
		assertThat(StreamSupport.stream(read("/traceability").get("gaps").spliterator(), false)
				.filter(gap -> gap.get("kind").asText().equals("ACTOR_NOT_USED"))
				.map(gap -> gap.get("entity").get("name").asText())).containsExactly("Auditor");

		JsonNode detail = read("/actors/" + rider);
		assertThat(detail.get("useCaseCount").asInt()).isEqualTo(3);
		assertThat(detail.get("storyCount").asInt()).isEqualTo(1);
		assertThat(detail.get("referencedByUseCases")).hasSize(3);
		assertThat(detail.get("referencedByStories")).hasSize(1);
		assertThat(detail.get("uses").get(0).get("entityKey").asText()).startsWith("UC-");

		// A role is by the actor, not its name.
		command("EditActor", Map.of("projectName", project, "actorId", rider, "name", "Passenger"));
		assertThat(uses(rider)).hasSize(4).contains("Story Tap without cash: " + PRIMARY);
		assertThat(listed("Passenger")).isEqualTo("3 use cases, 1 stories");
	}

	/** Ids are per type, so a use case and a story can have the same one. */
	@Test
	void aUseCaseAndAStoryWithTheSameIdAreTwoUses() throws Exception {
		long rider = actor("Rider");
		long useCase = useCase("Use case 0", "Rider");
		long story = story("Story 0", null);
		for (int i = 1; useCase != story; i++) {
			if (useCase < story) {
				useCase = useCase("Use case " + i, "Rider");
			} else {
				story = story("Story " + i, null);
			}
		}
		int useCases = read("/actors/" + rider).get("useCaseCount").asInt();
		add(rider, "Story", story);

		JsonNode detail = read("/actors/" + rider);
		assertThat(detail.get("useCaseCount").asInt()).isEqualTo(useCases);
		assertThat(detail.get("storyCount").asInt()).isEqualTo(1);
		remove(rider, "Story", story);
		assertThat(read("/actors/" + rider).get("useCaseCount").asInt()).isEqualTo(useCases);
		assertThat(uses(rider)).noneMatch(use -> use.startsWith("Story"));
	}

	/** Older data can lack the row that leads from the actor to its use case, or keep one for an item it left. */
	@Test
	void theUsesAreWhatTheUseCasesAndStoriesSay() throws Exception {
		long rider = actor("Rider");
		actor("Operator");
		long tap = useCase("Tap a fare card", "Rider");
		long other = useCase("Close the station", "Operator");
		long story = story("Tap without cash", "Rider");
		jdbc.update("delete from actor_actorcontainers where actor_id = ? and actorcontainer_id = ?"
				+ " and actorcontainer_type = 'com.rreganjr.requel.project.UseCase'", rider, tap);
		jdbc.update("delete from actor_actorcontainers where actor_id = ? and actorcontainer_id = ?"
				+ " and actorcontainer_type = 'com.rreganjr.requel.project.Story'", rider, story);
		jdbc.update("insert into actor_actorcontainers (actor_id, actorcontainer_id, actorcontainer_type)"
				+ " values (?, ?, 'com.rreganjr.requel.project.UseCase')", rider, other);

		assertThat(uses(rider)).containsExactly("UseCase Tap a fare card: " + PRIMARY,
				"Story Tap without cash: " + PRIMARY);
		assertThat(listed("Rider")).isEqualTo("1 use cases, 1 stories");
	}

	@Test
	void removingTheAdditionalActorLeavesThePrimaryOne() throws Exception {
		long rider = actor("Rider");
		for (String type : List.of("UseCase", "Story")) {
			long item = type.equals("Story") ? story("Tap without cash", "Rider") : useCase("Tap a fare card", "Rider");
			add(rider, type, item);
			assertThat(uses(rider)).anyMatch(use -> use.startsWith(type) && use.endsWith(": " + BOTH));
			JsonNode container = remove(rider, type, item);
			assertThat(container.get("primaryActorName").asText()).isEqualTo("Rider");
			assertThat(container.get("actors")).isEmpty();
			assertThat(uses(rider)).anyMatch(use -> use.startsWith(type) && use.endsWith(": " + PRIMARY));
		}
		assertThat(listed("Rider")).isEqualTo("1 use cases, 1 stories");
	}

	@Test
	void changingThePrimaryActorLeavesTheAdditionalOne() throws Exception {
		long rider = actor("Rider");
		long operator = actor("Operator");
		for (String type : List.of("UseCase", "Story")) {
			boolean isStory = type.equals("Story");
			long item = isStory ? story("Tap without cash", "Rider") : useCase("Tap a fare card", "Rider");
			add(rider, type, item);
			command(isStory ? "EditStory" : "EditUseCase", Map.of("projectName", project, isStory ? "storyId" : "useCaseId",
					item, "primaryActorName", "Operator"));
			assertThat(uses(rider)).anyMatch(use -> use.startsWith(type) && use.endsWith(": " + ADDITIONAL));
			assertThat(uses(operator)).anyMatch(use -> use.startsWith(type) && use.endsWith(": " + PRIMARY));
		}
		// Deleting it takes it out of both.
		command("DeleteActor", Map.of("projectName", project, "actorId", rider));
		assertThat(uses(operator)).hasSize(2);
	}

	/** It used to answer that the actor was deleted, and leave it there without its goals. */
	@Test
	void deletingAnActorLeavesItsStoriesWithoutIt() throws Exception {
		long rider = actor("Rider");
		long primary = story("Tap without cash", "Rider");
		long additional = story("Help at the gate", null);
		add(rider, "Story", additional);
		// As in older data, nothing leads from the actor to its stories.
		jdbc.update("delete from actor_actorcontainers where actor_id = ?"
				+ " and actorcontainer_type = 'com.rreganjr.requel.project.Story'", rider);

		command("DeleteActor", Map.of("projectName", project, "actorId", rider));

		assertThat(read("/actors")).isEmpty();
		assertThat(read("/stories/" + primary).has("primaryActorName")).isFalse();
		assertThat(read("/stories/" + additional).get("actors")).isEmpty();
	}

	@Test
	void anActorAUseCaseNeedsIsNotDeleted() throws Exception {
		long rider = actor("Rider");
		long tap = useCase("Tap a fare card", "Rider");
		jdbc.update("delete from actor_actorcontainers where actor_id = ? and actorcontainer_id = ?", rider, tap);

		MvcResult refused = send("DeleteActor", Map.of("projectName", project, "actorId", rider));
		assertThat(refused.getResponse().getStatus()).as(refused.getResponse().getContentAsString()).isEqualTo(422);
		assertThat(refused.getResponse().getContentAsString()).contains("primary actor").contains("Tap a fare card");
		assertThat(uses(rider)).containsExactly("UseCase Tap a fare card: " + PRIMARY);
	}

	// ---- helpers ------------------------------------------------------------------------------

	/** The uses of one actor's page, as "Type name: role". */
	private List<String> uses(long actor) throws Exception {
		return StreamSupport.stream(read("/actors/" + actor).get("uses").spliterator(), false)
				.map(use -> use.get("entityType").asText() + " " + use.get("name").asText() + ": "
						+ (use.get(PRIMARY).asBoolean() && use.get(ADDITIONAL).asBoolean() ? BOTH
								: use.get(PRIMARY).asBoolean() ? PRIMARY : ADDITIONAL)).toList();
	}

	private String listed(String name) throws Exception {
		for (JsonNode actor : read("/actors")) {
			if (actor.get("name").asText().equals(name)) {
				assertThat(actor.has("uses")).as("the list has the counts, not the uses").isFalse();
				return actor.get("useCaseCount").asInt() + " use cases, " + actor.get("storyCount").asInt() + " stories";
			}
		}
		throw new AssertionError("no actor " + name);
	}

	private String createProject(String name) throws Exception {
		command("EditProject", Map.of("name", name, "text", "#630", "organizationName", "ActorPagesOrg"));
		return name;
	}

	private long actor(String name) throws Exception {
		return id(command("EditActor", Map.of("projectName", project, "name", name, "description", "t")));
	}

	private long goal(String name) throws Exception {
		return id(command("EditGoal", Map.of("projectName", project, "name", name, "text", "t")));
	}

	private long useCase(String name, String primaryActor) throws Exception {
		return id(command("EditUseCase", Map.of("projectName", project, "name", name, "text", "t",
				"primaryActorName", primaryActor)));
	}

	private long story(String name, String primaryActor) throws Exception {
		Map<String, Object> input = new HashMap<>(Map.of("projectName", project, "name", name, "text", "t",
				"storyTypeName", "Success"));
		if (primaryActor != null) {
			input.put("primaryActorName", primaryActor);
		}
		return id(command("EditStory", input));
	}

	private void add(long actor, String type, long item) throws Exception {
		add("AddActorToActorContainer", Map.of("actorId", actor, "actorContainerId", item, "containerType", type));
	}

	private void add(String command, Map<String, Object> link) throws Exception {
		Map<String, Object> input = new HashMap<>(link);
		input.put("projectName", project);
		command(command, input);
	}

	/** @return the story or use case it was removed from */
	private JsonNode remove(long actor, String type, long item) throws Exception {
		return command("RemoveActorFromActorContainer", Map.of("projectName", project, "actorId", actor,
				"actorContainerId", item, "containerType", type));
	}

	private static long id(JsonNode entity) {
		return entity.get("id").asLong();
	}

	private JsonNode read(String path) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get("/api/projects/" + project + path)
				.header("Authorization", "Bearer " + token)).andExpect(status().isOk()).andReturn().getResponse()
				.getContentAsString());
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
