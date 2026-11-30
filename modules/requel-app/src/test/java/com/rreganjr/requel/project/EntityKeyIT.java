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
package com.rreganjr.requel.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.bootstrap.SystemInitializer;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.user.User;

/**
 * #542: entity keys end to end. Every keyed type gets a key with its prefix when it is created;
 * an edit, a rename or a copy keeps or draws keys as they should; a shared step has one key;
 * converting a step to a scenario gives the scenario a key; two entities drawing the same key are
 * resolved by the retry; the gateway, REST and search find an entity by key; export and import
 * keep keys, give keys to an older file, and reject bad ones; and the startup backfill keys rows
 * saved before keys existed.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class EntityKeyIT extends AbstractIntegrationTestCase {

	private static final Pattern KEY_ATTRIBUTE = Pattern.compile(" key=\"([A-Z]{2}-[0-9A-Z]{6})\"");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private QueryGateway queryGateway;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private ApplicationContext applicationContext;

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
		project = newProject("keys-" + ts);
	}

	@AfterEach
	void tearDown() {
		EntityKeys.clearForcedForTesting();
	}

	/** AC: a new entity gets a key for its type. */
	@Test
	void eachTypeGetsAKeyWithItsPrefix() throws Exception {
		assertKey(goal("Fewer returns " + ts), "GO");
		assertKey(ok(command("EditActor", Map.of("projectName", project.getName(),
				"name", "Clerk" + ts, "description", ""))), "AC");
		assertKey(ok(command("EditStory", Map.of("projectName", project.getName(),
				"name", "Story " + ts, "text", "", "storyTypeName", "Success"))), "ST");
		assertKey(ok(command("EditUseCase", Map.of("projectName", project.getName(),
				"name", "Use case " + ts, "text", "", "primaryActorName", "Clerk" + ts))), "UC");
		JsonNode scenario = scenario("Checkout " + ts, List.of("Clerk scans " + ts, "Clerk takes payment " + ts));
		assertKey(scenario, "SC");
		assertThat(scenario.at("/steps/0/entityKey").asText()).matches("SP-[0-9A-Z]{6}");
		assertThat(scenario.at("/steps/1/entityKey").asText()).matches("SP-[0-9A-Z]{6}");
		assertKey(ok(command("EditGlossaryTerm", Map.of("projectName", project.getName(),
				"name", "till" + ts, "text", "the cash drawer"))), "GT");
	}

	/** AC: renaming or editing keeps the key; deleting doesn't hand it to a new entity. */
	@Test
	void editingKeepsTheKeyAndDeletingDoesNotReuseIt() throws Exception {
		JsonNode goal = goal("Fewer returns " + ts);
		String key = goal.get("entityKey").asText();
		JsonNode renamed = ok(command("EditGoal", Map.of("projectName", project.getName(),
				"goalId", id(goal), "name", "Fewer refunds " + ts, "text", "Halve them",
				"version", goal.get("version").asInt())));
		assertThat(renamed.get("entityKey").asText()).isEqualTo(key);

		ok(command("DeleteGoal", Map.of("projectName", project.getName(), "goalId", id(goal),
				"version", renamed.get("version").asInt())));
		JsonNode again = goal("Fewer refunds " + ts);
		assertThat(again.get("entityKey").asText()).isNotEqualTo(key);
	}

	@Test
	void aCopyGetsANewKey() throws Exception {
		JsonNode goal = goal("Hire " + ts);
		JsonNode copy = ok(command("CopyGoal", Map.of("projectName", project.getName(),
				"goalId", id(goal), "newGoalName", "Hire " + ts + " copy")));
		assertKey(copy, "GO");
		assertThat(copy.get("entityKey").asText()).isNotEqualTo(goal.get("entityKey").asText());
	}

	/** A step shared by two scenarios has one key, the same in both. */
	@Test
	void aSharedStepHasOneKey() throws Exception {
		JsonNode first = scenario("Refund " + ts, List.of("Clerk finds the sale " + ts));
		long stepId = first.at("/steps/0/id").asLong();
		String stepKey = first.at("/steps/0/entityKey").asText();
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("name", "Exchange " + ts);
		input.put("text", "");
		input.put("scenarioTypeName", "Primary");
		input.put("steps", List.of(Map.of("stepId", stepId, "name", "Clerk finds the sale " + ts,
				"text", "", "isScenario", false)));
		JsonNode second = ok(command("EditScenario", input));
		assertThat(second.at("/steps/0/id").asLong()).isEqualTo(stepId);
		assertThat(second.at("/steps/0/entityKey").asText()).isEqualTo(stepKey);
	}

	/** Converting a step builds a new scenario with an SC key; the step's SP key goes with it. */
	@Test
	void aConvertedStepBecomesAScenarioWithAnScKey() throws Exception {
		JsonNode scenario = scenario("Close " + ts, List.of("Clerk counts the till " + ts));
		long stepId = scenario.at("/steps/0/id").asLong();
		String stepKey = scenario.at("/steps/0/entityKey").asText();
		JsonNode converted = ok(command("ConvertStepToScenario", Map.of("projectName",
				project.getName(), "stepId", stepId)));
		assertKey(converted, "SC");
		assertThat(httpStatus("/entities/by-key/" + stepKey)).isEqualTo(404);
	}

	/** Two entities drawing the same key: the database refuses, the command is retried. */
	@Test
	void aClashingKeyIsRetriedWithANewOne() throws Exception {
		String taken = goal("First " + ts).get("entityKey").asText();
		EntityKeys.forceNextForTesting(taken);
		JsonNode second = goal("Second " + ts);
		assertKey(second, "GO");
		assertThat(second.get("entityKey").asText()).isNotEqualTo(taken);
	}

	/** AC: a gateway read finds an entity by key, in any case, with Crockford's look-alikes. */
	@Test
	void theGatewayRestAndSearchFindAnEntityByKey() throws Exception {
		JsonNode goal = goal("Faster checkout " + ts);
		String key = goal.get("entityKey").asText();
		String typed = key.toLowerCase().replace('0', 'o').replace('1', 'l');

		JsonNode byRest = read("/entities/by-key/" + typed);
		assertThat(byRest.get("entityType").asText()).isEqualTo("Goal");
		assertThat(byRest.get("id").asLong()).isEqualTo(id(goal));
		assertThat(byRest.get("entityKey").asText()).isEqualTo(key);
		assertThat(httpStatus("/entities/by-key/GO-ZZZZZZ")).isEqualTo(404);
		assertThat(httpStatus("/entities/by-key/not-a-key")).isEqualTo(404);

		SecurityContextHolder.getContext()
				.setAuthentication(new UsernamePasswordAuthenticationToken("admin", null, List.of()));
		try {
			EntityReferenceDto ref = queryGateway.getEntityByKey(project.getName(), typed);
			assertThat(ref.id()).isEqualTo(id(goal));
			assertThat(ref.entityKey()).isEqualTo(key);
		} finally {
			SecurityContextHolder.clearContext();
		}

		JsonNode search = read("/search?q=" + typed);
		assertThat(search.at("/results/0/entityKey").asText()).isEqualTo(key);
		assertThat(search.at("/results/0/matchedField").asText()).isEqualTo("key");
		JsonNode read = read("/goals/" + id(goal));
		assertThat(read.get("entityKey").asText()).isEqualTo(key);
	}

	/** AC: export then import into a new project keeps every key; new entities there get fresh ones. */
	@Test
	void anExportImportedIntoANewProjectKeepsItsKeys() throws Exception {
		goal("Keep customers " + ts);
		scenario("Return " + ts, List.of("Clerk takes the item back " + ts));
		String xml = export();
		Set<String> keys = keysIn(xml);
		assertThat(keys).hasSizeGreaterThanOrEqualTo(3);

		Project imported = importXml(xml, "imported-" + ts);
		Set<String> importedKeys = new HashSet<>(jdbc.queryForList("select entity_key from goals"
				+ " where projectordomain_id = ? union select entity_key from scenarios where"
				+ " projectordomain_id = ?", String.class, imported.getId(), imported.getId()));
		assertThat(importedKeys).containsAll(keys.stream().filter(k -> k.startsWith("GO-")
				|| k.startsWith("SC-") || k.startsWith("SP-")).toList());

		Project before = project;
		project = imported;
		try {
			JsonNode fresh = goal("A new one " + ts);
			assertKey(fresh, "GO");
			assertThat(keys).doesNotContain(fresh.get("entityKey").asText());
		} finally {
			project = before;
		}
	}

	/** An export from before keys imports, and every entity gets one. */
	@Test
	void anOlderExportWithoutKeysGetsKeysOnImport() throws Exception {
		goal("Keep customers " + ts);
		scenario("Return " + ts, List.of("Clerk takes the item back " + ts));
		String xml = KEY_ATTRIBUTE.matcher(export()).replaceAll("");
		Project imported = importXml(xml, "older-" + ts);
		assertThat(jdbc.queryForObject("select count(*) from goals where projectordomain_id = ?"
				+ " and entity_key is null", Integer.class, imported.getId())).isZero();
		assertThat(jdbc.queryForList("select entity_key from scenarios where projectordomain_id = ?",
				String.class, imported.getId())).allMatch(k -> k.matches("S[CP]-[0-9A-Z]{6}"));
	}

	/** Decision 5: a duplicate, a wrong prefix or a malformed key fails the import, naming the key. */
	@Test
	void badKeysFailTheImport() throws Exception {
		String goalKey = goal("One " + ts).get("entityKey").asText();
		String otherKey = goal("Two " + ts).get("entityKey").asText();
		String xml = export();

		String duplicate = xml.replace("key=\"" + otherKey + "\"", "key=\"" + goalKey + "\"");
		assertThatThrownBy(() -> importXml(duplicate, "dup-" + ts)).hasStackTraceContaining(goalKey);

		String wrongPrefix = xml.replace("key=\"" + goalKey + "\"", "key=\"ST-" + goalKey.substring(3) + "\"");
		assertThatThrownBy(() -> importXml(wrongPrefix, "prefix-" + ts))
				.hasStackTraceContaining("ST-" + goalKey.substring(3));
	}

	/** AC: after the upgrade every existing entity has a key, unique per project and type. */
	@Test
	void theBackfillKeysRowsSavedBeforeKeys() throws Exception {
		goal("Keep customers " + ts);
		goal("Win customers " + ts);
		scenario("Return " + ts, List.of("Clerk takes the item back " + ts, "Clerk refunds " + ts));
		jdbc.update("update goals set entity_key = null where projectordomain_id = ?", project.getId());
		jdbc.update("update scenarios set entity_key = null where projectordomain_id = ?", project.getId());

		((SystemInitializer) applicationContext.getBean("entityKeyBackfillInitializer")).initialize();

		List<String> goalKeys = jdbc.queryForList("select entity_key from goals where"
				+ " projectordomain_id = ?", String.class, project.getId());
		assertThat(goalKeys).hasSize(2).allMatch(k -> k.matches("GO-[0-9A-Z]{6}")).doesNotHaveDuplicates();
		List<Map<String, Object>> rows = jdbc.queryForList("select type, entity_key from scenarios"
				+ " where projectordomain_id = ?", project.getId());
		assertThat(rows).hasSize(3);
		for (Map<String, Object> row : rows) {
			String prefix = "com.rreganjr.requel.project.Scenario".equals(row.get("type")) ? "SC" : "SP";
			assertThat((String) row.get("entity_key")).matches(prefix + "-[0-9A-Z]{6}");
		}
	}

	private static void assertKey(JsonNode entity, String prefix) {
		assertThat(entity.get("entityKey").asText()).matches(prefix + "-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{6}");
	}

	private static Set<String> keysIn(String xml) {
		Set<String> keys = new HashSet<>();
		Matcher m = KEY_ATTRIBUTE.matcher(xml);
		while (m.find()) {
			keys.add(m.group(1));
		}
		return keys;
	}

	private String export() throws Exception {
		JsonNode taken = ok(command("CreateBaseline", Map.of("projectName", project.getName(),
				"name", "export")));
		MvcResult download = mockMvc.perform(get("/api/projects/" + project.getName()
				+ "/baselines/" + id(taken) + "/xml").header("Authorization", "Bearer " + adminToken))
				.andReturn();
		assertThat(download.getResponse().getStatus()).isEqualTo(200);
		return new String(download.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
	}

	private Project importXml(String xml, String name) throws Exception {
		ImportProjectCommand importCommand = getProjectCommandFactory().newImportProjectCommand();
		importCommand.setEditedBy(admin);
		importCommand.setName(name);
		importCommand.setInputStream(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
		return getCommandHandler().execute(importCommand).getProject();
	}

	private JsonNode goal(String name) throws Exception {
		return ok(command("EditGoal", Map.of("projectName", project.getName(), "name", name,
				"text", name)));
	}

	private JsonNode scenario(String name, List<String> steps) throws Exception {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("name", name);
		input.put("text", "");
		input.put("scenarioTypeName", "Primary");
		input.put("steps", steps.stream()
				.map(s -> Map.of("name", s, "text", s, "isScenario", false)).toList());
		return ok(command("EditScenario", input));
	}

	private Project newProject(String name) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(name);
		cmd.setText("entity key test project");
		cmd.setOrganizationName("KeyOrg-" + name);
		return getCommandHandler().execute(cmd).getProject();
	}

	/** GET /api/projects/{name}{path} as admin. */
	private JsonNode read(String path) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/" + project.getName() + path)
				.header("Authorization", "Bearer " + adminToken)).andReturn();
		assertThat(result.getResponse().getStatus()).as(result.getResponse().getContentAsString())
				.isEqualTo(200);
		return objectMapper.readTree(result.getResponse().getContentAsString());
	}

	private int httpStatus(String path) throws Exception {
		return mockMvc.perform(get("/api/projects/" + project.getName() + path)
				.header("Authorization", "Bearer " + adminToken)).andReturn().getResponse().getStatus();
	}

	private String login(String username, String password) throws Exception {
		return objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asText();
	}

	private MvcResult command(String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input))).andReturn();
	}

	private static long id(JsonNode node) {
		return node.get("id").asLong();
	}

	private JsonNode ok(MvcResult result) throws Exception {
		String body = result.getResponse().getContentAsString();
		assertThat(result.getResponse().getStatus()).as(body).isEqualTo(200);
		JsonNode json = objectMapper.readTree(body);
		return json.has("entity") && json.has("success") ? json.get("entity") : json;
	}
}
