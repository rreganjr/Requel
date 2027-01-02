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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithAnswerDomainQuestionPositionCommandImpl;
import com.rreganjr.requel.project.impl.domain.DomainQuestionRaiser;

/**
 * #647 over HTTP, as Open Issues uses it: a domain's open-text questions on a project, answered in
 * writing, with and without the stakeholder the answer names; what is refused, and that a refusal
 * changes nothing; and that a question is asked once, whatever happens to the domain or the project.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DomainOpenTextIT extends AbstractIntegrationTestCase {

	protected static final String REFUNDS = "Who approves refunds?";
	private static final String WHY = "What makes this shop different?";
	private static final String ACCOUNTS = "Do customers need accounts?";
	private static final String OWNER = "Who looks after the accounts?";

	@Autowired
	private MockMvc mockMvc;
	@Autowired
	private ObjectMapper objectMapper;
	@Autowired
	private JdbcTemplate jdbcTemplate;

	protected String adminToken;
	private String projectToken;
	private String key;
	protected String project;

	@BeforeAll
	void signIn() throws Exception {
		initializeBaselineData();
		adminToken = login("admin");
		projectToken = login("project");
	}

	@BeforeEach
	void projectWithTheDomain() throws Exception {
		key = "open-text-" + System.nanoTime();
		project = "Shop " + key;
		load(1, xml -> xml);
		command(adminToken, "EditProject", Map.of("name", project, "organizationName", "OpenTextOrg"))
				.andExpect(status().isOk());
		addDomain(project);
	}

	// ---- the question ----

	@Test
	void theDomainShowsWhatIsAnsweredInWriting() throws Exception {
		JsonNode questions = read(adminToken, "/api/domains/" + key).path("questions");
		assertThat(questions).hasSize(3);
		assertThat(questions.get(0).path("openText").asBoolean()).isTrue();
		assertThat(questions.get(0).path("fills").asString()).isEqualTo("STAKEHOLDER_NAME");
		assertThat(questions.get(0).path("options")).isEmpty();
		assertThat(questions.get(1).path("openText").asBoolean()).isTrue();
		assertThat(questions.get(1).path("fills").isNull()).isTrue();
		assertThat(questions.get(2).path("openText").asBoolean()).isFalse();
	}

	@Test
	void aProjectIsAskedInWriting() throws Exception {
		JsonNode issue = issue(project, REFUNDS);
		assertThat(issue.path("resolved").asBoolean()).isFalse();
		assertThat(issue.path("severity").asString()).isEqualTo("MEDIUM");
		assertThat(issue.path("positions").findValuesAsString("text")).containsExactly(DomainQuestionRaiser.ANSWER_TEXT,
				DomainQuestionRaiser.IGNORE_TEXT);
		JsonNode answer = answerPosition(issue);
		assertThat(answer.path("positionType").asString()).isEqualTo("AnswerDomainQuestionPosition");
		assertThat(answer.path("domainAnswer").path("fills").asString()).isEqualTo("STAKEHOLDER_NAME");
		assertThat(answer.path("domainAnswer").path("item").isNull()).isTrue();
		assertThat(answerPosition(issue(project, WHY)).path("domainAnswer").path("fills").isNull()).isTrue();
		assertThat(issue(project, ACCOUNTS).path("positions").get(0).path("domainAnswer").isNull()).isTrue();
	}

	// ---- answering ----

	@Test
	void anAnswerIsKeptWithItsQuestion() throws Exception {
		String words = "Every product is made to order.\nNothing is kept in stock, so a delivery takes two weeks. ".repeat(20).trim();
		answer(adminToken, WHY, words, null).andExpect(status().isOk());

		JsonNode issue = issue(project, WHY);
		assertThat(issue.path("resolved").asBoolean()).isTrue();
		assertThat(issue.path("resolvedByPosition").asString()).isEqualTo(words);
		assertThat(stakeholders()).isEmpty();
	}

	@Test
	void anAnswerThatFillsANameCanBeKeptOnly() throws Exception {
		answer(adminToken, REFUNDS, "Nobody yet. Customer Operations is looking into it.", null).andExpect(status().isOk());
		assertThat(issue(project, REFUNDS).path("resolved").asBoolean()).isTrue();
		assertThat(stakeholders()).isEmpty();
	}

	@Test
	void anAnswerAddsTheStakeholderItNames() throws Exception {
		answer(adminToken, REFUNDS, "  Customer Operations ", "ADD").andExpect(status().isOk());

		assertThat(stakeholders()).containsExactly("Customer Operations");
		JsonNode issue = issue(project, REFUNDS);
		assertThat(issue.path("resolvedByPosition").asString()).isEqualTo("Customer Operations");
		JsonNode item = answerPosition(issue).path("domainAnswer").path("item");
		assertThat(item.path("entityType").asString()).isEqualTo("NonUserStakeholder");
		assertThat(item.path("name").asString()).isEqualTo("Customer Operations");
		assertThat(item.path("entityKey").asString()).startsWith("SH-");
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users WHERE username = 'Customer Operations'",
				Integer.class)).as("no account").isZero();
	}

	@Test
	void theItemIsGoneFromTheAnswerOnceItIsDeleted() throws Exception {
		answer(adminToken, REFUNDS, "Customer Operations", "ADD").andExpect(status().isOk());
		command(adminToken, "DeleteStakeholder", Map.of("projectName", project, "stakeholderId", jdbcTemplate.queryForObject(
				"SELECT s.id FROM stakeholders s JOIN pods p ON p.id = s.projectordomain_id WHERE p.name = ?"
						+ " AND s.name = 'Customer Operations'", Long.class, project))).andExpect(status().isOk());
		JsonNode issue = issue(project, REFUNDS);
		assertThat(issue.path("resolvedByPosition").asString()).isEqualTo("Customer Operations");
		assertThat(answerPosition(issue).path("domainAnswer").path("item").isNull()).isTrue();
	}

	/** One that is there is linked when the user says it is the one, and never added twice. */
	@Test
	void aStakeholderTheProjectHasIsLinkedAndNotAddedAgain() throws Exception {
		command(adminToken, "EditNonUserStakeholder", Map.of("projectName", project, "name", "Customer Operations",
				"text", "They answer the phones.")).andExpect(status().isOk());

		assertRefused(answer(adminToken, REFUNDS, "Customer Operations", "ADD"), "answerItem", "already has a stakeholder");
		assertThat(issue(project, REFUNDS).path("resolved").asBoolean()).isFalse();
		assertThat(answerPosition(issue(project, REFUNDS)).path("text").asString()).isEqualTo(DomainQuestionRaiser.ANSWER_TEXT);

		assertRefused(answer(adminToken, REFUNDS, "Finance", "LINK"), "answerItem", "no longer has a stakeholder");
		answer(adminToken, REFUNDS, "Customer Operations", "LINK").andExpect(status().isOk());
		assertThat(stakeholders()).containsExactly("Customer Operations");
		assertThat(answerPosition(issue(project, REFUNDS)).path("domainAnswer").path("item").path("name").asString())
				.isEqualTo("Customer Operations");
		assertThat(jdbcTemplate.queryForObject("SELECT s.text FROM stakeholders s JOIN pods p ON p.id = s.projectordomain_id"
				+ " WHERE p.name = ? AND s.name = 'Customer Operations'", String.class, project)).isEqualTo("They answer the phones.");
	}

	/** An answer raises a question in writing as it raises any other. */
	@Test
	void anAnswerRaisesOneInWriting() throws Exception {
		JsonNode accounts = issue(project, ACCOUNTS);
		command(adminToken, "ResolveIssue", Map.of("projectName", project, "issueId", accounts.path("id").asLong(),
				"positionId", position(accounts, "text", "Yes").path("id").asLong())).andExpect(status().isOk());
		answer(adminToken, OWNER, "Shop Support", "ADD").andExpect(status().isOk());
		assertThat(stakeholders()).containsExactly("Shop Support");
	}

	// ---- what is refused ----

	@Test
	void anAnswerIsNeededAndHasALimit() throws Exception {
		assertRefused(answer(adminToken, WHY, null, null), "answer", "Write an answer");
		assertRefused(answer(adminToken, WHY, " \n ", null), "answer", "Write an answer");
		assertRefused(answer(adminToken, WHY,
				"x".repeat(ResolveIssueWithAnswerDomainQuestionPositionCommandImpl.ANSWER_MAX + 1), null), "answer", "4000");
		assertRefused(answer(adminToken, REFUNDS, "x".repeat(256), "ADD"), "answer", "255");
		assertRefused(answer(adminToken, WHY, "Made to order", "ADD"), "answerItem", "fills nothing");
		assertRefused(answer(adminToken, REFUNDS, "Customer Operations", "MAYBE"), "answerItem", "MAYBE");
		assertThat(issue(project, WHY).path("resolved").asBoolean()).isFalse();
		assertThat(issue(project, REFUNDS).path("resolved").asBoolean()).isFalse();
		assertThat(stakeholders()).isEmpty();
	}

	@Test
	void aPositionThatTakesNoAnswerRefusesOne() throws Exception {
		JsonNode accounts = issue(project, ACCOUNTS);
		assertRefused(command(adminToken, "ResolveIssue", Map.of("projectName", project, "issueId",
				accounts.path("id").asLong(), "positionId", accounts.path("positions").get(1).path("id").asLong(),
				"answer", "No, never")), "answer", "takes no answer");
		assertThat(issue(project, ACCOUNTS).path("resolved").asBoolean()).isFalse();
	}

	/** A retry of a request that went through is that request; anything else came too late. */
	@Test
	void theSameAnswerAgainAddsNothingAndAnotherIsRefused() throws Exception {
		answer(adminToken, REFUNDS, "Customer Operations", "ADD").andExpect(status().isOk());
		String resolvedAt = resolvedAt();
		answer(adminToken, REFUNDS, "Customer Operations", "ADD").andExpect(status().isOk());
		assertThat(resolvedAt()).isEqualTo(resolvedAt);
		assertRefused(answer(adminToken, REFUNDS, "Finance", "ADD"), "issueId", "answered since: \"Customer Operations\"");
		assertRefused(answer(adminToken, REFUNDS, "Customer Operations", null), "issueId", "answered since");
		assertThat(stakeholders()).containsExactly("Customer Operations");
	}

	@Test
	void aQuestionSetAsideIsNotAnswered() throws Exception {
		JsonNode issue = issue(project, WHY);
		command(adminToken, "ResolveIssue", Map.of("projectName", project, "issueId", issue.path("id").asLong(),
				"positionId", issue.path("positions").get(1).path("id").asLong())).andExpect(status().isOk());
		assertRefused(answer(adminToken, WHY, "Made to order", null), "issueId", DomainQuestionRaiser.IGNORE_TEXT);
	}

	@Test
	void addingTheStakeholderNeedsItsOwnPermission() throws Exception {
		grant("com.rreganjr.requel.annotation.Annotation[Edit]");
		answer(projectToken, REFUNDS, "Customer Operations", "ADD").andExpect(status().isForbidden());
		assertThat(issue(project, REFUNDS).path("resolved").asBoolean()).isFalse();
		assertThat(stakeholders()).isEmpty();
		answer(projectToken, REFUNDS, "Customer Operations", null).andExpect(status().isOk());

		grant("com.rreganjr.requel.project.Stakeholder[Edit]");
		answer(projectToken, WHY, "Made to order", null).andExpect(status().isForbidden());
		assertThat(issue(project, WHY).path("resolved").asBoolean()).isFalse();
	}

	@Test
	void aBulkFixLeavesIt() throws Exception {
		JsonNode result = entity(command(adminToken, "BulkResolveIssues", Map.of("projectName", project, "issueIds",
				List.of(issue(project, WHY).path("id").asLong()), "action", "APPLY_FIX")).andExpect(status().isOk()));
		assertThat(result.path("skipped").asInt()).isEqualTo(1);
		assertThat(issue(project, WHY).path("resolved").asBoolean()).isFalse();
	}

	// ---- asked once ----

	/** The question keeps the words and the use it was asked with. */
	@Test
	void aLaterVersionAsksNothingAgain() throws Exception {
		answer(adminToken, WHY, "Made to order", null).andExpect(status().isOk());
		load(2, xml -> xml.replace(REFUNDS, "Who signs off refunds?").replaceFirst("<openText fills=\"STAKEHOLDER_NAME\"/>", "<openText/>")
				.replace(WHY, "What is this shop's edge?"));
		addDomain(project);

		assertThat(issueTexts(project)).containsExactlyInAnyOrder(REFUNDS, WHY, ACCOUNTS);
		answer(adminToken, REFUNDS, "Customer Operations", "ADD").andExpect(status().isOk());
		assertThat(stakeholders()).containsExactly("Customer Operations");
	}

	@Test
	void anImportedProjectKeepsItsAnswersAndIsNotAskedAgain() throws Exception {
		answer(adminToken, REFUNDS, "Customer Operations", "ADD").andExpect(status().isOk());
		byte[] xml = mockMvc.perform(get("/api/projects/{name}/export", project).header("Authorization", "Bearer " + adminToken))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
		String copy = "Copy of " + project;
		mockMvc.perform(multipart("/api/commands/ImportProject")
				.file(new MockMultipartFile("input", "", "application/json", objectMapper.writeValueAsBytes(Map.of("name", copy))))
				.file(new MockMultipartFile("file", "project.xml", "application/xml", xml))
				.header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());

		JsonNode answered = issue(copy, REFUNDS);
		assertThat(answered.path("resolvedByPosition").asString()).isEqualTo("Customer Operations");
		JsonNode item = answerPosition(answered).path("domainAnswer").path("item");
		assertThat(item.path("name").asString()).isEqualTo("Customer Operations");
		assertThat(item.path("id").asLong()).as("the copy's own")
				.isNotEqualTo(answerPosition(issue(project, REFUNDS)).path("domainAnswer").path("item").path("id").asLong());

		load(2, xml2 -> xml2);
		addDomain(copy);
		assertThat(issueTexts(copy)).containsExactlyInAnyOrder(REFUNDS, WHY, ACCOUNTS);
		answerIn(copy, adminToken, WHY, "Made to order", null).andExpect(status().isOk());
	}

	// ---- editing it (#646) ----

	@Test
	void aDraftEditsHowAnAnswerIsUsed() throws Exception {
		String drafts = "/api/domains/" + key + "/draft";
		ObjectNode draft = (ObjectNode) read(adminToken, drafts);
		JsonNode questions = draft.path("content").path("questions");
		assertThat(questions.get(0).path("openText").path("fills").asString()).isEqualTo("STAKEHOLDER_NAME");
		assertThat(questions.get(1).path("openText").path("fills").isNull()).isTrue();
		assertThat(questions.get(2).path("openText").isNull()).isTrue();

		((ObjectNode) questions.get(0).path("openText")).putNull("fills");
		((ObjectNode) questions.get(1).path("openText")).put("fills", "STAKEHOLDER_NAME");
		((ObjectNode) questions.get(2)).putArray("options");
		((ObjectNode) questions.get(2)).putObject("openText").putNull("fills");
		Map<String, Object> input = new HashMap<>(Map.of("domainKey", key, "baseVersion", 1, "content", draft.path("content")));
		JsonNode saved = entity(command(adminToken, "SaveDomainDraft", input).andExpect(status().isOk()));
		assertThat(saved.path("problems")).isEmpty();

		JsonNode review = read(adminToken, drafts + "/review");
		assertThat(review.path("changes").path("questions").findValues("fields").toString())
				.contains("use of the answer").contains("answer type");
		// the project is still being asked the one with answers, and those are gone now
		assertThat(review.path("affected").findValuesAsString("answer")).containsExactlyInAnyOrder("Yes", "No");
		assertThat(read(adminToken, drafts + "/preview").path("questions").get(1).path("fills").asString()).isEqualTo("STAKEHOLDER_NAME");

		command(adminToken, "PublishDomainDraft", Map.of("domainKey", key, "revision", saved.path("revision").asString(),
				"decisions", Map.of("o-accounts-yes", "RETIRE", "o-accounts-no", "RETIRE"))).andExpect(status().isOk());
		JsonNode published = read(adminToken, "/api/domains/" + key).path("questions");
		assertThat(published.findValuesAsString("openText")).containsExactly("true", "true", "true");
		assertThat(published.get(0).path("fills").isNull()).isTrue();
		assertThat(published.get(1).path("fills").asString()).isEqualTo("STAKEHOLDER_NAME");
	}

	// ---- helpers ----

	private void load(int version, java.util.function.UnaryOperator<String> change) throws Exception {
		String xml = new String(DomainLoaderIT.rekey(DomainLoaderIT.read("xml/domains/fixture-open-text.xml"), key,
				"Open Text " + key), StandardCharsets.UTF_8).replace("version=\"1\">", "version=\"" + version + "\">");
		command(adminToken, "LoadDomain", Map.of("content", change.apply(xml))).andExpect(status().isOk());
	}

	private void addDomain(String to) throws Exception {
		command(adminToken, "AddDomain", Map.of("projectName", to, "domainKey", key)).andExpect(status().isOk());
	}

	/** Gives the "project" user just this permission on the project. */
	private void grant(String permission) throws Exception {
		Map<String, Object> input = new HashMap<>(Map.of("projectName", project, "username", "project", "permissionKeys",
				List.of(permission)));
		jdbcTemplate.queryForList("SELECT s.version FROM stakeholders s JOIN pods p ON p.id = s.projectordomain_id JOIN users u"
				+ " ON u.id = s.user_id WHERE p.name = ? AND u.username = 'project'", Integer.class, project)
				.forEach(version -> input.put("version", version));
		command(adminToken, "EditUserStakeholder", input).andExpect(status().isOk());
	}

	protected ResultActions answer(String token, String question, String answer, String item) throws Exception {
		return answerIn(project, token, question, answer, item);
	}

	private ResultActions answerIn(String in, String token, String question, String answer, String item) throws Exception {
		return command(token, "ResolveIssue", answerInput(in, question, answer, item));
	}

	protected Map<String, Object> answerInput(String in, String question, String answer, String item) throws Exception {
		JsonNode issue = issue(in, question);
		Map<String, Object> input = new HashMap<>(Map.of("projectName", in, "issueId", issue.path("id").asLong(),
				"positionId", answerPosition(issue).path("id").asLong()));
		input.put("answer", answer);
		input.put("answerItem", item);
		return input;
	}

	private JsonNode answerPosition(JsonNode issue) {
		return position(issue, "positionType", "AnswerDomainQuestionPosition");
	}

	private static JsonNode position(JsonNode issue, String field, String value) {
		for (JsonNode position : issue.path("positions")) {
			if (value.equals(position.path(field).asString())) {
				return position;
			}
		}
		throw new AssertionError("no position with the " + field + " " + value + " in " + issue);
	}

	protected JsonNode issue(String in, String text) throws Exception {
		for (JsonNode issue : issues(in)) {
			if (text.equals(issue.path("text").asString())) {
				return issue;
			}
		}
		throw new AssertionError("no issue \"" + text + "\"");
	}

	private JsonNode issues(String in) throws Exception {
		return read(adminToken, "/api/annotations?projectName=" + in + "&entityType=Project&entityId="
				+ jdbcTemplate.queryForObject("SELECT id FROM pods WHERE name = ?", Long.class, in)).path("issues");
	}

	private List<String> issueTexts(String in) throws Exception {
		return issues(in).findValuesAsString("text").stream().filter(text -> text.endsWith("?")).toList();
	}

	protected List<String> stakeholders() {
		return jdbcTemplate.queryForList("SELECT s.name FROM stakeholders s JOIN pods p ON p.id = s.projectordomain_id"
				+ " WHERE p.name = ? AND s.user_id IS NULL ORDER BY s.name", String.class, project);
	}

	private String resolvedAt() {
		return jdbcTemplate.queryForObject("SELECT CONCAT(a.version, '') FROM annotations a JOIN pods p"
				+ " ON p.id = a.grouping_object_id WHERE p.name = ? AND a.text = ?", String.class, project, REFUNDS);
	}

	private void assertRefused(ResultActions actions, String field, String message) throws Exception {
		actions.andExpect(status().isUnprocessableEntity());
		JsonNode body = objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
		assertThat(body.findValuesAsString("field")).as(body.toString()).contains(field);
		assertThat(body.toString().replace("\\\"", "\"")).contains(message);
	}

	protected ResultActions command(String token, String type, Map<String, Object> input) throws Exception {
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
