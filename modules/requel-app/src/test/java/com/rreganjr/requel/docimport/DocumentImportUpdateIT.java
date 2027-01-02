/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2027 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.docimport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportStore.CandidateSpec;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryType;
import com.rreganjr.requel.project.TargetFingerprint;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.EntitySourceLinkDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.docimport.DocumentImportService;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #718: applying a candidate that matches an item the document hasn't given the project: one written
 * in Requel, or one from another document. The sessions are stored ready for review, so no AI is
 * involved; the review and the apply go through the gateway as a user's do.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DocumentImportUpdateIT extends AbstractIntegrationTestCase {

	private static final String DOCUMENT = "Tool library";

	@Autowired
	private CommandGateway gateway;
	@Autowired
	private QueryGateway queryGateway;
	@Autowired
	private DocumentImportStore store;
	@Autowired
	private PlatformTransactionManager transactionManager;
	@Autowired
	private JdbcTemplate jdbc;

	private final ObjectMapper objectMapper = new ObjectMapper();
	private String editor;
	private String noGoals;

	@BeforeAll
	void users() throws Exception {
		initializeBaselineData();
		long ts = System.currentTimeMillis();
		editor = "import-updater-" + ts;
		createUser(editor);
		noGoals = "import-no-goals-" + ts;
		createUser(noGoals);
	}

	@AfterEach
	void reset() {
		SecurityContextHolder.clearContext();
	}

	// ---- items written in Requel ---------------------------------------------------------------

	@Test
	void aGoalStoryActorAndTermWrittenInRequelAreUpdatedAndLinked() throws Exception {
		Project project = project("Written");
		Long goal = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));
		Long actor = edit(project, "EditActor", Map.of("name", "Member", "description", "Ours"));
		Long term = edit(project, "EditGlossaryTerm", Map.of("name", "Loan", "text", "Ours"));
		Long story = edit(project, "EditStory", Map.of("name", "A late return", "text", "Ours",
				"storyTypeName", "Exception", "primaryActorName", "Member"));

		ImportSessionDto session = ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time."),
				candidate("Actor", "Member", "Someone with a library card."),
				candidate("GlossaryTerm", "Loan", "A tool a member has borrowed."),
				candidate("Story", "A late return", "A member brings a drill back late."));
		assertEquals(List.of(goal, actor, term, story),
				session.candidates().stream().map(ImportCandidateDto::matchedEntityId).toList());
		assertEquals(Map.of("storyType", "Failure", "primaryActor", "Member"),
				session.candidates().get(3).matchedPayload(), "what the review compares");
		assertEquals(Map.of(), session.candidates().get(0).matchedPayload());

		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);

		assertEquals(4, applied.updated(), applied.toString());
		assertEquals("Every tool comes back on time.", textOf(Goal.class, goal));
		assertEquals("Someone with a library card.", textOf(Actor.class, actor));
		assertEquals("A tool a member has borrowed.", textOf(GlossaryTerm.class, term));
		assertEquals("A member brings a drill back late.", textOf(Story.class, story));
		assertEquals(StoryType.Exception, read(Story.class, story, Story::getStoryType),
				"the candidate names no type, so the story keeps its own");
		assertEquals("Member", read(Story.class, story, s -> s.getPrimaryActor().getName()));
		assertEquals(Set.of("Goal", "Actor", "GlossaryTerm", "Story"), linkedTypes(project, DOCUMENT));
		assertEquals(4, links(project));
		assertEquals(1, entities(project, "Goal"), "no second goal");
	}

	@Test
	void anItemFromAnotherDocumentIsUpdatedAndLinkedToBoth() throws Exception {
		Project project = project("Both");
		acceptAndApply(project, ready(project, "Handbook",
				candidate("Goal", "Loans end on time", "Tools come back.")));
		Long goal = only(project, Goal.class).getId();

		ApplyDocumentImportResultDto applied = acceptAndApply(project, ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time.")));

		assertEquals(1, applied.updated(), applied.toString());
		assertEquals("Every tool comes back on time.", textOf(Goal.class, goal));
		assertEquals(Set.of("Handbook", DOCUMENT), queryGateway.getEntitySources(project.getName(),
				"Goal", goal).stream().map(l -> l.source().externalId()).collect(Collectors.toSet()));

		// the other document's next version finds it edited since
		ApplyDocumentImportResultDto handbook = acceptAndApply(project, ready(project, "Handbook",
				candidate("Goal", "Loans end on time", "Tools come back within a week.")));
		assertEquals(1, handbook.conflicts(), handbook.toString());
		assertTrue(handbook.candidates().get(0).applyMessage()
				.startsWith("Changed since the last import of this document; see issue "),
				"nobody edited it in Requel: " + handbook.candidates().get(0).applyMessage());
		assertEquals("Every tool comes back on time.", textOf(Goal.class, goal));
	}

	@Test
	void anItemThatAlreadySaysWhatTheDocumentSaysIsOnlyLinked() throws Exception {
		Project project = project("Same");
		Long goal = edit(project, "EditGoal",
				Map.of("name", "Loans end on time", "text", "Every tool comes back on time."));
		Integer version = version("goals", goal);
		ImportSessionDto session = ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time."));
		assertTrue(session.candidates().get(0).unchanged());

		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);

		assertEquals(1, applied.unchanged(), applied.toString());
		assertEquals("Already in the project with the same content, so it was linked and left as it"
				+ " is.", applied.candidates().get(0).applyMessage());
		assertEquals(version, version("goals", goal), "linking it isn't an edit of it");
		assertEquals(1, links(project));
		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT, candidate("Goal",
				"Loans end on time", "Every tool comes back within a week."))).updated(),
				"from now on it is the document's");
	}

	@Test
	void theItemTheReviewShowedIsTheOneUpdated() throws Exception {
		Project project = project("Shown");
		acceptAndApply(project, ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Tools come back.")));
		Long first = only(project, Goal.class).getId();
		edit(project, "EditGoal", Map.of("goalId", first, "name", "Returns are prompt"));
		Long second = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));

		ImportSessionDto session = ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time."));
		assertEquals(second, session.candidates().get(0).matchedEntityId());
		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);

		assertEquals(1, applied.updated(), applied.toString());
		assertEquals("Every tool comes back on time.", textOf(Goal.class, second));
		assertEquals("Tools come back.", textOf(Goal.class, first),
				"the one that came from this passage before was renamed since");
	}

	@Test
	void aMatchThatWasDeletedSinceIsCreated() throws Exception {
		Project project = project("Deleted");
		Long goal = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));
		ImportSessionDto session = ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time."));
		gateway.execute(new GatewayRequest("DeleteGoal",
				Map.of("projectName", project.getName(), "goalId", goal)));

		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);

		assertEquals(1, applied.created(), applied.toString());
		assertEquals("Every tool comes back on time.", only(project, Goal.class).getText());
	}

	// ---- use cases -----------------------------------------------------------------------------

	@Test
	void aUseCaseWrittenInRequelKeepsItsStepsAndTheirNotes() throws Exception {
		Project project = project("OwnSteps");
		Long useCase = edit(project, "EditUseCase", Map.of("name", "Borrow a tool", "text", "Ours",
				"primaryActorName", "Librarian", "steps", steps("checks the card", "hands it over")));
		Long step = read(UseCase.class, useCase, u -> u.getScenario().getSteps().get(0).getId());
		edit(project, "EditNote", Map.of("entityType", "Step", "entityId", step, "text", "Both sides"));

		ImportSessionDto session = ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows a tool.", "Member", "picks a tool", "records the loan"));
		ImportCandidateDto shown = session.candidates().get(0);
		assertTrue(shown.stepsKept(), "the review says so before the apply");
		assertEquals("This use case keeps its current steps, because they were written in Requel or"
				+ " came from another import. To use a proposed one, add it on the use case's own"
				+ " page.", shown.stepsNote());
		assertEquals(Map.of("primaryActor", "Librarian", "steps", List.of(
				Map.of("name", "checks the card"), Map.of("name", "hands it over"))),
				shown.matchedPayload(), "and shows the steps it has");

		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);

		assertEquals(1, applied.updated(), applied.toString());
		assertEquals(kept("they were written in Requel or came from another import"),
				applied.candidates().get(0).applyMessage());
		assertEquals("A member borrows a tool.", textOf(UseCase.class, useCase));
		assertEquals("Member", read(UseCase.class, useCase, u -> u.getPrimaryActor().getName()));
		assertEquals(List.of("checks the card", "hands it over"), stepNames(useCase));
		assertEquals(List.of("Both sides"), read(Step.class, step,
				s -> s.getAnnotations().stream().map(Annotation::getText).toList()));
		assertEquals(Set.of("UseCase"), linkedTypes(project, DOCUMENT),
				"its scenario didn't come from the document");

		// and a later version of the document still leaves them
		ApplyDocumentImportResultDto next = acceptAndApply(project, ready(project, DOCUMENT,
				useCaseCandidate("Borrow a tool", "A member borrows one tool.", "Member", "asks for it")));
		assertEquals(1, next.updated(), next.toString());
		assertEquals("A member borrows one tool.", textOf(UseCase.class, useCase));
		assertEquals(List.of("checks the card", "hands it over"), stepNames(useCase));
	}

	@Test
	void aUseCaseWithoutStepsGetsTheDocuments() throws Exception {
		Project project = project("NoSteps");
		Long useCase = edit(project, "EditUseCase", Map.of("name", "Borrow a tool",
				"text", "A member borrows a tool.", "primaryActorName", "Member"));
		ImportSessionDto session = ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows a tool.", "Member", "picks a tool", "records the loan"));
		assertFalse(session.candidates().get(0).stepsKept());
		assertFalse(session.candidates().get(0).unchanged(), "only the steps are new, but they are");

		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);

		assertEquals(1, applied.updated(), applied.toString());
		assertNull(applied.candidates().get(0).applyMessage());
		assertEquals(List.of("picks a tool", "records the loan"), stepNames(useCase));
		assertEquals(Set.of("UseCase", "Scenario"), linkedTypes(project, DOCUMENT));
	}

	@Test
	void stepsFromTheDocumentAreReplacedAndOnesEditedSinceAreAConflict() throws Exception {
		Project project = project("DocSteps");
		acceptAndApply(project, ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows a tool.", "Member", "picks a tool", "records the loan")));
		Long useCase = only(project, UseCase.class).getId();

		ImportSessionDto second = ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows a tool.", "Member", "asks for a tool", "records the loan"));
		assertFalse(second.candidates().get(0).stepsKept());
		assertEquals(List.of(Map.of("name", "picks a tool"), Map.of("name", "records the loan")),
				second.candidates().get(0).matchedPayload().get("steps"), "the review shows both");
		ApplyDocumentImportResultDto updated = acceptAndApply(project, second);
		assertEquals(1, updated.updated(), updated.toString());
		assertEquals(List.of("asks for a tool", "records the loan"), stepNames(useCase));

		// a step edited in Requel, and nothing else of the use case
		Long step = read(UseCase.class, useCase, u -> u.getScenario().getSteps().get(0).getId());
		edit(project, "EditScenarioStep", Map.of("stepId", step, "name", "asks the librarian"));
		ApplyDocumentImportResultDto conflict = acceptAndApply(project, ready(project, DOCUMENT,
				useCaseCandidate("Borrow a tool", "A member borrows one tool.", "Member", "takes it")));
		assertEquals(1, conflict.conflicts(), conflict.toString());
		assertTrue(conflict.candidates().get(0).applyMessage().contains("see issue"));
		assertEquals(List.of("asks the librarian", "records the loan"), stepNames(useCase));
		assertEquals("A member borrows a tool.", textOf(UseCase.class, useCase));

		// a version that names no steps and no actor has nothing to say about either
		ApplyDocumentImportResultDto textOnly = acceptAndApply(project, ready(project, DOCUMENT,
				candidate("UseCase", "Borrow a tool", "Members borrow tools.")));
		assertEquals(1, textOnly.updated(), textOnly.toString());
		assertEquals("Members borrow tools.", textOf(UseCase.class, useCase));
		assertEquals(List.of("asks the librarian", "records the loan"), stepNames(useCase));
		assertEquals("Member", read(UseCase.class, useCase, u -> u.getPrimaryActor().getName()));
	}

	@Test
	void stepsTheReviewDidNotShowStay() throws Exception {
		Project project = project("NotShown");
		ImportSessionDto first = ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows a tool.", "Member", "picks a tool"));
		// the reviewer renames it, so the next import finds no use case by the document's name
		decide(project, first, Map.of("name", "Take a tool home", "text", "A member borrows a tool.",
				"primaryActor", "Member", "steps", List.of(Map.of("name", "picks a tool"))));
		apply(project, first);
		Long useCase = only(project, UseCase.class).getId();

		ImportSessionDto second = ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows one tool.", "Member", "asks for a tool"));
		assertNull(second.candidates().get(0).matchedEntityId());
		ApplyDocumentImportResultDto applied = acceptAndApply(project, second);

		assertEquals(1, applied.updated(), applied.toString());
		assertEquals(List.of("picks a tool"), stepNames(useCase));
		assertEquals(kept("the review didn't show them"),
				applied.candidates().get(0).applyMessage());
	}

	@Test
	void whatHappenedToTheStepsIsStillSaidWhenALaterApplyLinksAGoal() throws Exception {
		Project project = project("LaterGoal");
		edit(project, "EditUseCase", Map.of("name", "Borrow a tool", "text", "Ours",
				"primaryActorName", "Member", "steps", steps("checks the card")));
		Map<String, Object> payload = payload("Borrow a tool", "A member borrows a tool.");
		payload.put("steps", List.of(Map.of("name", "picks a tool")));
		payload.put("goals", List.of("Loans end on time"));
		ImportSessionDto session = ready(project, DOCUMENT,
				new Candidate("UseCase", payload, "A member borrows a tool."),
				candidate("Goal", "Loans end on time", "Every tool comes back on time."),
				candidate("Goal", "Fees are fair", "Nobody decides this one, so the session stays."));
		Long useCase = session.candidates().get(0).id();
		decide(project, session, List.of(useCase), "ACCEPTED", null);
		applyKeepingRest(project, session);
		String kept = kept("they were written in Requel or came from another import");
		assertEquals(kept + " Not in the project, so not linked: goal Loans end on time.",
				applyMessage(project, session, useCase));

		decide(project, session, List.of(session.candidates().get(1).id()), "ACCEPTED", null);
		assertEquals(1, applyKeepingRest(project, session).created());

		assertEquals(kept, applyMessage(project, session, useCase));
		assertEquals(Set.of("Loans end on time"), read(UseCase.class, only(project, UseCase.class)
				.getId(), u -> u.getGoals().stream().map(Goal::getName).collect(Collectors.toSet())));
	}

	// ---- the document's own steps, when more than their wording would go -----------------------

	/** What a later version of the document says instead of "records the loan". */
	private static final Candidate NEXT = useCaseCandidate("Borrow a tool",
			"A member borrows one tool.", "Member", "picks a tool", "writes the loan down");

	private static final String CONFLICT_NOTE = "This use case or its steps were changed since the"
			+ " last import of this document, so nothing is replaced. If the document has a new"
			+ " wording, an issue gets it.";

	@Test
	void stepsStayWhenOneThatWouldGoHasANoteOrAnIssueByAPerson() throws Exception {
		for (String annotate : List.of("EditNote", "EditIssue")) {
			Project project = project(annotate);
			Long useCase = documentUseCase(project);
			Long step = stepId(useCase, 1);
			edit(project, annotate, Map.of("entityType", "Step", "entityId", step, "text",
					"Agreed with the board"));

			assertKept(project, useCase, "one that would go has a note or an issue");
			assertEquals(List.of("Agreed with the board"), annotationsOf(step));

			// one on a step that stays is in nobody's way
			ApplyDocumentImportResultDto stays = acceptAndApply(project, ready(project, DOCUMENT,
					useCaseCandidate("Borrow a tool", "Members borrow tools.", "Member",
							"records the loan")));
			assertEquals(1, stays.updated(), stays.toString());
			assertEquals(List.of("records the loan"), stepNames(useCase));
			assertEquals(List.of("Agreed with the board"), annotationsOf(step));
		}
	}

	@Test
	void anAssistantsIssueKeepsTheStepsOnlyOnceAPersonWorkedOnIt() throws Exception {
		Project untouched = project("Untouched");
		Long analyzed = documentUseCase(untouched);
		assistantsIssue(untouched, stepId(analyzed, 1));
		ImportSessionDto session = ready(untouched, DOCUMENT, NEXT);
		assertFalse(session.candidates().get(0).stepsKept());
		assertEquals("The proposed steps replace the current ones.",
				session.candidates().get(0).stepsNote());
		assertEquals(1, acceptAndApply(untouched, session).updated());
		assertEquals(List.of("picks a tool", "writes the loan down"), stepNames(analyzed));

		Project discussed = project("Discussed");
		Long useCase = documentUseCase(discussed);
		Long issue = assistantsIssue(discussed, stepId(useCase, 1));
		edit(discussed, "EditPosition", Map.of("issueId", issue, "text", "Ask the librarian"));
		assertKept(discussed, useCase, "one that would go has a note or an issue");
	}

	@Test
	void aStepMadeIntoAScenarioKeepsTheSteps() throws Exception {
		Project project = project("Nested");
		Long useCase = documentUseCase(project);
		Long nested = edit(project, "ConvertStepToScenario", Map.of("stepId", stepId(useCase, 1)));
		edit(project, "EditScenario", Map.of("scenarioId", nested, "steps",
				steps("looks the member up", "prints the due date")));

		assertKept(project, useCase, "one of them has steps of its own");
		// a proposed step of the same name can't stand for it either
		ApplyDocumentImportResultDto sameName = acceptAndApply(project, ready(project, DOCUMENT,
				useCaseCandidate("Borrow a tool", "Members borrow tools.", "Member", "picks a tool",
						"records the loan", "says goodbye")));
		assertEquals(1, sameName.updated(), sameName.toString());
		assertEquals(List.of("picks a tool", "records the loan"), stepNames(useCase));
		assertEquals(List.of("looks the member up", "prints the due date"), read(Scenario.class,
				nested, s -> s.getSteps().stream().map(Step::getName).toList()));
	}

	@Test
	void aStepWhoseActorOrTypeWasChangedIsAConflict() throws Exception {
		for (Map<String, Object> change : List.<Map<String, Object>>of(Map.of("actorRole", "SYSTEM"),
				Map.of("actorName", "Member"), Map.of("scenarioTypeName", "Optional"))) {
			Project project = project("Who");
			Long useCase = documentUseCase(project);
			Map<String, Object> step = new HashMap<>(change);
			step.put("stepId", stepId(useCase, 1));
			edit(project, "EditScenarioStep", step);

			ImportSessionDto session = ready(project, DOCUMENT, NEXT);
			assertEquals(CONFLICT_NOTE, session.candidates().get(0).stepsNote(), change.toString());
			ApplyDocumentImportResultDto applied = acceptAndApply(project, session);
			assertEquals(1, applied.conflicts(), change + ": " + applied);
			assertEquals(List.of("picks a tool", "records the loan"), stepNames(useCase));
			assertEquals("A member borrows a tool.", textOf(UseCase.class, useCase));
		}
	}

	@Test
	void anEditedUseCaseIsAConflictAlsoWhenItsStepsWouldStay() throws Exception {
		Project project = project("EditedAndNoted");
		Long useCase = documentUseCase(project);
		Long step = stepId(useCase, 1);
		edit(project, "EditNote", Map.of("entityType", "Step", "entityId", step, "text",
				"Agreed with the board"));
		edit(project, "EditUseCase", Map.of("useCaseId", useCase, "name", "Borrow a tool", "text",
				"Ours"));

		// the same passage, read into other steps: nothing is written, and there is no new wording
		Candidate reread = useCaseCandidate("Borrow a tool", "A member borrows a tool.", "Member",
				"picks a tool", "writes the loan down");
		ImportSessionDto same = ready(project, DOCUMENT, new Candidate("UseCase", reread.payload,
				"A member borrows a tool. picks a tool; records the loan"));
		assertTrue(same.candidates().get(0).unchanged());
		assertEquals(CONFLICT_NOTE, same.candidates().get(0).stepsNote());
		ApplyDocumentImportResultDto unchanged = acceptAndApply(project, same);
		assertEquals(1, unchanged.unchanged(), unchanged.toString());
		assertEquals(0, annotationsOfUseCase(useCase), "no issue");

		ImportSessionDto session = ready(project, DOCUMENT, NEXT);
		assertEquals(CONFLICT_NOTE, session.candidates().get(0).stepsNote());
		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);
		assertEquals(1, applied.conflicts(), applied.toString());
		assertEquals(1, annotationsOfUseCase(useCase), "the issue with the new wording");
		assertEquals("Ours", textOf(UseCase.class, useCase));
		assertEquals(List.of("picks a tool", "records the loan"), stepNames(useCase));
		assertEquals(List.of("Agreed with the board"), annotationsOf(step));
	}

	@Test
	void stepsRecordedBeforeTheirActorsWereAreComparedByTheirWording() throws Exception {
		Project project = project("Before");
		Long useCase = documentUseCase(project);
		recordAsBefore(project, useCase);
		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT, NEXT)).updated(),
				"nobody edited it, so it is no conflict");

		// who does a step can't be told for such a link, and the review doesn't claim it can
		recordAsBefore(project, useCase);
		edit(project, "EditScenarioStep", Map.of("stepId", stepId(useCase, 1), "actorRole", "SYSTEM"));
		ImportSessionDto session = ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"Members borrow tools.", "Member", "picks a tool"));
		assertEquals("The proposed steps replace the current ones.",
				session.candidates().get(0).stepsNote());
		assertEquals(1, acceptAndApply(project, session).updated());
		assertEquals(List.of("picks a tool"), stepNames(useCase));

		// that import recorded the steps with who does them
		edit(project, "EditScenarioStep", Map.of("stepId", stepId(useCase, 0), "actorRole", "SYSTEM"));
		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT, NEXT)).conflicts());

		// and a changed wording always counted
		recordAsBefore(project, useCase);
		edit(project, "EditScenarioStep", Map.of("stepId", stepId(useCase, 0), "name", "takes a tool"));
		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT, NEXT)).conflicts());
	}

	@Test
	void stepsThatAnotherUseCaseOrScenarioUsesStay() throws Exception {
		Project project = project("SharedByUseCase");
		Long useCase = documentUseCase(project);
		Long scenario = read(UseCase.class, useCase, u -> u.getScenario().getId());
		Long other = edit(project, "EditUseCase", Map.of("name", "Lend a tool", "text", "Ours",
				"primaryActorName", "Librarian"));
		edit(project, "SetPrimaryScenarioOnUseCase", Map.of("useCaseId", other, "scenarioId", scenario));
		assertKept(project, useCase, "another use case or scenario uses them too");
		assertEquals(List.of("picks a tool", "records the loan"), stepNames(other));

		project = project("SharedByScenario");
		useCase = documentUseCase(project);
		edit(project, "EditScenario", Map.of("name", "A day at the desk", "scenarioTypeName", "Primary",
				"steps", List.of(Map.of("stepId", read(UseCase.class, useCase,
						u -> u.getScenario().getId()), "isScenario", true))));
		assertKept(project, useCase, "another use case or scenario uses them too");
	}

	@Test
	void aUseCaseThatTookTheNameOfARenamedOneIsUpdatedEveryTime() throws Exception {
		Project project = project("TookTheName");
		Long renamed = documentUseCase(project);
		edit(project, "EditUseCase", Map.of("useCaseId", renamed, "name", "Lend a tool"));
		Long useCase = edit(project, "EditUseCase", Map.of("name", "Borrow a tool", "text", "Ours",
				"primaryActorName", "Member"));

		ApplyDocumentImportResultDto first = acceptAndApply(project, ready(project, DOCUMENT,
				useCaseCandidate("Borrow a tool", "A member borrows one tool.", "Member",
						"shows the card")));
		assertEquals(1, first.updated(), first.toString());
		assertEquals(List.of("shows the card"), stepNames(useCase));
		ApplyDocumentImportResultDto second = acceptAndApply(project, ready(project, DOCUMENT,
				useCaseCandidate("Borrow a tool", "Members borrow tools.", "Member", "asks for it")));
		assertEquals(1, second.updated(), second.toString());
		assertEquals(List.of("asks for it"), stepNames(useCase));
		assertEquals(List.of("picks a tool", "records the loan"), stepNames(renamed));
	}

	@Test
	void stepsWrittenWhereTheDocumentGaveNoneAreAConflict() throws Exception {
		Project project = project("GaveNone");
		acceptAndApply(project, ready(project, DOCUMENT,
				candidate("UseCase", "Borrow a tool", "A member borrows a tool.")));
		Long useCase = only(project, UseCase.class).getId();
		edit(project, "EditScenario", Map.of("scenarioId", read(UseCase.class, useCase,
				u -> u.getScenario().getId()), "steps", steps("checks the card")));

		ApplyDocumentImportResultDto applied = acceptAndApply(project, ready(project, DOCUMENT, NEXT));

		assertEquals(1, applied.conflicts(), applied.toString());
		assertEquals(List.of("checks the card"), stepNames(useCase));
	}

	@Test
	void aRestoredProjectIsUpdatedLikeTheOriginal() throws Exception {
		Project project = project("Original");
		Map<String, Object> payload = payload("Borrow a tool", "A member borrows a tool.");
		payload.put("steps", List.of(Map.of("name", "picks a tool", "actorRole", "PRIMARY_ACTOR"),
				Map.of("name", "records the loan", "actorRole", "SYSTEM")));
		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT,
				new Candidate("UseCase", payload, "Who does what"))).created());
		authenticate("admin");
		Long baseline = edit(project, "CreateBaseline", Map.of("name", "one"));
		edit(project, "RestoreBaseline", Map.of("baselineId", baseline, "newName",
				project.getName() + " copy"));
		Project copy = getProjectRepository().findProjectByName(project.getName() + " copy");

		ApplyDocumentImportResultDto applied = acceptAndApply(copy, ready(copy, DOCUMENT, NEXT));

		assertEquals(1, applied.updated(), applied.toString());
		assertEquals(List.of("picks a tool", "writes the loan down"),
				stepNames(only(copy, UseCase.class).getId()));
	}

	/** The use case "Borrow a tool" with two steps, as an import of the document creates it. */
	private Long documentUseCase(Project project) throws Exception {
		acceptAndApply(project, ready(project, DOCUMENT, useCaseCandidate("Borrow a tool",
				"A member borrows a tool.", "Member", "picks a tool", "records the loan")));
		return only(project, UseCase.class).getId();
	}

	/** The next version updates the use case and leaves its steps, and says why, twice. */
	private void assertKept(Project project, Long useCase, String because) throws Exception {
		ImportSessionDto session = ready(project, DOCUMENT, NEXT);
		ImportCandidateDto shown = session.candidates().stream()
				.filter(c -> useCase.equals(c.matchedEntityId())).findFirst().orElseThrow();
		assertTrue(shown.stepsKept());
		assertEquals("This use case keeps its current steps, because " + because
				+ ". To use a proposed one, add it on the use case's own page.", shown.stepsNote());
		ApplyDocumentImportResultDto applied = acceptAndApply(project, session);
		assertEquals(1, applied.updated(), applied.toString());
		assertEquals(kept(because), applied.candidates().get(0).applyMessage());
		assertEquals("A member borrows one tool.", textOf(UseCase.class, useCase));
		assertEquals(List.of("picks a tool", "records the loan"), stepNames(useCase));
	}

	private static String kept(String because) {
		return "It kept its own steps, because " + because + ". The proposed ones weren't applied.";
	}

	/** An issue the assistant raised on a step, as an analysis does. */
	private Long assistantsIssue(Project project, Long step) {
		return inTransaction(() -> {
			try {
				EditIssueCommand command = getAnnotationCommandFactory().newEditIssueCommand();
				command.setEditedBy(getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME));
				command.setGroupingObject(getProjectRepository().findById(Project.class,
						project.getId()));
				command.setAnnotatable(getProjectRepository().findById(Step.class, step));
				command.setText("\"loan\" isn't in the glossary");
				return getCommandHandler().execute(command).getIssue().getId();
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	private List<String> annotationsOf(Long step) {
		return read(Step.class, step,
				s -> s.getAnnotations().stream().map(Annotation::getText).toList());
	}

	private int annotationsOfUseCase(Long useCase) {
		return read(UseCase.class, useCase, u -> u.getAnnotations().size());
	}

	private Long stepId(Long useCase, int index) {
		return read(UseCase.class, useCase, u -> u.getScenario().getSteps().get(index).getId());
	}

	/** Records the primary scenario as a release before #718 did: the wording of its steps only. */
	private void recordAsBefore(Project project, Long useCase) {
		String fingerprint = read(UseCase.class, useCase, u -> {
			StringBuilder recorded = new StringBuilder(TargetFingerprint.of(u.getScenario()));
			for (Step step : u.getScenario().getSteps()) {
				recorded.append('\1').append("step").append('\0')
						.append(TargetFingerprint.of(step.getName(), step.getText()));
			}
			try {
				return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
						.digest(recorded.toString().getBytes(StandardCharsets.UTF_8)));
			} catch (NoSuchAlgorithmException e) {
				throw new IllegalStateException(e);
			}
		});
		assertEquals(1, jdbc.update("update entity_source_links set entity_fingerprint = ?"
				+ " where project_id = ? and target_type = 'Scenario' and target_id = ?", fingerprint,
				project.getId(), read(UseCase.class, useCase, u -> u.getScenario().getId())));
	}

	// ---- nothing left behind -------------------------------------------------------------------

	@Test
	void anUpdateThatFailsLeavesNoLinkAndNoSource() throws Exception {
		Project project = project("Failed");
		Long goal = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));
		edit(project, "EditGoal", Map.of("name", "Fees are fair", "text", "Ours too"));
		ImportSessionDto session = ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time."));
		// renamed to another goal's name: the link is made, and then the edit is refused the name
		decide(project, session, Map.of("name", "Fees are fair", "text", "Every tool comes back."));

		ApplyDocumentImportResultDto applied = applyKeepingRest(project, session);

		assertEquals(1, applied.failed(), applied.toString());
		assertEquals("The name conflicts with an existing Goal",
				applied.candidates().get(0).applyMessage(), "the edit failed, not the link");
		assertEquals(0, links(project));
		assertEquals(0, sources(project));
		assertEquals("Ours", textOf(Goal.class, goal));

		// with its name corrected, the same candidate applies
		decide(project, session, Map.of("name", "Loans end on time", "text", "Every tool comes back."));
		assertEquals(1, applyKeepingRest(project, session).updated());
		assertEquals(1, links(project));
	}

	@Test
	void anUpdateThatIsRefusedLeavesNoLinkAndNoSource() throws Exception {
		Project project = project("Refused");
		addStakeholder(project, noGoals, keys(Project.class, Actor.class));
		Long goal = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));
		// may record the document as a source, and not link or edit a goal
		authenticate(noGoals);
		ApplyDocumentImportResultDto applied = acceptAndApply(project, ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time.")));

		assertEquals(1, applied.refused(), applied.toString());
		assertEquals(0, links(project));
		assertEquals(0, sources(project));
		assertEquals("Ours", textOf(Goal.class, goal));
	}

	@Test
	void aUserWhoMayNotEditTheProjectIsRefusedAndLeavesNothing() throws Exception {
		Project project = project("NoProject");
		Long goal = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));
		ImportSessionDto session = ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time."));
		decide(project, session, null);
		addStakeholder(project, noGoals, keys(Goal.class));
		authenticate(noGoals);

		GatewayException refused = assertThrows(GatewayException.class, () -> apply(project, session));
		assertEquals(GatewayException.Kind.UNAUTHORIZED, refused.getKind(), refused.getMessage());

		assertEquals(0, links(project));
		assertEquals(0, sources(project));
		assertEquals("Ours", textOf(Goal.class, goal));
	}

	// ---- a later import ------------------------------------------------------------------------

	@Test
	void aLaterImportTreatsTheItemLikeAnyOtherFromTheDocument() throws Exception {
		Project project = project("Later");
		Long goal = edit(project, "EditGoal", Map.of("name", "Loans end on time", "text", "Ours"));
		acceptAndApply(project, ready(project, DOCUMENT,
				candidate("Goal", "Loans end on time", "Every tool comes back on time.")));

		// the same passage, in the AI's other words
		Candidate reworded = new Candidate("Goal", payload("Loans end on time", "Tools return."),
				"Every tool comes back on time.");
		ImportSessionDto same = ready(project, DOCUMENT, reworded);
		assertTrue(same.candidates().get(0).unchanged());
		assertEquals(1, acceptAndApply(project, same).unchanged());
		assertEquals("Every tool comes back on time.", textOf(Goal.class, goal));

		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT, candidate("Goal",
				"Loans end on time", "Every tool comes back in two weeks."))).updated());
		assertEquals("Every tool comes back in two weeks.", textOf(Goal.class, goal));

		edit(project, "EditGoal", Map.of("goalId", goal, "text", "Ours again"));
		assertEquals(1, acceptAndApply(project, ready(project, DOCUMENT, candidate("Goal",
				"Loans end on time", "Every tool comes back in ten days."))).conflicts());
		assertEquals("Ours again", textOf(Goal.class, goal));
		assertEquals(1, links(project));
	}

	// ---- helpers -------------------------------------------------------------------------------

	/** A candidate as the extraction would give it, and the document's words it came from. */
	private record Candidate(String type, Map<String, Object> payload, String passage) {
	}

	private static Candidate candidate(String type, String name, String text) {
		return new Candidate(type, payload(name, text), text);
	}

	private static Candidate useCaseCandidate(String name, String text, String actor,
			String... stepNames) {
		Map<String, Object> payload = payload(name, text);
		payload.put("primaryActor", actor);
		payload.put("steps", Arrays.stream(stepNames).map(s -> Map.of("name", s)).toList());
		return new Candidate("UseCase", payload, text + " " + String.join("; ", stepNames));
	}

	private static Map<String, Object> payload(String name, String text) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("name", name);
		payload.put("text", text);
		return payload;
	}

	private static List<Map<String, Object>> steps(String... names) {
		return Arrays.stream(names)
				.map(n -> Map.<String, Object>of("name", n, "isScenario", false)).toList();
	}

	/** A session as the extraction leaves it: each candidate matched by type and name. */
	private ImportSessionDto ready(Project project, String title, Candidate... candidates)
			throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		String text = Arrays.stream(candidates).map(Candidate::passage)
				.collect(Collectors.joining("\n"));
		DocumentImportSession session = store.create(project.getId(), ImportMode.EXTRACT, title,
				"library.md", DocumentImportService.TEXT_MARKDOWN, text, admin);
		List<CandidateSpec> specs = new ArrayList<>();
		for (Candidate c : candidates) {
			String name = (String) c.payload.get("name");
			Long match = inTransaction(() -> {
				ProjectOrDomainEntity entity = DocumentImportService.byName(getProjectRepository()
						.findById(Project.class, project.getId()), c.type, name);
				return entity == null ? null : entity.getId();
			});
			specs.add(new CandidateSpec(c.type, objectMapper.writeValueAsString(c.payload),
					DocumentImportTarget.fragment(c.type, name), c.passage, match));
		}
		store.ready(session.getId(), specs, null);
		return queryGateway.getImportSession(project.getName(), session.getId());
	}

	private ApplyDocumentImportResultDto acceptAndApply(Project project, ImportSessionDto session)
			throws Exception {
		decide(project, session, session.candidates().stream().map(ImportCandidateDto::id).toList(),
				"ACCEPTED", null);
		return apply(project, session);
	}

	/** Include the session's only candidate, edited. */
	private void decide(Project project, ImportSessionDto session, Map<String, Object> edited)
			throws Exception {
		decide(project, session, List.of(session.candidates().get(0).id()), "ACCEPTED", edited);
	}

	private void decide(Project project, ImportSessionDto session, List<Long> ids, String decision,
			Map<String, Object> edited) throws Exception {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sessionId", session.id());
		input.put("candidateIds", ids);
		input.put("decision", decision);
		input.put("editedPayload", edited);
		gateway.execute(new GatewayRequest("DecideImportCandidates", input));
	}

	private ApplyDocumentImportResultDto apply(Project project, ImportSessionDto session)
			throws Exception {
		return (ApplyDocumentImportResultDto) gateway.execute(new GatewayRequest(
				"ApplyDocumentImport", Map.of("projectName", project.getName(), "sessionId",
						session.id()))).result();
	}

	private ApplyDocumentImportResultDto applyKeepingRest(Project project, ImportSessionDto session)
			throws Exception {
		return (ApplyDocumentImportResultDto) gateway.execute(new GatewayRequest(
				"ApplyDocumentImport", Map.of("projectName", project.getName(), "sessionId",
						session.id(), "keepRemaining", true))).result();
	}

	private String applyMessage(Project project, ImportSessionDto session, Long candidateId)
			throws Exception {
		return queryGateway.getImportSession(project.getName(), session.id()).candidates().stream()
				.filter(c -> candidateId.equals(c.id())).findFirst().orElseThrow().applyMessage();
	}

	/** Runs an edit command as the editor, and returns the id of what it wrote. */
	private Long edit(Project project, String command, Map<String, Object> fields) throws Exception {
		Map<String, Object> input = new HashMap<>(fields);
		input.put("projectName", project.getName());
		Object result = gateway.execute(new GatewayRequest(command, input)).result();
		return objectMapper.findAndRegisterModules().valueToTree(result).path("id").asLong();
	}

	private <E extends ProjectOrDomainEntity> E only(Project project, Class<E> type) {
		return inTransaction(() -> {
			List<? extends ProjectOrDomainEntity> all = DocumentImportService.entitiesOf(
					getProjectRepository().findById(Project.class, project.getId()),
					type.getSimpleName());
			assertEquals(1, all.size(), type.getSimpleName());
			return type.cast(all.get(0));
		});
	}

	private int entities(Project project, String type) {
		return inTransaction(() -> DocumentImportService.entitiesOf(getProjectRepository()
				.findById(Project.class, project.getId()), type).size());
	}

	private <E, T> T read(Class<E> type, Long id, java.util.function.Function<E, T> field) {
		return inTransaction(() -> field.apply(getProjectRepository().findById(type, id)));
	}

	private <E extends com.rreganjr.requel.project.TextEntity> String textOf(Class<E> type, Long id) {
		return read(type, id, com.rreganjr.requel.project.TextEntity::getText);
	}

	private List<String> stepNames(Long useCaseId) {
		return read(UseCase.class, useCaseId,
				u -> u.getScenario().getSteps().stream().map(Step::getName).toList());
	}

	private Set<String> linkedTypes(Project project, String title) throws Exception {
		assertNotNull(queryGateway.getSource(project.getName(), "document", title), title);
		return queryGateway.findEntitiesBySource(project.getName(), "document", title, null).links()
				.stream().map(EntitySourceLinkDto::entityType).collect(Collectors.toSet());
	}

	private int links(Project project) {
		return count("entity_source_links", project);
	}

	private int sources(Project project) {
		return count("external_sources", project);
	}

	private int count(String table, Project project) {
		return jdbc.queryForObject("select count(*) from " + table + " where project_id = ?",
				Integer.class, project.getId());
	}

	private Integer version(String table, Long id) {
		return jdbc.queryForObject("select version from " + table + " where id = ?", Integer.class,
				id);
	}

	private <T> T inTransaction(java.util.function.Supplier<T> work) {
		return new TransactionTemplate(transactionManager).execute(status -> work.get());
	}

	private Project project(String prefix) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(prefix + " import update " + System.nanoTime());
		command.setText("document import update test project");
		command.setOrganizationName("ImportTestOrg-" + System.nanoTime());
		Project project = getCommandHandler().execute(command).getProject();
		Set<String> permissions = new HashSet<>(keys(Project.class, Goal.class, Actor.class,
				UseCase.class, Scenario.class, GlossaryTerm.class, Story.class, Annotation.class));
		permissions.add(StakeholderPermissionImpl.generatePermissionKey(Goal.class,
				StakeholderPermissionType.Delete));
		addStakeholder(project, editor, permissions);
		authenticate(editor);
		return project;
	}

	private void authenticate(String username) {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken(username, null, List.of()));
	}

	private void createUser(String username) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy(admin);
		cmd.setUsername(username);
		cmd.setPassword("pw");
		cmd.setRepassword("pw");
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("ImportTestOrg");
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
	}

	private void addStakeholder(Project project, String username, Set<String> permissionKeys)
			throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditUserStakeholderCommand cmd = getProjectCommandFactory().newEditUserStakeholderCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setUsername(username);
		cmd.setStakeholderPermissions(permissionKeys);
		getCommandHandler().execute(cmd);
	}

	/** Edit on each type. */
	private static Set<String> keys(Class<?>... entityTypes) {
		return Arrays.stream(entityTypes).map(c -> StakeholderPermissionImpl
				.generatePermissionKey(c, StakeholderPermissionType.Edit)).collect(Collectors.toSet());
	}
}
