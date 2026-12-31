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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.hibernate.Hibernate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.assistant.api.AnalysisRequest;
import com.rreganjr.requel.assistant.core.AssistantRunStatus;
import com.rreganjr.requel.assistant.core.AssistantRunStore;
import com.rreganjr.requel.assistant.core.AssistantRunWorker;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.BaselineAccessPreviewDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto;
import com.rreganjr.requel.service.baseline.BaselineService;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #610: restoring a baseline over its project, through the command API. The project holds one of
 * everything a restore has to delete and bring back, with the annotations and join rows between
 * them, and each test changes it after taking the baseline.
 *
 * <p>
 * The language assistants are off, so nothing but the test writes to the project.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "requel.nlp.enabled=false")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class RestoreBaselineOverProjectIT extends AbstractIntegrationTestCase {

	private static final String PASSWORD = "restore-test";
	private static final String GOAL_EDIT = key(Goal.class, StakeholderPermissionType.Edit);
	private static final String STORY_EDIT = key(Story.class, StakeholderPermissionType.Edit);
	private static final String PROJECT_EDIT = key(Project.class, StakeholderPermissionType.Edit);
	private static final String PROJECT_DELETE = key(Project.class, StakeholderPermissionType.Delete);

	@Autowired
	private MockMvc mockMvc;
	@Autowired
	private ObjectMapper objectMapper;
	@Autowired
	private BaselineStore baselineStore;
	@Autowired
	private BaselineService baselineService;
	@Autowired
	private IgnoredFindingStore ignoredFindingStore;
	@Autowired
	private DocumentImportStore documentImportStore;
	@Autowired
	private ProjectAssistantSettingsStore assistantSettingsStore;
	@Autowired
	private AssistantRunStore runStore;
	@Autowired
	private AssistantRunWorker runWorker;
	@Autowired
	private JdbcTemplate jdbc;
	@Autowired
	private PlatformTransactionManager transactionManager;

	private User admin;
	private String token;
	private String ts;
	private String name;
	private Long projectId;
	private long goal;
	private long otherGoal;
	private long sponsor;
	private String member;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		token = login("admin", "admin");
		ts = Long.toString(System.nanoTime());
		name = "restore-" + ts;
		member = "member-" + ts;
		buildProject();
	}

	/** One of everything, linked and annotated. */
	private void buildProject() throws Exception {
		projectId = id(ok("EditProject", Map.of("name", name, "description", "As it was",
				"organizationName", "Org A " + ts)));
		goal = id(okIn("EditGoal", "name", "Reduce churn", "text", "Keep customers a year"));
		otherGoal = id(okIn("EditGoal", "name", "Grow revenue", "text", "Ten percent a year"));
		okIn("EditGoalRelation", "fromGoalName", "Reduce churn", "toGoalName", "Grow revenue",
				"relationType", "Supports");
		long actor = id(okIn("EditActor", "name", "Host", "description", "Runs the session"));
		long story = id(okIn("EditStory", "name", "First stream", "text", "A host goes live",
				"storyTypeName", "Success", "primaryActorName", "Host"));
		okIn("AddGoalToGoalContainer", "goalContainerId", story, "goalId", goal, "containerType",
				"Story");
		okIn("AddGoalToGoalContainer", "goalContainerId", actor, "goalId", goal, "containerType",
				"Actor");
		long useCase = id(okIn("EditUseCase", "name", "Run a session", "text", "Start to finish",
				"primaryActorName", "Host", "steps", List.of(step("The host starts the stream"),
						subScenario("Check the sound"), step("The system shows it"))));
		long scenario = id(okIn("EditScenario", "name", "The stream drops", "text", "",
				"scenarioTypeName", "Alternative", "steps", List.of(step("The system reconnects"),
						subScenario("Pick another server"), step("The host carries on"))));
		okIn("AddScenarioToUseCase", "useCaseId", useCase, "scenarioId", scenario);
		long term = id(okIn("EditGlossaryTerm", "name", "stream", "text", "A live broadcast"));
		long system = id(okIn("EditSolutionElement", "name", "Studio", "kind", "System",
				"description", "The app"));
		long relationship = id(okIn("EditModelRelationship", "fromType", "Actor", "fromId", actor,
				"toType", "SolutionElement", "toId", system, "description", "goes live with"));
		okIn("EditReportGenerator", "name", "Goals only", "text",
				"<xsl:stylesheet version=\"1.0\" xmlns:xsl=\"http://www.w3.org/1999/XSL/Transform\"/>");

		sponsor = id(okIn("EditNonUserStakeholder", "name", "Sponsor", "text", "Pays for it"));
		okIn("AddGoalToGoalContainer", "goalContainerId", sponsor, "goalId", goal, "containerType",
				"NonUserStakeholder");
		link(term, Goal.class, goal);
		link(term, Actor.class, actor);
		link(term, Story.class, story);
		link(term, UseCase.class, useCase);
		link(term, SolutionElement.class, system);
		link(term, ModelRelationship.class, relationship);
		link(term, NonUserStakeholder.class, sponsor);
		// #653: one name in two places. Approving them makes the restore save the term's links between
		// one and the next.
		for (long parent : List.of(system, id(okIn("EditSolutionElement", "name", "Archive", "kind", "System",
				"description", "Keeps the recordings")))) {
			long player = id(okIn("EditSolutionElement", "name", "Player", "kind", "Container", "parentId", parent,
					"description", "Plays a stream"));
			long watches = id(okIn("EditModelRelationship", "fromType", "Actor", "fromId", actor, "toType",
					"SolutionElement", "toId", player, "description", "watches the stream in"));
			link(term, SolutionElement.class, player);
			link(term, ModelRelationship.class, watches);
			okIn("Approve", "entityType", "SolutionElement", "entityId", player);
			okIn("Approve", "entityType", "ModelRelationship", "entityId", watches);
		}
		for (long id : stepIds(false)) {
			link(term, Step.class, id);
		}
		for (long id : stepIds(true)) {
			link(term, Scenario.class, id);
			okIn("Approve", "entityType", "Scenario", "entityId", id);
		}
		createUser(member);
		grant(member, "Hosts", GOAL_EDIT, STORY_EDIT);

		// A note on three items at once, an issue with a position, and one on a stakeholder.
		annotate("EditNote", "Goal", goal, "Check with the hosts");
		annotate("EditNote", "Story", story, "Check with the hosts");
		annotate("EditNote", "NonUserStakeholder", sponsor, "Prefers mail");
		annotate("EditNote", "NonUserStakeholder", sponsor, "Check with the hosts");
		long issue = annotate("EditIssue", "Goal", goal, "A year from when?");
		long position = id(okIn("EditPosition", "issueId", issue, "text", "From sign-up"));
		okIn("EditArgument", "positionId", position, "text", "It is what we bill from",
				"supportLevel", "For");
		long settled = annotate("EditIssue", "Goal", goal, "Which customers?");
		okIn("ResolveIssue", "issueId", settled, "positionId",
				id(okIn("EditPosition", "issueId", settled, "text", "Paying ones")));
		annotate("EditNote", "Project", projectId, "Started in May");

		tag("scope", "core", "Goal", goal);
		tag("team", "blue", "Project", projectId);
		okIn("RecordSource", "system", "docs", "externalId", "brief", "title", "The brief");
		okIn("LinkSource", "entityType", "Goal", "entityId", goal, "system", "docs", "externalId",
				"brief", "relation", "CITES");
		okIn("RecordSource", "system", "docs", "externalId", "contract", "title", "The contract");
		okIn("AddSourceAuthority", "system", "docs", "externalId", "brief", "defersToSystem", "docs",
				"defersToExternalId", "contract", "note", "On prices");
		okIn("AddProjectDictionaryWord", "lemma", "livestream");
		ignore(goal, "churn");
		okIn("Approve", "entityType", "Goal", "entityId", otherGoal);
		// Looking up who approved one saves what the restore has linked so far.
		okIn("Approve", "entityType", "Actor", "entityId", actor);
		okIn("Approve", "entityType", "Story", "entityId", story);
		okIn("Approve", "entityType", "UseCase", "entityId", useCase);
		okIn("Approve", "entityType", "GlossaryTerm", "entityId", term);
		okIn("Approve", "entityType", "SolutionElement", "entityId", system);
		okIn("Approve", "entityType", "ModelRelationship", "entityId", relationship);
		applyDomain("streaming", 1);
		madeLongAgoBySomeoneElse();
	}

	/**
	 * Most of it was made a while ago, by the member, and the rest by someone who was never a
	 * stakeholder, who is only an id in the export.
	 */
	private void madeLongAgoBySomeoneElse() throws Exception {
		String former = "former-" + ts;
		createUser(former);
		for (String table : List.of("goals", "stories", "actors", "usecases", "scenarios", "terms",
				"solution_elements", "model_relationships", "reports")) {
			made(table, "projectordomain_id", member, "2024-05-01 09:30:00");
		}
		made("annotations", "grouping_object_id", member, "2024-06-02 10:00:00");
		made("goals", "id = " + otherGoal + " AND projectordomain_id", former, "2023-01-02 03:04:05");
		jdbc.update("UPDATE ignored_findings SET date_created = '2024-07-03 11:00:00', created_by_id ="
				+ " (SELECT id FROM users WHERE username = ?) WHERE project_id = ?", member, projectId);
	}

	private void made(String table, String owner, String by, String when) {
		jdbc.update("UPDATE " + table + " SET date_created = ?, created_by_id = (SELECT id FROM users"
				+ " WHERE username = ?) WHERE " + owner + " = ?", when, by, projectId);
	}

	/** As analysis does when an item mentions the term. */
	private void link(long term, Class<? extends ProjectOrDomainEntity> type, long id) throws Exception {
		var command = getProjectCommandFactory().newAddGlossaryTermRefererCommand();
		command.setEditedBy(admin);
		command.setGlossaryTerm(getProjectRepository().findById(GlossaryTerm.class, term));
		command.setReferer(getProjectRepository().findById(type, id));
		getCommandHandler().execute(command);
	}

	/** The project's scenarios, or its plain steps. */
	private List<Long> stepIds(boolean scenarios) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			Project project = getProjectRepository().findProjectByName(name);
			return scenarios ? project.getScenarios().stream().map(Scenario::getId).toList()
					: project.getScenarios().stream().flatMap(scenario -> scenario.getSteps().stream())
							.filter(step -> !(step instanceof Scenario)).map(Step::getId).distinct().toList();
		});
	}

	/** What the term "stream" is linked to, by its own side of the link. */
	private List<String> linkedToTheTerm() {
		return new TransactionTemplate(transactionManager).execute(status -> getProjectRepository()
				.findProjectByName(name).getGlossaryTerms().stream()
				.filter(term -> term.getName().equals("stream"))
				.flatMap(term -> ((com.rreganjr.requel.project.impl.GlossaryTermImpl) term).getReferers()
						.stream()).map(ProjectOrDomainEntity::getDescription).sorted().toList());
	}

	private void applyDomain(String key, int version) {
		new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
			var domains = ((com.rreganjr.requel.project.impl.ProjectImpl) getProjectRepository()
					.get(getProjectRepository().findProjectByName(name))).getAppliedDomains();
			domains.removeIf(d -> d.getDomainKey().equals(key));
			domains.add(new com.rreganjr.requel.project.impl.AppliedDomainImpl(key, "Streaming",
					version, new java.util.Date(1_700_000_000_000L), admin));
		});
	}

	/** Changes something of every kind, so a restore that misses one shows. */
	private void changeEverything() throws Exception {
		okIn("EditProject", "description", "Changed", "organizationName", "Org B " + ts);
		okIn("EditGoal", "goalId", goal, "name", "Reduce churn", "text", "Keep customers two years");
		okIn("DeleteGoal", "goalId", otherGoal);
		id(okIn("EditGoal", "name", "Added later", "text", ""));
		okIn("EditActor", "name", "Added later", "description", "");
		annotate("EditIssue", "Goal", goal, "Raised later");
		annotate("EditNote", "NonUserStakeholder", sponsor, "Added later");
		annotate("EditNote", "Project", projectId, "Added later");
		tag("scope", "late", "Goal", goal);
		tag("team", "late", "Project", projectId);
		okIn("RecordSource", "system", "docs", "externalId", "late", "title", "A late source");
		okIn("AddProjectDictionaryWord", "lemma", "addedlater");
		ignore(goal, "addedlater");
		id(okIn("EditNonUserStakeholder", "name", "Added later", "text", ""));
		grant(member, null, GOAL_EDIT, PROJECT_EDIT);
		applyDomain("streaming", 2);
		applyDomain("added-later", 1);
	}

	@Test
	void restoresTheRequirementsAndKeepsTheSettings() throws Exception {
		Map<String, List<String>> then = export();
		long baseline = take("v1");
		changeEverything();
		Map<String, List<String>> changed = export();

		JsonNode result = restore(baseline);

		Map<String, List<String>> now = export();
		assertThat(getProjectRepository().findProjectByName(name).getId()).isEqualTo(projectId);
		for (String section : List.of("description", "goals", "stories", "actors", "usecases",
				"scenarios", "glossary", "solutionElements", "relationships", "reports",
				"externalSources", "tags", "appliedDomains")) {
			assertThat(now.get(section)).as(section).isEqualTo(then.get(section));
		}
		for (String section : List.of("name", "organization", "dictionary", "ignoredFindings",
				"teams")) {
			assertThat(now.get(section)).as(section).isEqualTo(changed.get(section));
		}
		// The stakeholders are who they are now, with their own notes and today's permissions, and
		// the sponsor's link to the goal from the baseline.
		assertThat(now.get("stakeholders")).isEqualTo(changed.get("stakeholders"));
		assertThat(now.get("annotations")).as("the baseline's, and the stakeholder's own")
				.anyMatch(line -> line.contains("A year from when?"))
				.anyMatch(line -> line.contains("Prefers mail"))
				.anyMatch(line -> line.contains("Started in May"))
				.noneMatch(line -> line.contains("Raised later"));
		assertThat(String.join("\n", now.get("stakeholders"))).contains("goalRef");
		// #688: the use case's, scenario's and step's links to the term came back empty.
		assertThat(now.get("usecases")).anyMatch(line -> line.contains("glossaryTermRef"));
		assertThat(now.get("scenarios")).hasSize(8).allMatch(line -> line.contains("glossaryTermRef"));
		assertThat(linkedToTheTerm()).hasSize(19).contains("Scenario: The stream drops",
				"Stakeholder: Sponsor", "Step: The host starts the stream", "UseCase: Run a session")
				.as("#653").filteredOn(item -> item.contains("Player")).containsExactly("Container: Player",
						"Container: Player", "Relationship: Host → Player", "Relationship: Host → Player");

		assertThat(result.get("restoredParts")).isEmpty();
		assertThat(result.get("skippedStakeholders")).isEmpty();
		assertThat(result.get("droppedStakeholderLinks")).isEmpty();
		assertThat(result.get("restored").get("Goal").asInt()).isEqualTo(2);
		assertThat(result.get("restored").get("Scenario").asInt()).isEqualTo(4);
		assertThat(result.get("restored").get("Step").asInt()).isEqualTo(4);
		assertThat(result.get("restored").has("Stakeholder")).isFalse();
	}

	@Test
	void takesABaselineFirstAndTheComparisonsShowTheRollback() throws Exception {
		long baseline = take("v1");
		changeEverything();
		BaselineDiffDto before = diff(baseline, "now");
		JsonNode result = restore(baseline, RestorePart.values());

		List<Baseline> baselines = baselineStore.list(projectId);
		assertThat(baselines).extracting(Baseline::getTrigger)
				.containsExactly(BaselineTrigger.PRE_RESTORE, BaselineTrigger.MANUAL);
		assertThat(baselines.get(0).getName()).isNull();
		long preRestore = result.get("preRestoreBaselineId").asLong();
		assertThat(baselines.get(0).getId()).isEqualTo(preRestore);

		BaselineDiffDto unchanged = diff(baseline, "now");
		assertThat(unchanged.entities()).isEmpty();
		assertThat(unchanged.issues()).isEmpty();
		BaselineDiffDto rollback = diff(preRestore, "now");
		assertThat(summary(rollback, false)).as("the changes, undone").isEqualTo(summary(before, true));
		assertThat(rollback.issues()).singleElement()
				.satisfies(issue -> assertThat(issue.change()).isEqualTo("REMOVED"));
	}

	@Test
	void restoringThePreRestoreBaselinePutsTheProjectBack() throws Exception {
		long baseline = take("v1");
		changeEverything();
		Map<String, List<String>> changed = export();
		JsonNode result = restore(baseline, RestorePart.values());
		restore(result.get("preRestoreBaselineId").asLong(), RestorePart.values());
		assertThat(export()).isEqualTo(changed);
	}

	/**
	 * #703: two questions with the same answers, made at the same moment by the same person, as an
	 * import makes them. Compared by text, the export had one "Yes" and one "No", so the restore of
	 * the baseline that a restore takes first left the other question without answers.
	 */
	@Test
	void questionsWithTheSameAnswersKeepThemThroughARestoreAndItsUndo() throws Exception {
		for (long on : List.of(goal, otherGoal)) {
			long question = annotate("EditIssue", "Goal", on, "Is goal " + on + " worth it?");
			long yes = id(okIn("EditPosition", "issueId", question, "text", "Yes for " + on));
			long no = id(okIn("EditPosition", "issueId", question, "text", "No for " + on));
			for (String text : List.of("I agree.", "I agree, too.")) {
				okIn("EditArgument", "positionId", yes, "text", text, "supportLevel", "For");
			}
			jdbc.update("UPDATE positions SET text = 'Yes', date_created = '2026-12-01 10:00:00'"
					+ " WHERE id = ?", yes);
			jdbc.update("UPDATE positions SET text = 'No', date_created = '2026-12-01 10:00:00'"
					+ " WHERE id = ?", no);
			// The second one is by someone else: two people who agree.
			jdbc.update("UPDATE arguments SET created_by_id = (SELECT id FROM users WHERE username = ?)"
					+ " WHERE position_id = ? AND text = 'I agree, too.'", member, yes);
			jdbc.update("UPDATE arguments SET text = 'I agree.', date_created = '2026-12-01 10:00:00'"
					+ " WHERE position_id = ?", yes);
		}
		Map<String, List<String>> before = answers();
		assertThat(before).hasSize(4).containsEntry("Is goal " + goal + " worth it?",
				List.of("No", "Yes I agree. (admin) I agree. (member)")).containsEntry("Is goal "
						+ otherGoal + " worth it?", List.of("No", "Yes I agree. (admin) I agree. (member)"));

		long baseline = take("v1");
		JsonNode result = restore(baseline);
		assertThat(answers()).as("after the restore").isEqualTo(before);
		restore(result.get("preRestoreBaselineId").asLong());
		assertThat(answers()).as("after the undo").isEqualTo(before);
	}

	@Test
	void withEveryPartTheProjectIsTheBaselineAgain() throws Exception {
		Map<String, List<String>> then = export();
		long baseline = take("v1");
		changeEverything();
		JsonNode result = restore(baseline, RestorePart.values());
		assertThat(export()).isEqualTo(then);
		assertThat(result.get("restoredParts")).hasSize(5);
		assertThat(result.get("restored").get("Stakeholder").asInt()).isPositive();
	}

	/** The rows are new, and the items aren't: each keeps who created it and when, and so does undo. */
	@Test
	void itemsKeepTheirCreatorsAndDates() throws Exception {
		long baseline = take("v1");
		for (int i = 0; i < 2; i++) { // the restore, and its undo
			long from = i == 0 ? baseline : baselineStore.list(projectId).get(0).getId();
			restore(from);
			Map<String, String> made = new TreeMap<>();
			jdbc.query("SELECT g.name, u.username, g.date_created FROM goals g JOIN users u ON u.id ="
					+ " g.created_by_id WHERE g.projectordomain_id = ?", row -> {
						made.put(row.getString(1), row.getString(2).split("-")[0] + " "
								+ row.getTimestamp(3).toLocalDateTime());
					}, projectId);
			assertThat(made).containsEntry("Reduce churn", "member 2024-05-01T09:30")
					.containsEntry("Grow revenue", "former 2023-01-02T03:04:05");
			assertThat(ignoredFindingStore.list(projectId)).singleElement().satisfies(ignored -> {
				assertThat(ignored.getCreatedBy().getUsername()).isEqualTo(member);
				assertThat(ignored.getDateCreated().toInstant())
						.isBefore(java.time.Instant.parse("2025-01-01T00:00:00Z"));
			});
		}
	}

	/** Each part alone comes from the baseline, and the other four stay as they are. */
	@ParameterizedTest
	@EnumSource(RestorePart.class)
	void aChosenPartComesBackAndTheOthersStay(RestorePart part) throws Exception {
		Map<RestorePart, String> sections = Map.of(RestorePart.STAKEHOLDERS, "stakeholders",
				RestorePart.ORGANIZATION, "organization", RestorePart.AI_DEFINITIONS,
				"assistantDefinitions", RestorePart.DICTIONARY, "dictionary",
				RestorePart.IGNORED_FINDINGS, "ignoredFindings");
		define("tone", "Be brief");
		Map<String, List<String>> then = export();
		long baseline = take("v1");
		changeEverything();
		define("added-later", "Be long");
		Map<String, List<String>> changed = export();

		restore(baseline, part);

		Map<String, List<String>> now = export();
		sections.forEach((each, section) -> assertThat(now.get(section)).as(section)
				.isEqualTo((each == part ? then : changed).get(section)));
		assertThat(now.get("goals")).isEqualTo(then.get("goals"));
	}

	/** Which checks are on isn't in a baseline: each keeps its switch, and a returning one is off. */
	@Test
	void restoredDefinitionsKeepTheirSwitches() throws Exception {
		define("kept", "Be brief");
		define("returning", "Be kind");
		long baseline = take("v1");
		okIn("DeleteAssistantDefinition", "key", "returning", "version", 0);
		restore(baseline, RestorePart.AI_DEFINITIONS);
		assertThat(assistantSettingsStore.disabledAssistants(projectId)).contains("returning")
				.doesNotContain("kept");
	}

	@Test
	void aBadPermissionChangeIsUndoneAndThePreviewSaysSoFirst() throws Exception {
		String joined = "joined-" + ts;
		String left = "left-" + ts;
		createUser(joined);
		createUser(left);
		grant(left, null, GOAL_EDIT);
		long baseline = take("v1");
		grant(member, null, PROJECT_DELETE);
		grant(joined, null, GOAL_EDIT);
		removeStakeholder(left);

		BaselineAccessPreviewDto preview = preview(token, baseline);
		assertThat(preview.changes()).extracting(c -> c.username() + " " + c.change())
				.containsExactly(joined + " REMOVED", left + " ADDED", member + " CHANGED");
		var changed = preview.changes().get(2);
		assertThat(changed.permissionsAdded()).containsExactly("Goal Edit", "Story Edit");
		assertThat(changed.permissionsRemoved()).containsExactly("Project Delete");
		assertThat(preview.missingAccounts()).isEmpty();

		restore(baseline, RestorePart.STAKEHOLDERS);

		assertThat(permissions()).containsEntry(member, Set.of(GOAL_EDIT, STORY_EDIT))
				.containsEntry(left, Set.of(GOAL_EDIT)).doesNotContainKey(joined);
		assertThat(preview(token, baseline).changes()).isEmpty();
	}

	/** Whoever runs it keeps their record and permissions, even if they joined after the baseline. */
	@Test
	void theActingUserKeepsTheirAccess() throws Exception {
		long baseline = take("v1");
		String late = "late-" + ts;
		createUser(late);
		grant(late, null, PROJECT_DELETE, GOAL_EDIT);
		String lateToken = login(late, PASSWORD);
		assertThat(preview(lateToken, baseline).changes()).isEmpty();

		okAs(lateToken, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				baseline, "restore", List.of("STAKEHOLDERS")));

		assertThat(permissions()).containsEntry(late, Set.of(PROJECT_DELETE, GOAL_EDIT));
		assertThat(httpStatus(lateToken, "/baselines")).isEqualTo(200);
		assertThat(permissions()).as("admin, from the baseline").containsKey("admin");
	}

	/** An administrator needn't be a stakeholder; one the baseline has comes back, and is told so. */
	@Test
	void anAdministratorWhoIsNoLongerAStakeholderGetsWhatTheBaselineGaveThem() throws Exception {
		long baseline = take("v1");
		assertThat(preview(token, baseline).ownAccessKept()).isTrue();
		Set<String> before = permissions().get("admin");
		removeStakeholder("admin");

		BaselineAccessPreviewDto preview = preview(token, baseline);
		assertThat(preview.ownAccessKept()).isFalse();
		assertThat(preview.changes()).extracting(c -> c.username() + " " + c.change())
				.containsExactly("admin ADDED");
		restore(baseline);
		assertThat(permissions()).as("not without the option").doesNotContainKey("admin");
		restore(baseline, RestorePart.STAKEHOLDERS);
		assertThat(permissions()).containsEntry("admin", before);
	}

	@Test
	void aStakeholderWhoseAccountIsGoneIsSkippedAndReported() throws Exception {
		okIn("AddGoalToGoalContainer", "goalContainerId", stakeholder(member).orElseThrow().getId(),
				"goalId", goal, "containerType", "UserStakeholder");
		long baseline = take("v1");
		String gone = "gone-" + ts;
		// Accounts can't be deleted; one whose username changed is as good as gone to a baseline.
		jdbc.update("UPDATE users SET username = ? WHERE username = ?", gone, member);
		long users = jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class);

		assertThat(preview(token, baseline).missingAccounts()).containsExactly(member);
		JsonNode result = restore(baseline, RestorePart.STAKEHOLDERS);

		assertThat(result.get("skippedStakeholders")).singleElement()
				.satisfies(skipped -> assertThat(skipped.asText()).isEqualTo(member));
		assertThat(result.get("droppedStakeholderLinks").get(0).get("goals").get(0).asText())
				.isEqualTo("Reduce churn");
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class)).isEqualTo(users);
	}

	/** A goal linked to a stakeholder who has gone since, with the option off and then on. */
	@Test
	void aLinkToARemovedStakeholderIsDroppedAndReportedUnlessStakeholdersComeBack() throws Exception {
		long baseline = take("v1");
		okIn("DeleteStakeholder", "stakeholderId", sponsor);

		JsonNode result = restore(baseline);
		JsonNode dropped = result.get("droppedStakeholderLinks");
		assertThat(dropped).hasSize(1);
		assertThat(dropped.get(0).get("stakeholder").asText()).isEqualTo("Sponsor");
		assertThat(dropped.get(0).get("goals").get(0).asText()).isEqualTo("Reduce churn");
		assertThat(export().get("annotations")).as("a note only on the missing stakeholder")
				.noneMatch(line -> line.contains("Prefers mail"));

		assertThat(restore(baseline, RestorePart.STAKEHOLDERS).get("droppedStakeholderLinks")).isEmpty();
		assertThat(export().get("stakeholders")).anyMatch(line -> line.contains("Sponsor")
				&& line.contains("goalRef"));
	}

	@Test
	void needsProjectDeleteAndARefusalChangesNothing() throws Exception {
		long baseline = take("v1");
		String editor = "editor-" + ts;
		createUser(editor);
		grant(editor, null, PROJECT_EDIT, GOAL_EDIT);
		Map<String, List<String>> before = export();
		assertThat(as(login(editor, PASSWORD), "RestoreBaselineOverProject", Map.of("projectName",
				name, "baselineId", baseline)).getResponse().getStatus()).isEqualTo(403);
		String outsider = "outsider-" + ts;
		createUser(outsider);
		assertThat(httpStatus(login(outsider, PASSWORD), "/baselines/" + baseline
				+ "/access-changes")).isEqualTo(403);
		assertThat(export()).isEqualTo(before);
		assertThat(baselineStore.list(projectId)).hasSize(1);
	}

	@Test
	void refusesAStaleVersionAndABaselineOfAnotherProject() throws Exception {
		long baseline = take("v1");
		int version = getProjectRepository().findProjectByName(name).getVersion();
		assertThat(as(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				baseline, "expectedProjectVersion", version + 1)).getResponse().getStatus())
				.isEqualTo(409);
		String other = "other-" + ts;
		ok("EditProject", Map.of("name", other, "organizationName", "Org A " + ts));
		assertThat(as(token, "RestoreBaselineOverProject", Map.of("projectName", other,
				"baselineId", baseline)).getResponse().getStatus()).isEqualTo(404);
		assertThat(httpStatus(token, "/baselines/999999/access-changes")).isEqualTo(404);
		assertThat(baselineStore.list(projectId)).hasSize(1);
		okAs(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId", baseline,
				"expectedProjectVersion", version));
	}

	/** The baseline can't be read halfway through: the project is as it was, with no new baseline. */
	@Test
	void aFailureMidImportChangesNothing() throws Exception {
		long baseline = take("v1");
		String xml = new String(BaselineService.gunzip(baselineStore.readXmlGz(projectId, baseline)
				.orElseThrow()), StandardCharsets.UTF_8);
		// The last goal's key again on an actor: refused once the goals have been written.
		String broken = xml.replaceAll("key=\"AC-[0-9A-Z]{6}\"", "key=\"AC-ILOU\"");
		assertThat(broken).isNotEqualTo(xml);
		jdbc.update("UPDATE project_baseline_contents SET xml_gz = ? WHERE baseline_id = ?",
				gzip(broken), baseline);
		changeEverything();
		Map<String, List<String>> before = export();
		assertThat(as(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				baseline)).getResponse().getStatus()).isEqualTo(400);
		assertThat(export()).isEqualTo(before);
		assertThat(baselineStore.list(projectId)).hasSize(1);
	}

	@Test
	void cancelsUnfinishedRunsDiscardsImportReviewsAndAsksForAnalysis() throws Exception {
		long baseline = take("v1");
		documentImportStore.create(projectId, ImportMode.EXTRACT, "Notes", "notes.txt", "text/plain",
				"Some notes", admin);
		UUID queued = queueRun();
		UUID running = queueRun();
		runStore.markRunning(running);

		restore(baseline);

		assertThat(documentImportStore.list(projectId)).isEmpty();
		for (UUID run : List.of(queued, running)) {
			runStore.markRunning(run);
			assertThat(runStore.findRun(run).orElseThrow().status()).as("cancelled for good")
					.isEqualTo(AssistantRunStatus.CANCELLED);
		}
		runWorker.run(queued);
		assertThat(runStore.findRun(queued).orElseThrow().status())
				.isEqualTo(AssistantRunStatus.CANCELLED);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM assistant_runs WHERE project_id = ?"
				+ " AND id NOT IN (?, ?) AND target_id > ?", Integer.class, projectId,
				queued.toString(), running.toString(), otherGoal))
				.as("runs on the restored items").isPositive();
	}

	/** Restoring an old automatic baseline works though the PRE_RESTORE one pushes it out. */
	@Test
	void theBaselineBeingRestoredMayBePruned() throws Exception {
		long baseline = take("v1");
		restore(baseline);
		long automatic = baselineStore.list(projectId).get(0).getId();
		okIn("EditGoal", "goalId", currentGoal(), "name", "Reduce churn", "text", "Changed");
		var keep = org.springframework.test.util.ReflectionTestUtils.getField(baselineService, "autoKeep");
		org.springframework.test.util.ReflectionTestUtils.setField(baselineService, "autoKeep", 1);
		try {
			restore(automatic);
		} finally {
			org.springframework.test.util.ReflectionTestUtils.setField(baselineService, "autoKeep", keep);
		}
		assertThat(export().get("goals")).anyMatch(line -> line.contains("Keep customers a year"));
	}

	/** An import, and so a restore as a new project, used to drop stakeholders' goals and the teams. */
	@Test
	void aRestoreAsANewProjectKeepsStakeholderGoalsAndTeams() throws Exception {
		Map<String, List<String>> then = export(false);
		String original = name;
		name = okIn("RestoreBaseline", "baselineId", take("v1"), "newName", "copy-" + ts).get("name")
				.asText();
		Map<String, List<String>> copy = export(false);
		assertThat(name).isNotEqualTo(original);
		assertThat(copy.get("teams")).isEqualTo(then.get("teams")).singleElement()
				.satisfies(team -> assertThat(team).contains("Hosts").contains("stakeholderRef"));
		assertThat(copy.get("stakeholders")).isEqualTo(then.get("stakeholders"));
		assertThat(linkedToTheTerm()).as("#688, #653").hasSize(19);
	}

	/** Nothing that belonged to the deleted content is left behind. */
	@Test
	void leavesNoRowsOfTheOldContent() throws Exception {
		long baseline = take("v1");
		changeEverything();
		restore(baseline);
		Map<String, Integer> once = rows();
		restore(baseline);
		assertThat(rows()).isEqualTo(once);
	}

	// ---- helpers --------------------------------------------------------------------------------

	private Map<String, Integer> rows() {
		Map<String, Integer> rows = new TreeMap<>();
		for (String table : List.of("goals", "stories", "actors", "usecases", "scenarios", "terms",
				"solution_elements", "model_relationships", "reports", "stakeholders", "annotations",
				"annotation_annotatable", "positions", "position_issue", "goals_goalcontainers",
				"stakeholders_goals", "terms_referers", "usecases_glossary_terms",
				"scenarios_glossary_terms", "stakeholders_glossary_terms", "tag_taggable", "external_sources", "entity_source_links",
				"ignored_findings", "project_dictionary_words", "goal_relations")) {
			rows.put(table, jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class));
		}
		return rows;
	}

	/** Each question on a goal with its answers, and each answer with its arguments. */
	private Map<String, List<String>> answers() {
		return new TransactionTemplate(transactionManager).execute(status -> {
			Map<String, List<String>> answers = new TreeMap<>();
			for (Goal g : getProjectRepository().findProjectByName(name).getGoals()) {
				for (Annotation annotation : g.getAnnotations()) {
					if (Hibernate.unproxy(annotation) instanceof Issue issue) {
						answers.put(issue.getText(), issue.getPositions().stream()
								.map(p -> Stream.concat(Stream.of(p.getText()),
										p.getArguments().stream().map(a -> a.getText() + " (" + (member
												.equals(a.getCreatedBy().getUsername()) ? "member" : "admin")
												+ ")").sorted())
										.collect(Collectors.joining(" ")))
								.sorted().toList());
					}
				}
			}
			return answers;
		});
	}

	private long currentGoal() {
		return getProjectRepository().findProjectByName(name).getGoals().stream()
				.filter(g -> g.getName().equals("Reduce churn")).findFirst().orElseThrow().getId();
	}

	private UUID queueRun() {
		return runStore.queueRun(new AnalysisRequest(EntityRef.of("Project", projectId),
				EntityRef.of("Project", projectId), new UserRef(admin.getId(), "admin"),
				new UserRef(admin.getId(), "admin"), null, java.util.Locale.ENGLISH, Map.of())).runId();
	}

	private Map<String, List<String>> export() throws Exception {
		return export(true);
	}

	private Map<String, List<String>> export(boolean whoAndWhen) throws Exception {
		byte[] xml = new TransactionTemplate(transactionManager).execute(status -> baselineService
				.export(getProjectRepository().findProjectByName(name)));
		return NormalizedExport.of(xml, whoAndWhen);
	}

	/** {@code reversed} reads a diff backwards: what was added is removed. */
	private static List<String> summary(BaselineDiffDto diff, boolean reversed) {
		List<String> lines = new ArrayList<>();
		diff.entities().forEach(c -> lines.add(c.type() + " " + c.name() + " "
				+ (!reversed || "CHANGED".equals(c.change()) ? c.change()
						: "ADDED".equals(c.change()) ? "REMOVED" : "ADDED")
				+ " " + (reversed ? c.linksRemoved() : c.linksAdded()).size()
				+ " " + (reversed ? c.linksAdded() : c.linksRemoved()).size()));
		return lines.stream().sorted().toList();
	}

	private Map<String, Set<String>> permissions() {
		return new TransactionTemplate(transactionManager).execute(status -> {
			Map<String, Set<String>> permissions = new HashMap<>();
			for (Stakeholder s : getProjectRepository().findProjectByName(name).getStakeholders()) {
				if (s instanceof UserStakeholder user) {
					Set<String> keys = new TreeSet<>();
					user.getStakeholderPermissions().forEach(p -> keys.add(p.getPermissionKey()));
					permissions.put(user.getUser().getUsername(), keys);
				}
			}
			return permissions;
		});
	}

	private long take(String label) throws Exception {
		return id(okIn("CreateBaseline", "name", label));
	}

	private JsonNode restore(long baseline, RestorePart... parts) throws Exception {
		return okIn("RestoreBaselineOverProject", "baselineId", baseline, "restore",
				Arrays.stream(parts).map(Enum::name).toList());
	}

	private BaselineDiffDto diff(long from, String to) throws Exception {
		return read(token, "/baselines/diff?from=" + from + "&to=" + to, BaselineDiffDto.class);
	}

	private BaselineAccessPreviewDto preview(String as, long baseline) throws Exception {
		return read(as, "/baselines/" + baseline + "/access-changes", BaselineAccessPreviewDto.class);
	}

	private static Map<String, Object> step(String text) {
		return Map.of("name", text, "text", "", "scenarioTypeName", "Primary", "isScenario", false);
	}

	private static Map<String, Object> subScenario(String text) {
		return Map.of("name", text, "text", "", "scenarioTypeName", "Primary", "isScenario", true);
	}

	private long annotate(String command, String type, long id, String text) throws Exception {
		return id("EditIssue".equals(command)
				? okIn(command, "entityType", type, "entityId", id, "text", text, "mustBeResolved", true)
				: okIn(command, "entityType", type, "entityId", id, "text", text));
	}

	private void tag(String category, String value, String type, long id) throws Exception {
		long tag = id(okIn("EditTag", "category", category, "value", value));
		ok("AssignTag", Map.of("tagId", tag, "entityType", type, "entityId", id));
	}

	private void define(String key, String instructions) throws Exception {
		okIn("CreateAssistantDefinition", "kind", "POLICY", "key", key, "displayName", key, "scope",
				List.of(), "contextProviders", List.of("entity"), "instructions",
				instructions + ".\n\n{{vocabulary}}", "vocabulary", List.of(Map.of("type", "TONE",
						"description", "the tone is wrong")), "localOnly", false);
	}

	private void ignore(long goalId, String subject) {
		ignoredFindingStore.record(new IgnoredFindingStore.Spec(projectId, "Goal", goalId,
				"legacy-spelling", "spelling", "text", "text:" + subject, subject, null), admin);
	}

	private void createUser(String username) throws Exception {
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy(admin);
		cmd.setUsername(username);
		cmd.setPassword(PASSWORD);
		cmd.setRepassword(PASSWORD);
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("RestoreOrg");
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
	}

	private void grant(String username, String team, String... permissionKeys) throws Exception {
		Map<String, Object> input = new HashMap<>(Map.of("projectName", name, "username", username,
				"permissionKeys", List.of(permissionKeys)));
		if (team != null) {
			input.put("teamName", team);
		}
		stakeholder(username).ifPresent(s -> input.put("version", s.getVersion()));
		ok("EditUserStakeholder", input);
	}

	private void removeStakeholder(String username) throws Exception {
		okIn("DeleteStakeholder", "stakeholderId", stakeholder(username).orElseThrow().getId());
	}

	private java.util.Optional<Stakeholder> stakeholder(String username) {
		return getProjectRepository().findProjectByName(name).getStakeholders().stream()
				.filter(s -> s instanceof UserStakeholder u
						&& u.getUser().getUsername().equals(username)).findFirst();
	}

	private static String key(Class<?> type, StakeholderPermissionType permission) {
		return StakeholderPermissionImpl.generatePermissionKey(type, permission);
	}

	private static byte[] gzip(String text) throws Exception {
		var out = new java.io.ByteArrayOutputStream();
		try (var gz = new java.util.zip.GZIPOutputStream(out)) {
			gz.write(text.getBytes(StandardCharsets.UTF_8));
		}
		return out.toByteArray();
	}

	private JsonNode okIn(String type, Object... pairs) throws Exception {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", name);
		for (int i = 0; i < pairs.length; i += 2) {
			input.put((String) pairs[i], pairs[i + 1]);
		}
		return ok(type, input);
	}

	private JsonNode ok(String type, Map<String, Object> input) throws Exception {
		return okAs(token, type, input);
	}

	private JsonNode okAs(String as, String type, Map<String, Object> input) throws Exception {
		MvcResult result = as(as, type, input);
		String body = result.getResponse().getContentAsString();
		assertThat(result.getResponse().getStatus()).as(type + ": " + body).isEqualTo(200);
		return objectMapper.readTree(body).get("entity");
	}

	private MvcResult as(String as, String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type).header("Authorization", "Bearer " + as)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input))).andReturn();
	}

	private <T> T read(String as, String path, Class<T> type) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/" + name + path)
				.header("Authorization", "Bearer " + as)).andReturn();
		assertThat(result.getResponse().getStatus()).as(path).isEqualTo(200);
		return objectMapper.readValue(result.getResponse().getContentAsString(), type);
	}

	private int httpStatus(String as, String path) throws Exception {
		return mockMvc.perform(get("/api/projects/" + name + path)
				.header("Authorization", "Bearer " + as)).andReturn().getResponse().getStatus();
	}

	private String login(String username, String password) throws Exception {
		return objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password",
						password)))).andExpect(status().isOk()).andReturn().getResponse()
				.getContentAsString()).get("token").asText();
	}

	private static long id(JsonNode node) {
		return node.get("id").asLong();
	}
}
