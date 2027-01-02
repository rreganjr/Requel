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
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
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
 * saved before keys existed. #648: stakeholders and reports have keys too, and every item read
 * takes an id or a key.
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
		assertThat(scenario.at("/steps/0/entityKey").asString()).matches("SP-[0-9A-Z]{6}");
		assertThat(scenario.at("/steps/1/entityKey").asString()).matches("SP-[0-9A-Z]{6}");
		assertKey(ok(command("EditGlossaryTerm", Map.of("projectName", project.getName(),
				"name", "till" + ts, "text", "the cash drawer"))), "GT");
	}

	/** AC: renaming or editing keeps the key; deleting doesn't hand it to a new entity. */
	@Test
	void editingKeepsTheKeyAndDeletingDoesNotReuseIt() throws Exception {
		JsonNode goal = goal("Fewer returns " + ts);
		String key = goal.get("entityKey").asString();
		JsonNode renamed = ok(command("EditGoal", Map.of("projectName", project.getName(),
				"goalId", id(goal), "name", "Fewer refunds " + ts, "text", "Halve them",
				"version", goal.get("version").asInt())));
		assertThat(renamed.get("entityKey").asString()).isEqualTo(key);

		ok(command("DeleteGoal", Map.of("projectName", project.getName(), "goalId", id(goal),
				"version", renamed.get("version").asInt())));
		JsonNode again = goal("Fewer refunds " + ts);
		assertThat(again.get("entityKey").asString()).isNotEqualTo(key);
	}

	@Test
	void aCopyGetsANewKey() throws Exception {
		JsonNode goal = goal("Hire " + ts);
		JsonNode copy = ok(command("CopyGoal", Map.of("projectName", project.getName(),
				"goalId", id(goal), "newGoalName", "Hire " + ts + " copy")));
		assertKey(copy, "GO");
		assertThat(copy.get("entityKey").asString()).isNotEqualTo(goal.get("entityKey").asString());
	}

	/** A step shared by two scenarios has one key, the same in both. */
	@Test
	void aSharedStepHasOneKey() throws Exception {
		JsonNode first = scenario("Refund " + ts, List.of("Clerk finds the sale " + ts));
		long stepId = first.at("/steps/0/id").asLong();
		String stepKey = first.at("/steps/0/entityKey").asString();
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("name", "Exchange " + ts);
		input.put("text", "");
		input.put("scenarioTypeName", "Primary");
		input.put("steps", List.of(Map.of("stepId", stepId, "name", "Clerk finds the sale " + ts,
				"text", "", "isScenario", false)));
		JsonNode second = ok(command("EditScenario", input));
		assertThat(second.at("/steps/0/id").asLong()).isEqualTo(stepId);
		assertThat(second.at("/steps/0/entityKey").asString()).isEqualTo(stepKey);
	}

	/** Converting a step builds a new scenario with an SC key; the step's SP key goes with it. */
	@Test
	void aConvertedStepBecomesAScenarioWithAnScKey() throws Exception {
		JsonNode scenario = scenario("Close " + ts, List.of("Clerk counts the till " + ts));
		long stepId = scenario.at("/steps/0/id").asLong();
		String stepKey = scenario.at("/steps/0/entityKey").asString();
		JsonNode converted = ok(command("ConvertStepToScenario", Map.of("projectName",
				project.getName(), "stepId", stepId)));
		assertKey(converted, "SC");
		assertThat(httpStatus("/entities/by-key/" + stepKey)).isEqualTo(404);
	}

	/** Two entities drawing the same key: the database refuses, the command is retried. */
	@Test
	void aClashingKeyIsRetriedWithANewOne() throws Exception {
		String taken = goal("First " + ts).get("entityKey").asString();
		EntityKeys.forceNextForTesting(taken);
		JsonNode second = goal("Second " + ts);
		assertKey(second, "GO");
		assertThat(second.get("entityKey").asString()).isNotEqualTo(taken);
	}

	/** AC: a gateway read finds an entity by key, in any case, with Crockford's look-alikes. */
	@Test
	void theGatewayRestAndSearchFindAnEntityByKey() throws Exception {
		JsonNode goal = goal("Faster checkout " + ts);
		String key = goal.get("entityKey").asString();
		String typed = key.toLowerCase().replace('0', 'o').replace('1', 'l');

		JsonNode byRest = read("/entities/by-key/" + typed);
		assertThat(byRest.get("entityType").asString()).isEqualTo("Goal");
		assertThat(byRest.get("id").asLong()).isEqualTo(id(goal));
		assertThat(byRest.get("entityKey").asString()).isEqualTo(key);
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
		assertThat(search.at("/results/0/entityKey").asString()).isEqualTo(key);
		assertThat(search.at("/results/0/matchedField").asString()).isEqualTo("key");
		JsonNode read = read("/goals/" + id(goal));
		assertThat(read.get("entityKey").asString()).isEqualTo(key);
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
			assertThat(keys).doesNotContain(fresh.get("entityKey").asString());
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
		String goalKey = goal("One " + ts).get("entityKey").asString();
		String otherKey = goal("Two " + ts).get("entityKey").asString();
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
		stakeholder("Auditors " + ts);
		report("Summary " + ts);
		jdbc.update("update stakeholders set entity_key = null where projectordomain_id = ?", project.getId());
		jdbc.update("update reports set entity_key = null where projectordomain_id = ?", project.getId());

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
		assertThat(jdbc.queryForList("select entity_key from stakeholders where projectordomain_id = ?",
				String.class, project.getId())).hasSizeGreaterThanOrEqualTo(2)
				.allMatch(k -> k.matches("SH-[0-9A-Z]{6}")).doesNotHaveDuplicates();
		assertThat(jdbc.queryForList("select entity_key from reports where projectordomain_id = ?",
				String.class, project.getId())).isNotEmpty()
				.allMatch(k -> k.matches("RP-[0-9A-Z]{6}")).doesNotHaveDuplicates();
	}

	/** #648: a stakeholder and a report get keys too, and an edit keeps them. */
	@Test
	void aStakeholderAndAReportHaveKeys() throws Exception {
		JsonNode auditors = stakeholder("Auditors " + ts);
		assertKey(auditors, "SH");
		JsonNode renamed = ok(command("EditNonUserStakeholder", Map.of("projectName", project.getName(),
				"stakeholderId", id(auditors), "name", "Examiners " + ts, "text", "",
				"version", auditors.get("version").asInt())));
		assertThat(renamed.get("entityKey").asString()).isEqualTo(auditors.get("entityKey").asString());
		assertKey(report("Summary " + ts), "RP");
		// the project's creator is a user stakeholder; the bundled generators are reports
		for (JsonNode listed : read("/stakeholders")) {
			assertKey(listed, "SH");
		}
		for (JsonNode listed : read("/reports")) {
			assertKey(listed, "RP");
		}
	}

	/** #648 AC: every item read takes the id or the key, in any case, and returns the same item. */
	@Test
	void everyItemReadTakesAnIdOrAKey() throws Exception {
		Map<String, JsonNode> items = oneOfEach();
		assertThat(items).hasSize(11);
		for (Map.Entry<String, JsonNode> item : items.entrySet()) {
			String key = item.getValue().get("entityKey").asString();
			JsonNode byId = read(item.getKey() + "/" + id(item.getValue()));
			assertThat(byId.get("entityKey").asString()).as(item.getKey()).isEqualTo(key);
			assertThat(read(item.getKey() + "/" + key)).as(item.getKey()).isEqualTo(byId);
			assertThat(read(item.getKey() + "/" + key.toLowerCase())).as(item.getKey()).isEqualTo(byId);

			JsonNode ref = read("/entities/by-key/" + key);
			assertThat(ref.get("id").asLong()).as(item.getKey()).isEqualTo(id(item.getValue()));
			assertThat(read("/search?q=" + key).at("/results/0/entityKey").asString()).isEqualTo(key);
		}
		String report = items.get("/reports").get("entityKey").asString();
		assertThat(httpStatus("/reports/" + report + "/run")).isEqualTo(200);
		assertThat(read("/search?q=" + report + "&type=ReportGenerator").get("total").asInt()).isEqualTo(1);
		assertThat(read("/search?q=" + ts + "&type=ReportGenerator").get("total").asInt())
				.as("a report is found only by its key").isZero();
		String useCase = items.get("/use-cases").get("entityKey").asString();
		assertThat(httpStatus("/use-cases/" + useCase + "/diagrams/activity"))
				.isEqualTo(httpStatus("/use-cases/" + id(items.get("/use-cases")) + "/diagrams/activity"));
	}

	/** #648 AC: a key of another type is a 404 that says what the key is; an unknown one is a 404. */
	@Test
	void aKeyOfAnotherTypeIsA404NamingTheType() throws Exception {
		Map<String, JsonNode> items = oneOfEach();
		String goal = items.get("/goals").get("entityKey").asString();
		String actor = items.get("/actors").get("entityKey").asString();
		for (String path : items.keySet()) {
			boolean goals = "/goals".equals(path);
			String key = goals ? actor : goal;
			assertThat(notFoundMessage(path + "/" + key)).as(path)
					.startsWith(key + " is " + (goals ? "an actor" : "a goal") + ", not a");
			assertThat(notFoundMessage(path + "/" + key.substring(0, 3) + "ZZZZZZ")).as(path).contains("ZZZZZZ");
			assertThat(notFoundMessage(path + "/not-a-key")).as(path).contains("not-a-key");
			assertThat(httpStatus(path + "/999999999")).as(path).isEqualTo(404);
		}
		assertThat(notFoundMessage("/reports/" + goal + "/run")).isEqualTo(goal + " is a goal, not a report.");
		assertThat(notFoundMessage("/scenarios/" + items.get("/steps").get("entityKey").asString()))
				.endsWith(" is a step, not a scenario.");
	}

	/** #648 AC: a key opens nothing its reader can't already open by id. */
	@Test
	void aKeyNeedsTheSameAccessAsAnId() throws Exception {
		Map<String, JsonNode> items = oneOfEach();
		String outsider = "keys-outsider-" + ts;
		com.rreganjr.requel.user.command.EditUserCommand command = getUserCommandFactory().newEditUserCommand();
		command.setEditedBy(admin);
		command.setUsername(outsider);
		command.setPassword(outsider);
		command.setRepassword(outsider);
		command.setName(outsider);
		command.setEmailAddress(outsider + "@example.com");
		command.setPhoneNumber("");
		command.setOrganizationName("KeyOrg");
		command.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(command);
		adminToken = login(outsider, outsider);
		String goal = items.get("/goals").get("entityKey").asString();
		for (Map.Entry<String, JsonNode> item : items.entrySet()) {
			String key = item.getValue().get("entityKey").asString();
			assertThat(httpStatus(item.getKey() + "/" + key)).as(item.getKey()).isEqualTo(403);
			assertThat(httpStatus(item.getKey() + "/" + id(item.getValue()))).as(item.getKey()).isEqualTo(403);
		}
		assertThat(httpStatus("/stories/" + goal)).as("a wrong-type key says nothing").isEqualTo(403);
	}

	/** #648: the reads that name another item by id carry its key, for the link to it. */
	@Test
	void referencesCarryTheKeyOfTheItemTheyName() throws Exception {
		Map<String, JsonNode> items = oneOfEach();
		JsonNode goal = items.get("/goals");
		JsonNode other = goal("Win customers " + ts);
		ok(command("EditGoalRelation", Map.of("projectName", project.getName(), "fromGoalName",
				goal.get("name").asString(), "toGoalName", other.get("name").asString(), "relationType",
				"Supports")));
		assertThat(read("/goals/" + id(goal)).at("/relationsFromThisGoal/0/goalKey"))
				.isEqualTo(other.get("entityKey"));
		assertThat(read("/goals/" + id(other)).at("/relationsToThisGoal/0/goalKey"))
				.isEqualTo(goal.get("entityKey"));

		ok(command("EditIssue", Map.of("projectName", project.getName(), "entityType", "Goal", "entityId",
				id(goal), "text", "How many? " + ts, "mustBeResolved", true)));
		assertThat(read("/open-issues").findValuesAsString("entityKey"))
				.contains(goal.get("entityKey").asString());
		assertThat(read("/search?q=How many&type=Issue").at("/results/0/onEntityKey"))
				.isEqualTo(goal.get("entityKey"));
	}

	/** #648 AC: stakeholder and report keys survive export and import; an older file gets keys. */
	@Test
	void stakeholderAndReportKeysSurviveExportAndImport() throws Exception {
		String stakeholder = stakeholder("Auditors " + ts).get("entityKey").asString();
		String report = report("Summary " + ts).get("entityKey").asString();
		String xml = export();
		assertThat(keysIn(xml)).contains(stakeholder, report);

		Project before = project;
		try {
			project = importXml(xml, "links-" + ts);
			assertThat(read("/stakeholders/" + stakeholder).get("name").asString()).isEqualTo("Auditors " + ts);
			assertThat(read("/reports/" + report).get("name").asString()).isEqualTo("Summary " + ts);

			project = importXml(KEY_ATTRIBUTE.matcher(xml).replaceAll(""), "older-links-" + ts);
			for (JsonNode listed : read("/stakeholders")) {
				assertKey(listed, "SH");
			}
			for (JsonNode listed : read("/reports")) {
				assertKey(listed, "RP");
			}
			assertThat(httpStatus("/stakeholders/" + stakeholder)).isEqualTo(404);
		} finally {
			project = before;
		}

		String wrong = xml.replace("key=\"" + stakeholder + "\"", "key=\"GO-" + stakeholder.substring(3) + "\"");
		assertThatThrownBy(() -> importXml(wrong, "wrong-" + ts)).hasStackTraceContaining("Auditors " + ts)
				.hasStackTraceContaining("SH- key");
	}

	/** One item of every type with a key, by the path of its read. */
	private Map<String, JsonNode> oneOfEach() throws Exception {
		Map<String, JsonNode> items = new java.util.LinkedHashMap<>();
		String name = project.getName();
		items.put("/goals", goal("Fewer returns " + ts));
		JsonNode actor = ok(command("EditActor", Map.of("projectName", name, "name", "Clerk" + ts,
				"description", "")));
		items.put("/actors", actor);
		items.put("/stories", ok(command("EditStory", Map.of("projectName", name, "name", "Story " + ts,
				"text", "", "storyTypeName", "Success"))));
		items.put("/use-cases", ok(command("EditUseCase", Map.of("projectName", name, "name",
				"Use case " + ts, "text", "", "primaryActorName", "Clerk" + ts))));
		JsonNode scenario = scenario("Checkout " + ts, List.of("Clerk scans " + ts));
		items.put("/scenarios", scenario);
		items.put("/steps", scenario.at("/steps/0"));
		items.put("/terms", ok(command("EditGlossaryTerm", Map.of("projectName", name, "name", "till" + ts,
				"text", "the cash drawer"))));
		JsonNode element = ok(command("EditSolutionElement", Map.of("projectName", name, "name", "Shop " + ts,
				"kind", "SYSTEM")));
		items.put("/solution-elements", element);
		items.put("/relationships", ok(command("EditModelRelationship", Map.of("projectName", name,
				"fromType", "Actor", "fromId", id(actor), "toType", "SolutionElement", "toId", id(element),
				"description", "Uses it"))));
		items.put("/stakeholders", stakeholder("Auditors " + ts));
		items.put("/reports", report("Summary " + ts));
		return items;
	}

	private JsonNode stakeholder(String name) throws Exception {
		return ok(command("EditNonUserStakeholder", Map.of("projectName", project.getName(), "name", name,
				"text", "")));
	}

	private JsonNode report(String name) throws Exception {
		return ok(command("EditReportGenerator", Map.of("projectName", project.getName(), "name", name,
				"text", "<xsl:stylesheet version=\"1.0\" xmlns:xsl=\"http://www.w3.org/1999/XSL/Transform\">"
						+ "<xsl:template match=\"/\"><p>ok</p></xsl:template></xsl:stylesheet>")));
	}

	/** The message of a 404. */
	private String notFoundMessage(String path) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/" + project.getName() + path)
				.header("Authorization", "Bearer " + adminToken)).andReturn();
		String body = result.getResponse().getContentAsString();
		assertThat(result.getResponse().getStatus()).as(path + ": " + body).isEqualTo(404);
		return objectMapper.readTree(body).get("error").asString();
	}

	private static void assertKey(JsonNode entity, String prefix) {
		assertThat(entity.get("entityKey").asString()).matches(prefix + "-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{6}");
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
				.get("token").asString();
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
