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
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;

/**
 * #628: saving a scenario's sequence through the API. A row with only an id puts a step in its place
 * and writes nothing to it, so a stale view can't undo a newer edit; a copy takes a shared step's place
 * in one transaction, and only while other scenarios keep the original.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class ScenarioSequenceApiIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	private String projectName;
	private String token;
	private String ts;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		User admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
		projectName = "scenario-sequence-" + ts;
		EditProjectCommand projectCommand = getProjectCommandFactory().newEditProjectCommand();
		projectCommand.setEditedBy(admin);
		projectCommand.setName(projectName);
		projectCommand.setText("scenario sequence test");
		projectCommand.setOrganizationName("ScenarioSequenceOrg-" + ts);
		getCommandHandler().execute(projectCommand);

		token = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"admin\",\"password\":\"admin\"}"))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asString();
	}

	/** AC3: reordering from a stale view keeps a newer edit of a shared step, and doesn't touch it. */
	@Test
	void aRowWithOnlyAnIdMovesTheStepAndLeavesANewerEditAlone() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("taps the card"), newStep("boards"));
		long tapId = stepId(first, 0);
		long boardId = stepId(first, 1);
		JsonNode second = scenario("Apply a cap", newStep("shows the cap"), ref(boardId));

		// Someone changes the shared step after the second scenario was read.
		ok(command("EditScenarioStep", Map.of("projectName", projectName, "stepId", boardId,
				"name", n("boards by the front door"), "text", "Only at the front.",
				"scenarioTypeName", "Alternative", "actorRole", "SYSTEM")));
		int versionBefore = ok(read("/steps/" + boardId)).get("version").asInt();

		JsonNode saved = ok(save(second, ref(boardId), ref(stepId(second, 0))));

		assertThat(stepId(saved, 0)).isEqualTo(boardId);
		assertThat(stepId(saved, 1)).isEqualTo(stepId(second, 0));
		JsonNode board = ok(read("/steps/" + boardId));
		assertThat(board.get("name").asString()).isEqualTo(n("boards by the front door"));
		assertThat(board.get("text").asString()).isEqualTo("Only at the front.");
		assertThat(board.get("scenarioType").asString()).isEqualTo("Alternative");
		assertThat(board.get("actorRole").asString()).isEqualTo("SYSTEM");
		assertThat(board.get("version").asInt()).as("nothing was written to it").isEqualTo(versionBefore);
		assertThat(ok(read("/scenarios/" + first.get("id").asLong())).get("steps").get(0).get("id").asLong())
				.isEqualTo(tapId);
	}

	/** AC1: reusing a step links the saved record; both scenarios have the same id. */
	@Test
	void linkingAStepKeepsItsOneRecordAndSaysWhereItIsUsed() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("boards"));
		JsonNode second = ok(command("EditScenario", input(null, "Apply a cap", "Alternative",
				List.of(newStep("shows the cap"), ref(stepId(first, 0))))));

		assertThat(stepId(second, 1)).isEqualTo(stepId(first, 0));
		JsonNode usedIn = ok(read("/steps/" + stepId(first, 0))).get("usedIn");
		assertThat(usedIn).hasSize(2);
		assertThat(usedIn.get(0).get("name").asString()).isEqualTo(n("Accept a tap"));
		assertThat(usedIn.get(0).get("scenarioType").asString()).isEqualTo("Primary");
		assertThat(usedIn.get(0).get("entityType").asString()).isEqualTo("Scenario");
		assertThat(usedIn.get(0).get("entityKey").asString()).startsWith("SC-");
		assertThat(usedIn.get(1).get("name").asString()).isEqualTo(n("Apply a cap"));
		assertThat(usedIn.get(1).get("scenarioType").asString()).isEqualTo("Alternative");
		JsonNode listed = stepInList("boards");
		assertThat(listed.get("usedIn").asInt()).isEqualTo(2);
		assertThat(listed.get("usedInNames")).extracting(JsonNode::asString)
				.containsExactly(n("Accept a tap"), n("Apply a cap"));
	}

	/** A row with some content still edits the step, and only what it sends. */
	@Test
	void aRowWithContentEditsWhatItSends() throws Exception {
		JsonNode scenario = scenario("Accept a tap", newStep("taps the card"));
		long id = stepId(scenario, 0);
		ok(command("EditScenarioStep", Map.of("projectName", projectName, "stepId", id, "text",
				"Notes added elsewhere.")));

		Map<String, Object> row = ref(id);
		row.put("name", n("taps the reader"));
		ok(save(scenario, row));

		JsonNode step = ok(read("/steps/" + id));
		assertThat(step.get("name").asString()).isEqualTo(n("taps the reader"));
		assertThat(step.get("text").asString()).isEqualTo("Notes added elsewhere.");
	}

	@Test
	void aNestedScenarioIsKeptByItsIdAlone() throws Exception {
		JsonNode inner = scenario("Check the balance", newStep("reads the balance"));
		Map<String, Object> nested = ref(inner.get("id").asLong());
		nested.put("isScenario", true);
		JsonNode outer = scenario("Accept a tap", newStep("taps the card"), nested);

		JsonNode saved = ok(save(outer, nested, ref(stepId(outer, 0))));

		assertThat(saved.get("steps").get(0).get("isScenario").asBoolean()).isTrue();
		JsonNode innerNow = ok(read("/scenarios/" + inner.get("id").asLong()));
		assertThat(innerNow.get("version").asInt()).isEqualTo(inner.get("version").asInt());
		assertThat(innerNow.get("steps")).hasSize(1);
	}

	/** AC4: the copy is a new step in the row's place, with its own notes; the original stays elsewhere. */
	@Test
	void aCopyTakesTheSharedStepsPlaceAndTheOriginalStaysElsewhere() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("taps the card"), newStep("boards"), newStep("sits"));
		long boardId = stepId(first, 1);
		JsonNode second = scenario("Apply a cap", ref(boardId));
		ok(command("EditIssue", Map.of("projectName", projectName, "entityType", "Step", "entityId", boardId,
				"text", "Which door?", "mustBeResolved", false, "severity", "HIGH")));
		assertThat(stepInList("boards").get("openIssues").asInt()).isPositive();

		Map<String, Object> copy = copyOf(boardId, "boards by the front door");
		copy.put("text", "Only at the front.");
		copy.put("actorRole", "PRIMARY_ACTOR");
		JsonNode saved = ok(save(first, ref(stepId(first, 0)), copy, ref(stepId(first, 2))));

		JsonNode placed = saved.get("steps").get(1);
		assertThat(placed.get("id").asLong()).isNotEqualTo(boardId);
		assertThat(placed.get("name").asString()).isEqualTo(n("boards by the front door"));
		assertThat(placed.get("text").asString()).isEqualTo("Only at the front.");
		assertThat(placed.get("actorRole").asString()).isEqualTo("PRIMARY_ACTOR");
		assertThat(stepId(saved, 0)).isEqualTo(stepId(first, 0));
		assertThat(stepId(saved, 2)).isEqualTo(stepId(first, 2));
		JsonNode kept = ok(read("/scenarios/" + second.get("id").asLong())).get("steps").get(0);
		assertThat(kept.get("id").asLong()).isEqualTo(boardId);
		assertThat(kept.get("name").asString()).isEqualTo(n("boards"));
		JsonNode original = ok(read("/steps/" + boardId));
		assertThat(original.get("usedIn")).hasSize(1);
		assertThat(annotationTexts(boardId)).contains("Which door?");
		assertThat(annotationTexts(placed.get("id").asLong())).as("its history stays with the original")
				.doesNotContain("Which door?");
	}

	/** AC4: another scenario stopped using the step meanwhile, so replacing it would delete it. */
	@Test
	void aCopyIsRefusedWhenThisIsTheLastScenarioThatUsesTheStep() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("taps the card"), newStep("boards"));
		long boardId = stepId(first, 1);
		JsonNode second = scenario("Apply a cap", newStep("shows the cap"), ref(boardId));
		ok(save(second, ref(stepId(second, 0))));

		JsonNode refused = refused(save(first, ref(stepId(first, 0)), copyOf(boardId, "boards slowly")), 409);

		assertThat(refused.get("error").asString()).isEqualTo("SHARED_STEP_CHANGED");
		assertThat(refused.get("message").asString()).contains(n("boards")).contains("would delete it");
		assertSequence(first, stepId(first, 0), boardId);
		assertThat(stepInList("boards slowly")).as("no orphan").isNull();

		// Keeping the original as well replaces nothing, so it is only a new step.
		ok(save(first, ref(stepId(first, 0)), copyOf(boardId, "boards slowly"), ref(boardId)));
	}

	/** AC4: the row went in another edit. With a version that is what is said; without one, the copy is. */
	@Test
	void aCopyIsRefusedWhenItsRowIsGone() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("taps the card"), newStep("boards"));
		long tapId = stepId(first, 0);
		long boardId = stepId(first, 1);
		scenario("Apply a cap", ref(boardId));
		ok(save(first, ref(tapId)));

		JsonNode stale = refused(save(first, ref(tapId), copyOf(boardId, "boards slowly")), 409);
		assertThat(stale.get("error").asString()).isEqualTo("STALE_VERSION");

		Map<String, Object> unversioned = input(first.get("id").asLong(), null, null,
				List.of(ref(tapId), copyOf(boardId, "boards slowly")));
		JsonNode gone = refused(command("EditScenario", unversioned), 409);
		assertThat(gone.get("error").asString()).isEqualTo("SHARED_STEP_CHANGED");
		assertThat(gone.get("message").asString()).contains("no longer in this scenario");
		assertSequence(first, tapId);
		assertThat(stepInList("boards slowly")).isNull();
	}

	/** AC4: a rejected save leaves the sequence and the shared step, and no half-made copy. */
	@Test
	void aRefusedSaveLeavesNoCopyBehind() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("taps the card"), newStep("boards"));
		long boardId = stepId(first, 1);
		scenario("Apply a cap", ref(boardId));

		JsonNode taken = refused(save(first, ref(stepId(first, 0)), copyOf(boardId, "boards")), 409);
		assertThat(taken.get("error").asString()).isEqualTo("CONFLICT");
		// The copy itself is fine here; the row after it isn't.
		refused(save(first, copyOf(boardId, "boards slowly"), newStep("taps the card"), ref(stepId(first, 0))), 409);
		Map<String, Object> notNew = copyOf(boardId, "boards slowly");
		notNew.put("stepId", stepId(first, 0));
		refused(save(first, notNew), 422);

		assertSequence(first, stepId(first, 0), boardId);
		assertThat(stepInList("boards slowly")).isNull();
		assertThat(ok(read("/steps/" + boardId)).get("usedIn")).hasSize(2);
	}

	/** A step deleted by the change that made the version old is a stale version, not a missing step. */
	@Test
	void aRowWhoseStepWasDeletedIsAStaleVersion() throws Exception {
		JsonNode scenario = scenario("Accept a tap", newStep("taps the card"), newStep("boards"));
		ok(save(scenario, ref(stepId(scenario, 0))));

		JsonNode stale = refused(save(scenario, ref(stepId(scenario, 1)), ref(stepId(scenario, 0))), 409);
		assertThat(stale.get("error").asString()).isEqualTo("STALE_VERSION");

		refused(command("EditScenario", input(scenario.get("id").asLong(), null, null,
				List.of(ref(stepId(scenario, 1))))), 404);
	}

	/** Edit shared step compares the version it is sent, so an old page can't undo a newer edit. */
	@Test
	void editScenarioStepRefusesAnOldVersion() throws Exception {
		long id = stepId(scenario("Accept a tap", newStep("boards")), 0);
		int version = ok(read("/steps/" + id)).get("version").asInt();
		Map<String, Object> edit = new HashMap<>(Map.of("projectName", projectName, "stepId", id,
				"version", version, "text", "First."));
		JsonNode saved = ok(command("EditScenarioStep", edit));
		assertThat(saved.get("version").asInt()).isGreaterThan(version);

		edit.put("text", "Second.");
		JsonNode stale = refused(command("EditScenarioStep", edit), 409);

		assertThat(stale.get("error").asString()).isEqualTo("STALE_VERSION");
		assertThat(ok(read("/steps/" + id)).get("text").asString()).isEqualTo("First.");
		edit.put("version", saved.get("version").asInt());
		ok(command("EditScenarioStep", edit));
	}

	/** Dropping the last use of a plain step still deletes it; another scenario's use keeps it. */
	@Test
	void removingTheLastUseDeletesTheStep() throws Exception {
		JsonNode first = scenario("Accept a tap", newStep("taps the card"), newStep("boards"));
		JsonNode second = scenario("Apply a cap", ref(stepId(first, 1)));

		ok(save(first, ref(stepId(first, 0))));
		assertThat(stepInList("boards")).isNotNull();

		ok(save(second));
		assertThat(stepInList("boards")).isNull();
		read("/steps/" + stepId(first, 1)).andExpect(status().isNotFound());
	}

	// ---- helpers --------------------------------------------------------------------------------

	/** A name of this test's own: step and scenario names are unique together in the project. */
	private String n(String name) {
		return name + " " + ts;
	}

	@SafeVarargs
	private JsonNode scenario(String name, Map<String, Object>... steps) throws Exception {
		return ok(command("EditScenario", input(null, name, "Primary", List.of(steps))));
	}

	/** Saves the scenario as it was read: its id and version, with a new sequence. */
	@SafeVarargs
	private ResultActions save(JsonNode scenario, Map<String, Object>... steps) throws Exception {
		Map<String, Object> input = input(scenario.get("id").asLong(), null, null, List.of(steps));
		input.put("version", scenario.get("version").asInt());
		return command("EditScenario", input);
	}

	private Map<String, Object> input(Long id, String name, String type, List<Map<String, Object>> steps) {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", projectName);
		if (id != null) {
			input.put("scenarioId", id);
		}
		if (name != null) {
			input.put("name", n(name));
			input.put("text", "");
		}
		if (type != null) {
			input.put("scenarioTypeName", type);
		}
		input.put("steps", steps);
		return input;
	}

	private Map<String, Object> newStep(String name) {
		return new HashMap<>(Map.of("name", n(name), "isScenario", false));
	}

	private static Map<String, Object> ref(long stepId) {
		return new HashMap<>(Map.of("stepId", stepId));
	}

	private Map<String, Object> copyOf(long stepId, String name) {
		Map<String, Object> copy = newStep(name);
		copy.put("copyOfStepId", stepId);
		return copy;
	}

	private static long stepId(JsonNode scenario, int index) {
		return scenario.get("steps").get(index).get("id").asLong();
	}

	private void assertSequence(JsonNode scenario, Long... ids) throws Exception {
		assertThat(ok(read("/scenarios/" + scenario.get("id").asLong())).get("steps"))
				.extracting(step -> step.get("id").asLong()).containsExactly(ids);
	}

	private JsonNode stepInList(String name) throws Exception {
		for (JsonNode step : ok(read("/steps"))) {
			if (n(name).equals(step.get("name").asString())) {
				return step;
			}
		}
		return null;
	}

	private String annotationTexts(long stepId) throws Exception {
		return mockMvc.perform(get("/api/annotations").param("entityType", "Step")
				.param("entityId", Long.toString(stepId)).param("projectName", projectName)
				.header("Authorization", "Bearer " + token))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
	}

	private JsonNode refused(ResultActions result, int expectedStatus) throws Exception {
		String body = result.andReturn().getResponse().getContentAsString();
		assertThat(result.andReturn().getResponse().getStatus()).as(body).isEqualTo(expectedStatus);
		return objectMapper.readTree(body);
	}

	private ResultActions command(String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input)));
	}

	private ResultActions read(String path) throws Exception {
		return mockMvc.perform(get("/api/projects/" + projectName + path)
				.header("Authorization", "Bearer " + token));
	}

	private JsonNode ok(ResultActions result) throws Exception {
		String body = result.andReturn().getResponse().getContentAsString();
		int statusCode = result.andReturn().getResponse().getStatus();
		assertThat(statusCode).as(body).isEqualTo(200);
		JsonNode json = objectMapper.readTree(body);
		// a command answers {success, entity, ...}; a read answers the entity itself
		return json.has("entity") && json.has("success") ? json.get("entity") : json;
	}
}
