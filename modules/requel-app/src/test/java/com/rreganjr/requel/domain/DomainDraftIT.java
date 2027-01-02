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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.domain.format.DomainFileChecker;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.impl.domain.DomainExporter;

/**
 * #646 over HTTP, as the domain editor uses it: a loaded domain read as a draft, saved, looked at and
 * published as its next version; what keeps two people, or an upload, from overwriting each other; and
 * the answers that projects are still being asked about.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DomainDraftIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;
	@Autowired
	private ObjectMapper objectMapper;
	@Autowired
	private JdbcTemplate jdbcTemplate;
	@Autowired
	private DomainExporter exporter;
	@Autowired
	private DomainRepository domainRepository;
	@Autowired
	private PlatformTransactionManager transactionManager;

	private String adminToken;
	private String projectToken;
	private String key;

	@BeforeAll
	void signIn() throws Exception {
		initializeBaselineData();
		adminToken = login("admin");
		projectToken = login("project");
	}

	@BeforeEach
	void newKey() {
		key = "draft-" + System.nanoTime();
	}

	// ---- from a loaded version to a draft ----

	/** Publishing a draft nobody changed gives the domain as it was, whatever is in it. */
	@Test
	void aDraftStartsAsTheLoadedVersionIs() throws Exception {
		for (String resource : List.of(DomainLoaderIT.FIXTURE, DomainLoaderIT.FIXTURE_V2, DomainLoaderIT.MODEL_FIXTURE,
				DomainLoaderIT.LINKS_FIXTURE, "domains/web-application.xml")) {
			key = "draft-" + System.nanoTime();
			load(DomainLoaderIT.read(resource), "Draft of " + key);
			byte[] file = new TransactionTemplate(transactionManager).execute(status -> exporter
					.export(domainRepository.findDomainByKey(key).orElseThrow()).toXml());
			assertThat(DomainFileChecker.check(file).problems()).as(resource).isEmpty();
			int version = read(adminToken, "/api/domains/" + key).path("version").asInt();
			JsonNode before = shown(read(adminToken, "/api/domains/" + key));
			assertThat(shown(read(adminToken, draft("/preview")))).as(resource).isEqualTo(before);

			JsonNode draft = read(adminToken, draft(""));
			assertThat(draft.path("problems")).as(resource).isEmpty();
			save(draft).andExpect(status().isOk());
			assertThat(read(adminToken, draft("/review")).path("changes").findValuesAsString("action")).as(resource).isEmpty();
			assertThat(entity(publish(Map.of()).andExpect(status().isOk())).path("version").asInt())
					.isEqualTo(version + 1);
			assertThat(shown(read(adminToken, "/api/domains/" + key))).as(resource).isEqualTo(before);
		}
	}

	/** What the browse page doesn't show is in the draft's file too. */
	@Test
	void theDraftKeepsRelationsRolesAndLinks() throws Exception {
		String xml = new String(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), StandardCharsets.UTF_8)
				.replace("<name>Pages load fast</name>", "<name>Pages load fast</name><goalRelations>"
						+ "<goalRelation relationType=\"Supports\" toGoal=\"G3\"/></goalRelations>")
				.replace("<name>The editor publishes the page</name>", "<actorRef>A3</actorRef><name>publishes the page</name>")
				.replace("id=\"P2\" scenarioType=\"Primary\"", "id=\"P2\" scenarioType=\"Optional\" actorRole=\"NAMED\"")
				.replace("<term id=\"T1\" revision=\"1\">", "<term id=\"T0\" revision=\"1\" canonicalTerm=\"T1\">"
						+ "<name>Reader</name></term><term id=\"T1\" revision=\"1\">");
		load(xml.getBytes(StandardCharsets.UTF_8), "Draft of " + key);

		JsonNode content = read(adminToken, draft("")).path("content");
		assertThat(item(content, "Pages load fast").path("relations").get(0).path("type").asString()).isEqualTo("Supports");
		assertThat(item(content, "Reader").path("canonicalTerm").asString()).isEqualTo("glossary-term-site-visitor");
		JsonNode step = item(content, "Publish a page in the site builder").path("steps").get(1);
		assertThat(step.path("role").asString()).isEqualTo("NAMED");
		assertThat(step.path("actor").asString()).isEqualTo("actor-site-editor");
		assertThat(item(content, "Publish a page").path("scenarios").get(0).asString())
				.isEqualTo("scenario-publish-a-page-in-the-site-builder");

		JsonNode draft = read(adminToken, draft(""));
		save(draft).andExpect(status().isOk());
		publish(Map.of()).andExpect(status().isOk());
		assertThat(jdbcTemplate.queryForObject("SELECT s.scenario_type FROM scenarios s JOIN pods p"
				+ " ON p.id = s.projectordomain_id WHERE p.domain_key = ? AND s.name = 'publishes the page'", String.class, key))
				.as("the draft's page doesn't show a step's type").isEqualTo("Optional");
		assertThat(read(adminToken, draft("")).path("content").path("items"))
				.isEqualTo(draft.path("content").path("items"));
	}

	/** #720: the editor shows a use case's scenarios in one list, its main one first. */
	@Test
	void publishingAnEditedUseCaseKeepsItsOtherScenarios() throws Exception {
		load(DomainLoaderIT.read(DomainLoaderIT.LINKS_FIXTURE), "Draft of " + key);
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		((ObjectNode) item(draft.path("content"), "Lend a tool")).put("name", "Lend a tool to a member");
		save(draft).andExpect(status().isOk());
		publish(Map.of()).andExpect(status().isOk());

		assertThat(jdbcTemplate.queryForList("SELECT s.name FROM usecases u JOIN pods p ON p.id = u.projectordomain_id"
				+ " JOIN scenarios s ON s.id = u.scenario_id WHERE p.domain_key = ? AND u.name = 'Lend a tool to a member'",
				String.class, key)).containsExactly("Lend a tool at the desk");
		assertThat(jdbcTemplate.queryForList("SELECT s.name FROM usecases u JOIN pods p ON p.id = u.projectordomain_id"
				+ " JOIN usecase_scenarios us ON us.usecase_id = u.id JOIN scenarios s ON s.id = us.scenario_id"
				+ " WHERE p.domain_key = ? ORDER BY s.name", String.class, key))
				.containsExactly("Lend a reserved tool", "Refuse a member with an overdue tool");
	}

	@Test
	void lookingAtADraftDoesNotMakeOne() throws Exception {
		load();
		JsonNode draft = read(adminToken, draft(""));
		assertThat(draft.path("revision").isNull()).isTrue();
		assertThat(draft.path("baseVersion").asInt()).isEqualTo(1);
		assertThat(draft.path("nextVersion").asInt()).isEqualTo(2);
		assertThat(drafts()).isZero();

		JsonNode saved = entity(save(draft).andExpect(status().isOk()));
		assertThat(saved.path("revision").asString()).isEqualTo(revision());
		assertThat(saved.path("updatedBy").asString()).isEqualTo("admin");
		assertThat(drafts()).isEqualTo(1);
		assertThat(read(projectToken, "/api/domains/" + key).path("version").asInt()).isEqualTo(1);
	}

	// ---- editing and publishing ----

	@Test
	void anEditedDraftBecomesTheNextVersion() throws Exception {
		load();
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		ObjectNode content = (ObjectNode) draft.path("content");
		content.put("description", "Now with a workshop.");
		((ObjectNode) item(content, "Pages load fast")).put("name", "Pages load at once");
		ObjectNode goal = add(content, "items", Map.of("id", "item-1", "type", "GOAL", "name", "Take bookings",
				"tags", List.of("constraint")));
		add(content, "items", Map.of("id", "item-2", "type", "STAKEHOLDER", "name", "Workshop Lead", "goals", List.of("item-1")));
		add(content, "items", Map.of("id", "item-3", "type", "SCENARIO", "name", "Book a seat", "steps",
				List.of(Map.of("id", "step-1", "name", "The visitor picks a date"), Map.of("id", "step-2", "name", "The site confirms"))));
		assertThat(goal.path("id").asString()).isEqualTo("item-1");
		add(content, "questions", Map.of("id", "question-1", "text", "Are there workshops?", "severity", "LOW", "options",
				List.of(Map.of("id", "answer-yes", "text", "Yes", "adds", List.of("item-1", "item-2"), "questions",
						List.of(Map.of("id", "question-2", "text", "How often?", "severity", "LOW", "options",
								List.of(Map.of("id", "answer-weekly", "text", "Weekly"))))),
						Map.of("id", "answer-no", "text", "No"))));
		save(draft).andExpect(status().isOk());

		JsonNode preview = read(adminToken, draft("/preview"));
		JsonNode review = read(adminToken, draft("/review"));
		assertThat(review.path("changes").path("details").get(0).asString()).isEqualTo("description");
		assertThat(review.path("changes").path("items").findValuesAsString("name")).containsExactlyInAnyOrder(
				"Pages load at once", "Take bookings", "Workshop Lead", "Book a seat");
		assertThat(review.path("changes").path("questions").findValuesAsString("text"))
				.contains("Are there workshops?", "How often?");
		assertThat(review.path("affected")).isEmpty();

		JsonNode result = entity(publish(Map.of()).andExpect(status().isOk()));
		assertThat(result.path("outcome").asString()).isEqualTo("REPLACED");
		assertThat(result.path("version").asInt()).isEqualTo(2);
		assertThat(result.path("previousVersion").asInt()).isEqualTo(1);
		assertThat(drafts()).as("the draft is done").isZero();
		JsonNode published = read(projectToken, "/api/domains/" + key);
		assertThat(shown(published)).isEqualTo(shown(preview));
		assertThat(published.path("base").path("scenarios").findValuesAsString("name")).containsExactly("Book a seat");
		assertThat(questionRefs()).contains("question-1", "question-2");
		assertThat(read(adminToken, draft("")).path("content").path("questions").findValuesAsString("id"))
				.contains("question-1", "answer-yes", "question-2");
	}

	@Test
	void anUnfinishedDraftIsSavedButNotPublished() throws Exception {
		load();
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		ObjectNode content = (ObjectNode) draft.path("content");
		((ObjectNode) item(content, "Pages load fast")).put("name", "");
		((ObjectNode) content.path("questions").get(0)).set("options", objectMapper.createArrayNode());
		String goalId = item(content, "").path("id").asString();
		JsonNode saved = entity(save(draft).andExpect(status().isOk()));
		assertThat(saved.path("problems").findValuesAsString("itemId")).contains(goalId);
		assertThat(saved.path("problems").findValuesAsString("questionId"))
				.contains(content.path("questions").get(0).path("id").asString());

		MvcResult refused = publish(Map.of()).andExpect(status().isUnprocessableEntity()).andReturn();
		assertThat(refused.getResponse().getContentAsString()).contains("has no name").contains("has no answers");
		assertThat(read(projectToken, "/api/domains/" + key).path("version").asInt()).isEqualTo(1);
		assertThat(drafts()).isEqualTo(1);
	}

	@Test
	void aNameAnotherDomainHasIsAProblem() throws Exception {
		load();
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		((ObjectNode) draft.path("content")).put("name", "fixture domain");
		assertThat(entity(save(draft)).path("problems").findValuesAsString("message"))
				.containsExactly("Another domain is already named \"fixture domain\".");
	}

	@Test
	void aHiddenDomainStaysHidden() throws Exception {
		load();
		command(adminToken, "HideDomain", Map.of("domainKey", key, "hidden", true)).andExpect(status().isOk());
		save(read(adminToken, draft(""))).andExpect(status().isOk());
		publish(Map.of()).andExpect(status().isOk());
		assertThat(read(projectToken, "/api/domains").findValuesAsString("key")).doesNotContain(key);
	}

	// ---- two people, and an upload ----

	@Test
	void aSaveOnTopOfSomeoneElsesIsRefused() throws Exception {
		load();
		ObjectNode mine = (ObjectNode) read(adminToken, draft(""));
		ObjectNode theirs = mine.deepCopy();
		((ObjectNode) theirs.path("content")).put("description", "Theirs");
		String first = entity(save(theirs).andExpect(status().isOk())).path("revision").asString();
		assertThat(error(save(mine).andExpect(status().isConflict()))).isEqualTo("STALE_VERSION");

		mine.put("revision", first);
		theirs.put("revision", first);
		save(theirs).andExpect(status().isOk());
		assertThat(error(save(mine).andExpect(status().isConflict()))).isEqualTo("STALE_VERSION");
		assertThat(error(publish(first, Map.of()).andExpect(status().isConflict()))).isEqualTo("STALE_VERSION");
		assertThat(error(command(adminToken, "DiscardDomainDraft", Map.of("domainKey", key, "revision", first))
				.andExpect(status().isConflict()))).isEqualTo("STALE_VERSION");
		assertThat(read(adminToken, draft("")).path("content").path("description").asString()).isEqualTo("Theirs");
	}

	/** The next draft of the domain starts its count again, and isn't the one before. */
	@Test
	void aSaveOfADraftThatIsGoneDoesNotGoIntoTheNextOne() throws Exception {
		load();
		JsonNode mine = entity(save(read(adminToken, draft(""))).andExpect(status().isOk()));
		command(adminToken, "DiscardDomainDraft", Map.of("domainKey", key, "revision", revision())).andExpect(status().isOk());
		assertThat(drafts()).isZero();
		assertThat(error(save(mine).andExpect(status().isConflict()))).as("nothing to save to").isEqualTo("STALE_VERSION");

		save(read(adminToken, draft(""))).andExpect(status().isOk());
		assertThat(error(save(mine).andExpect(status().isConflict()))).as("someone else's draft").isEqualTo("STALE_VERSION");
	}

	@Test
	void aDraftIsNotPublishedOverAVersionUploadedSince() throws Exception {
		load();
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		((ObjectNode) item(draft.path("content"), "Pages load fast")).put("name", "Pages load at once");
		save(draft).andExpect(status().isOk());
		load(DomainLoaderIT.read(DomainLoaderIT.FIXTURE_V2), "Draft of " + key);

		assertThat(error(publish(Map.of()).andExpect(status().isConflict()))).isEqualTo("DOMAIN_DRAFT_OUTDATED");
		JsonNode behind = read(adminToken, draft(""));
		assertThat(behind.path("baseVersion").asInt()).isEqualTo(1);
		assertThat(behind.path("loadedVersion").asInt()).isEqualTo(2);

		// a first save made to the old version is refused too
		String other = key;
		newKey();
		load();
		ObjectNode late = (ObjectNode) read(adminToken, draft(""));
		load(DomainLoaderIT.read(DomainLoaderIT.FIXTURE_V2), "Draft of " + key);
		assertThat(error(save(late).andExpect(status().isConflict()))).isEqualTo("DOMAIN_DRAFT_OUTDATED");
		key = other;

		assertThat(error(command(adminToken, "RebaseDomainDraft", Map.of("domainKey", key, "revision", revision(), "version", 1))
				.andExpect(status().isConflict()))).isEqualTo("DOMAIN_DRAFT_OUTDATED");
		JsonNode kept = entity(command(adminToken, "RebaseDomainDraft",
				Map.of("domainKey", key, "revision", revision(), "version", 2)).andExpect(status().isOk()));
		assertThat(kept.path("baseVersion").asInt()).isEqualTo(2);
		// version 2 has another name for the goal and a question of its own; the draft has neither
		assertThat(read(adminToken, draft("/review")).path("changes").path("questions").toString())
				.contains("REMOVED").contains("Does the site take payments?");
		publish(Map.of()).andExpect(status().isOk());
		assertThat(read(projectToken, "/api/domains/" + key).path("version").asInt()).isEqualTo(3);
		assertThat(read(projectToken, "/api/domains/" + key).path("base").path("goals").findValuesAsString("name"))
				.contains("Pages load at once");
	}

	// ---- answers projects are asked about ----

	@Test
	void anAnswerWithItsIdStillResolvesAfterPublishing() throws Exception {
		load();
		String project = projectAsked();
		save(read(adminToken, draft(""))).andExpect(status().isOk());
		assertThat(read(adminToken, draft("/review")).path("affected")).isEmpty();
		publish(Map.of()).andExpect(status().isOk());
		choose(project, "Self-hosted").andExpect(status().isOk());
		assertThat(goals(project)).contains("Keep the server patched");
	}

	@Test
	void aRemovedAnswerNeedsADecision() throws Exception {
		load();
		String project = projectAsked();
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		((ArrayNode) draft.path("content").path("questions").get(0).path("options")).remove(0);
		save(draft).andExpect(status().isOk());

		JsonNode affected = read(adminToken, draft("/review")).path("affected");
		// the second answer has no id, so taking the first away moves it
		assertThat(affected.findValuesAsString("ref")).containsExactly("O-SELF", "q1/o2");
		assertThat(affected.get(0).path("answer").asString()).isEqualTo("Self-hosted");
		assertThat(affected.get(0).path("newAnswer").isNull()).isTrue();
		assertThat(affected.get(0).path("issues").asInt()).isEqualTo(1);
		assertThat(affected.get(0).path("projects").asInt()).isEqualTo(1);
		assertThat(affected.findValues("canKeep")).allMatch(keep -> !keep.asBoolean());

		assertThat(error(publish(Map.of("O-SELF", "RETIRE")).andExpect(status().isConflict())))
				.isEqualTo("DOMAIN_DRAFT_UNDECIDED");
		assertThat(error(publish(Map.of("O-SELF", "KEEP", "q1/o2", "RETIRE")).andExpect(status().isConflict())))
				.as("there is nothing to keep").isEqualTo("DOMAIN_DRAFT_UNDECIDED");
		publish(Map.of("O-SELF", "RETIRE", "q1/o2", "RETIRE")).andExpect(status().isOk());
		for (String answer : List.of("Self-hosted", "A site builder")) {
			choose(project, answer).andExpect(status().is4xxClientError());
		}
		assertThat(goals(project)).containsExactly("Pages load fast");
	}

	@Test
	void anAnswerInOtherWordsIsKeptOrRetiredAsTheAuthorSays() throws Exception {
		for (String decision : List.of("KEEP", "RETIRE")) {
			key = "draft-" + System.nanoTime();
			load();
			String project = projectAsked();
			ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
			ObjectNode option = (ObjectNode) draft.path("content").path("questions").get(0).path("options").get(0);
			option.put("text", "On our own server");
			save(draft).andExpect(status().isOk());

			JsonNode affected = read(adminToken, draft("/review")).path("affected");
			assertThat(affected).hasSize(1);
			assertThat(affected.get(0).path("newAnswer").asString()).isEqualTo("On our own server");
			assertThat(affected.get(0).path("canKeep").asBoolean()).isTrue();
			assertThat(error(publish(Map.of()).andExpect(status().isConflict()))).isEqualTo("DOMAIN_DRAFT_UNDECIDED");
			assertThat(read(projectToken, "/api/domains/" + key).path("version").asInt()).isEqualTo(1);

			publish(Map.of("O-SELF", decision)).andExpect(status().isOk());
			ResultActions chosen = choose(project, "Self-hosted");
			if (decision.equals("KEEP")) {
				chosen.andExpect(status().isOk());
				assertThat(goals(project)).contains("Keep the server patched");
			} else {
				chosen.andExpect(status().is4xxClientError());
				assertThat(goals(project)).containsExactly("Pages load fast");
				assertThat(optionRefs()).doesNotContain("O-SELF");
			}
		}
	}

	/** A question nobody still has to answer is the author's to change. */
	@Test
	void anAnsweredQuestionDoesNotHoldUpAnEdit() throws Exception {
		load();
		String project = projectAsked();
		choose(project, "A site builder").andExpect(status().isOk());
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		((ObjectNode) draft.path("content")).set("questions", objectMapper.createArrayNode());
		save(draft).andExpect(status().isOk());
		assertThat(read(adminToken, draft("/review")).path("affected")).isEmpty();
		publish(Map.of()).andExpect(status().isOk());
	}

	// ---- who, and how ----

	@Test
	void onlyASystemAdministratorHasDrafts() throws Exception {
		load();
		JsonNode draft = read(adminToken, draft(""));
		for (String path : List.of("", "/preview", "/review")) {
			mockMvc.perform(get(draft(path)).header("Authorization", "Bearer " + projectToken))
					.andExpect(status().isForbidden());
		}
		command(projectToken, "SaveDomainDraft", saveInput(draft)).andExpect(status().isForbidden());
		save(draft).andExpect(status().isOk());
		command(projectToken, "PublishDomainDraft", Map.of("domainKey", key, "revision", revision())).andExpect(status().isForbidden());
		command(projectToken, "DiscardDomainDraft", Map.of("domainKey", key, "revision", revision())).andExpect(status().isForbidden());
		assertThat(drafts()).isEqualTo(1);
		mockMvc.perform(post("/api/gateway/commands/SaveDomainDraft").header("Authorization", "Bearer " + adminToken)
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(saveInput(draft))))
				.andExpect(status().is4xxClientError());
	}

	@Test
	void anUnknownDomainOrABadIdIsRefused() throws Exception {
		mockMvc.perform(get("/api/domains/no-such-domain/draft").header("Authorization", "Bearer " + adminToken))
				.andExpect(status().isNotFound());
		load();
		ObjectNode draft = (ObjectNode) read(adminToken, draft(""));
		add((ObjectNode) draft.path("content"), "items", Map.of("id", "not an id", "type", "GOAL", "name", "X"));
		save(draft).andExpect(status().isBadRequest());
		assertThat(drafts()).isZero();
	}

	/** The audit log says what was saved, not all of it: a whole domain is longer than its column. */
	@Test
	void savingIsAuditedWithoutTheContent() throws Exception {
		load(DomainLoaderIT.read("domains/web-application.xml"), "Draft of " + key);
		save(read(adminToken, draft(""))).andExpect(status().isOk());
		assertThat(jdbcTemplate.queryForList("SELECT request_payload FROM command_audit_log"
				+ " WHERE command_type = 'SaveDomainDraft' AND request_payload LIKE ?", String.class, "%" + key + "%"))
				.singleElement().asString().hasSizeLessThan(200);
	}

	// ---- helpers ----

	private void load() throws Exception {
		load(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), "Draft of " + key);
	}

	private void load(byte[] file, String name) throws Exception {
		command(adminToken, "LoadDomain", Map.of("content",
				new String(DomainLoaderIT.rekey(file, key, name), StandardCharsets.UTF_8))).andExpect(status().isOk());
	}

	/** A project with the domain, so it has the domain's first question to answer. */
	private String projectAsked() throws Exception {
		String project = "Asked " + key;
		command(adminToken, "EditProject", Map.of("name", project, "organizationName", "DomainDraftOrg"))
				.andExpect(status().isOk());
		command(adminToken, "AddDomain", Map.of("projectName", project, "domainKey", key)).andExpect(status().isOk());
		return project;
	}

	private ResultActions choose(String project, String answer) throws Exception {
		Map<String, Object> ids = jdbcTemplate.queryForMap("SELECT a.id AS issue_id, p.id AS position_id FROM annotations a"
				+ " JOIN position_issue pi ON pi.issue_id = a.id JOIN positions p ON p.id = pi.position_id"
				+ " JOIN pods d ON d.id = a.grouping_object_id WHERE d.name = ? AND p.text = ?", project, answer);
		return command(adminToken, "ResolveIssue", Map.of("projectName", project, "issueId", ids.get("issue_id"),
				"positionId", ids.get("position_id")));
	}

	private List<String> goals(String project) {
		return jdbcTemplate.queryForList("SELECT g.name FROM goals g JOIN pods p ON p.id = g.projectordomain_id"
				+ " WHERE p.name = ? ORDER BY g.name", String.class, project);
	}

	private int drafts() {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM domain_drafts WHERE domain_key = ?", Integer.class, key);
	}

	private List<String> questionRefs() {
		return jdbcTemplate.queryForList("SELECT q.question_ref FROM domain_questions q JOIN pods p ON p.id = q.domain_id"
				+ " WHERE p.domain_key = ?", String.class, key);
	}

	private List<String> optionRefs() {
		return jdbcTemplate.queryForList("SELECT o.option_ref FROM domain_options o JOIN domain_questions q"
				+ " ON q.id = o.question_id JOIN pods p ON p.id = q.domain_id WHERE p.domain_key = ?", String.class, key);
	}

	private String draft(String path) {
		return "/api/domains/" + key + "/draft" + path;
	}

	private Map<String, Object> saveInput(JsonNode draft) {
		Map<String, Object> input = new HashMap<>();
		input.put("domainKey", key);
		input.put("revision", draft.path("revision").isNull() ? null : draft.path("revision").asString());
		input.put("baseVersion", draft.path("baseVersion").asInt());
		input.put("content", draft.path("content"));
		return input;
	}

	private ResultActions save(JsonNode draft) throws Exception {
		return command(adminToken, "SaveDomainDraft", saveInput(draft));
	}

	/** Publishes the draft as it is saved now. */
	private ResultActions publish(Map<String, String> decisions) throws Exception {
		return publish(revision(), decisions);
	}

	private String revision() throws Exception {
		return read(adminToken, draft("")).path("revision").asString();
	}

	private ResultActions publish(String revision, Map<String, String> decisions) throws Exception {
		return command(adminToken, "PublishDomainDraft", Map.of("domainKey", key, "revision", revision, "decisions", decisions));
	}

	private ObjectNode add(ObjectNode content, String list, Map<String, Object> thing) {
		ObjectNode node = objectMapper.valueToTree(thing);
		((ArrayNode) content.path(list)).add(node);
		return node;
	}

	private static JsonNode item(JsonNode content, String name) {
		for (JsonNode item : content.path("items")) {
			if (name.equals(item.path("name").asString())) {
				return item;
			}
		}
		throw new AssertionError("no item \"" + name + "\" in " + content.path("items"));
	}

	/** A domain read without its version and its ids, which a new version draws again. */
	private static ObjectNode shown(JsonNode domain) {
		ObjectNode copy = (ObjectNode) domain.deepCopy();
		copy.remove("version");
		List<JsonNode> all = new ArrayList<>(List.of(copy));
		for (int i = 0; i < all.size(); i++) {
			if (all.get(i) instanceof ObjectNode node) {
				node.remove("id");
				if (node.path("text").asString("-").isEmpty()) {
					node.putNull("text"); // a solution element without one loads as ""
				}
			}
			all.get(i).forEach(all::add);
		}
		return copy;
	}

	private String error(ResultActions actions) throws Exception {
		return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString()).path("error").asString();
	}

	private ResultActions command(String token, String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type).header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(input)));
	}

	private JsonNode entity(ResultActions actions) throws Exception {
		return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString()).path("entity");
	}

	private JsonNode read(String token, String path) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get(path).header("Authorization", "Bearer " + token))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
	}

	private String login(String username) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password", username))))
				.andExpect(status().isOk()).andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asString();
	}
}
