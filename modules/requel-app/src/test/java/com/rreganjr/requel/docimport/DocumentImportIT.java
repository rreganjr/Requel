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
package com.rreganjr.requel.docimport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.assistant.core.AssistantRunWorker;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.mcp.McpReadService;
import com.rreganjr.requel.mcp.McpWriteService;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectAssistantSettingsStore;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.EntitySourceLinkDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.api.dto.StartDocumentImportInput;
import com.rreganjr.requel.service.command.ApiCommandFactory;
import com.rreganjr.requel.service.docimport.DocumentImportService;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #503: importing requirements from a text or Markdown document, end to end on H2 with a fake
 * CLI provider standing in for the model: start, extraction on the run worker, review, apply
 * through UpsertFromSource, re-import, and the refusals.
 */
@EnabledOnOs({ OS.LINUX, OS.MAC })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestPropertySource(properties = {
		"requel.ai.enabled=true",
		"requel.ai.provider=cli",
		"requel.ai.model=claude-cli",
		"spring.ai.model.chat=none",
		"requel.ai.cli.output-format=claude-json",
		"requel.ai.cli.timeout=30s",
		"requel.import.max-text-chars=5000",
		"requel.import.max-upload-bytes=8000" })
public class DocumentImportIT extends AbstractIntegrationTestCase {

	private static final Path FAKE_CLI_DIR = createFakeCli();

	private static final String DOCUMENT = """
			# Tool library

			Members borrow tools for up to two weeks. Every tool must come back on time.

			## Borrowing
			A member picks a tool from the shelf; the system records the loan and its due date.

			The librarian keeps the tools in good repair.
			""";

	@DynamicPropertySource
	static void cliCommand(DynamicPropertyRegistry registry) {
		registry.add("requel.ai.cli.command", () -> FAKE_CLI_DIR.resolve("fake-claude").toString());
	}

	@Autowired
	private CommandGateway gateway;
	@Autowired
	private QueryGateway queryGateway;
	@Autowired
	private AssistantRunWorker assistantRunWorker;
	@Autowired
	private DocumentImportStore store;
	@Autowired
	private ProjectAssistantSettingsStore settingsStore;
	@Autowired
	private ApiCommandFactory apiCommandFactory;
	@Autowired
	private McpWriteService mcpWriteService;
	@Autowired
	private McpReadService mcpReadService;
	@Autowired
	private PlatformTransactionManager transactionManager;
	@Autowired
	private DocumentImportService documentImportService;
	@Autowired
	private CommandHandler commandHandler;
	@Autowired
	private com.rreganjr.requel.service.docimport.DocumentImportQueryController queryController;
	@Autowired
	private ImportCandidateApplicator candidateApplicator;
	@Autowired
	private com.rreganjr.requel.service.docimport.ImportAvailabilityController serverAvailability;
	@Autowired
	private org.springframework.jdbc.core.JdbcTemplate jdbc;

	private final ObjectMapper objectMapper = new ObjectMapper();
	private String editor;
	private String noGoals;

	@BeforeAll
	void users() throws Exception {
		initializeBaselineData();
		long ts = System.currentTimeMillis();
		editor = "import-editor-" + ts;
		createUser(editor);
		noGoals = "import-no-goals-" + ts;
		createUser(noGoals);
	}

	@AfterEach
	void reset() throws IOException {
		SecurityContextHolder.clearContext();
		Files.deleteIfExists(FAKE_CLI_DIR.resolve("prompt"));
	}

	// ---- the round trip ------------------------------------------------------------------------

	@Test
	void aMarkdownDocumentYieldsCandidatesAndApplyingCreatesThemLinkedToTheDocument() throws Exception {
		Project project = project("Import");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));

		ImportSessionDto session = extract(project, "Tool library");

		assertEquals("READY", session.status(), session.errorSummary());
		assertEquals(List.of("Goal", "Goal", "Actor", "UseCase", "GlossaryTerm"),
				session.candidates().stream().map(ImportCandidateDto::entityType).toList());
		assertTrue(session.candidates().get(0).excerptFound(), "the excerpt is in the document");
		assertFalse(byName(session, "Loan").excerptFound(), "this one's excerpt is invented");
		assertTrue(prompt().contains("REQUIREMENTS_EXTRACT") && prompt().contains("two weeks"),
				"the document went to the provider");

		decide(project, session, ids(session), "ACCEPTED", null);
		ApplyDocumentImportResultDto applied = apply(project, session);

		assertEquals(5, applied.created(), applied.toString());
		assertFalse(applied.sessionKept());
		assertTrue(store.find(session.id()).isEmpty(), "an applied session is deleted");
		UseCase borrow = inTransaction(() -> useCase(project, "Borrow a tool"));
		assertNotNull(borrow);
		assertEquals(List.of("picks a tool from the shelf", "records the loan and its due date"),
				inTransaction(() -> useCase(project, "Borrow a tool").getScenario().getSteps()
						.stream().map(s -> s.getName()).toList()));
		assertEquals(Set.of("Loans end on time"), inTransaction(() -> useCase(project,
				"Borrow a tool").getGoals().stream().map(Goal::getName).collect(Collectors.toSet())),
				"the goal the use case serves is linked");
		List<EntitySourceLinkDto> links = queryGateway.findEntitiesBySource(project.getName(),
				"document", "Tool library", null).links();
		assertEquals(Set.of("Goal", "Actor", "UseCase", "Scenario", "GlossaryTerm"),
				links.stream().map(EntitySourceLinkDto::entityType).collect(Collectors.toSet()));
		assertEquals(6, links.size(), "two goals, an actor, a use case and its scenario, a term");
	}

	@Test
	void decisionsAndEditsSurviveAReloadAndRejectedCandidatesCreateNothing() throws Exception {
		Project project = project("Decide");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Decisions");
		ImportCandidateDto goal = byName(session, "Loans end on time");
		ImportCandidateDto term = byName(session, "Loan");

		decide(project, session, List.of(goal.id()), "ACCEPTED",
				Map.of("name", "Loans end on schedule", "text", "Tools are back by the due date."));
		decide(project, session, List.of(term.id()), "REJECTED", null);

		ImportSessionDto reloaded = queryGateway.getImportSession(project.getName(), session.id());
		assertEquals("ACCEPTED", byId(reloaded, goal.id()).decision());
		assertEquals("Loans end on schedule", byId(reloaded, goal.id()).editedPayload().get("name"));
		assertEquals("REJECTED", byId(reloaded, term.id()).decision());
		assertEquals(1, reloaded.accepted());
		assertEquals(1, reloaded.rejected());

		ApplyDocumentImportResultDto applied = apply(project, session);
		assertEquals(1, applied.created());
		assertNotNull(inTransaction(() -> goal(project, "Loans end on schedule")),
				"the edit is what is applied");
		assertNull(inTransaction(() -> goal(project, "Loans end on time")));
		assertTrue(inTransaction(() -> getProjectRepository().findById(Project.class,
				project.getId()).getGlossaryTerms().isEmpty()), "the rejected term isn't created");
	}

	// ---- #619: applying some and keeping the rest ---------------------------------------------------

	@Test
	void applyingSomeWithKeepRemainingKeepsTheRestAndALaterApplyDoesNotRepeatThem() throws Exception {
		Project project = project("Subset");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Subset");
		Long goalCandidate = byName(session, "Loans end on time").id();
		decide(project, session, List.of(goalCandidate, byName(session, "Member").id()), "ACCEPTED",
				null);
		decide(project, session, List.of(byName(session, "Loan").id()), "REJECTED", null);

		ApplyDocumentImportResultDto first = applyKeepingRest(project, session);

		assertEquals(2, first.created(), first.toString());
		assertTrue(first.sessionKept());
		assertEquals(2, first.remaining(), "the other goal and the use case");
		ImportSessionDto kept = queryGateway.getImportSession(project.getName(), session.id());
		assertEquals("READY", kept.status(), "there is still something to review");
		assertEquals(2, kept.applied(), kept.toString());
		assertEquals(0, kept.accepted(), kept.toString());
		assertEquals(2, kept.pending(), kept.toString());
		assertEquals(1, kept.rejected(), kept.toString());
		assertEquals(0, kept.unresolved(), kept.toString());
		assertEquals("APPLIED", byId(kept, goalCandidate).decision());
		assertEquals("CREATED", byId(kept, goalCandidate).applyStatus());

		// an applied one is final, and nobody else can set it
		assertThrows(GatewayException.class,
				() -> decide(project, kept, List.of(goalCandidate), "REJECTED", null));
		assertThrows(GatewayException.class, () -> decide(project, kept,
				List.of(byName(kept, "Borrow a tool").id()), "APPLIED", null));

		decide(project, kept, List.of(byName(kept, "Tools stay in good repair").id(),
				byName(kept, "Borrow a tool").id()), "ACCEPTED", null);
		ApplyDocumentImportResultDto second = applyKeepingRest(project, kept);

		assertEquals(2, second.created(), second.toString());
		assertEquals(2, second.candidates().size(), "only the ones accepted since");
		assertFalse(second.sessionKept(), "a rejected candidate doesn't hold the session");
		assertEquals(0, second.remaining());
		assertTrue(store.find(session.id()).isEmpty());
		assertEquals(2, inTransaction(() -> getProjectRepository().findById(Project.class,
				project.getId()).getGoals().size()), "no goal twice");
		assertEquals(Set.of("Loans end on time"), inTransaction(() -> useCase(project,
				"Borrow a tool").getGoals().stream().map(Goal::getName).collect(Collectors.toSet())),
				"linked to the goal the first apply created");
	}

	@Test
	void aUseCaseAppliedBeforeTheGoalItServesIsLinkedWhenTheGoalIsApplied() throws Exception {
		Project project = project("SubsetLink");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Links later");
		Long useCase = byName(session, "Borrow a tool").id();
		decide(project, session, List.of(useCase), "ACCEPTED", null);
		applyKeepingRest(project, session);
		ImportSessionDto kept = queryGateway.getImportSession(project.getName(), session.id());
		assertEquals("Not in the project, so not linked: goal Loans end on time.",
				byId(kept, useCase).applyMessage());

		decide(project, kept, List.of(byName(kept, "Loans end on time").id()), "ACCEPTED", null);
		ApplyDocumentImportResultDto second = applyKeepingRest(project, kept);

		assertEquals(1, second.created(), second.toString());
		assertEquals(Set.of("Loans end on time"), inTransaction(() -> useCase(project,
				"Borrow a tool").getGoals().stream().map(Goal::getName).collect(Collectors.toSet())));
		assertNull(byId(queryGateway.getImportSession(project.getName(), session.id()), useCase)
				.applyMessage(), "nothing is missing any more");
	}

	@Test
	void aCandidateAppliedWithoutTheFlagCountsAsAppliedWhateverItsDecision() throws Exception {
		Project project = project("SubsetMixed");
		addStakeholder(project, noGoals, keys(StakeholderPermissionType.Edit, Project.class,
				Actor.class, UseCase.class, Scenario.class, GlossaryTerm.class, Story.class));
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Mixed", noGoals);
		decide(project, session, List.of(byName(session, "Member").id()), "ACCEPTED", null);
		// as an apply without the flag leaves it in a session kept for a conflict
		inTransaction(() -> {
			store.recordApply(byName(session, "Member").id(), "CREATED", null, 1L);
			return null;
		});
		decide(project, session, List.of(byName(session, "Member").id()), "PENDING", null);

		ImportSessionDto read = queryGateway.getImportSession(project.getName(), session.id());

		assertEquals(1, read.applied(), read.toString());
		assertEquals(4, read.pending(), read.toString());
	}

	@Test
	void withoutKeepRemainingAnApplyStillDeletesTheSessionWithCandidatesPending() throws Exception {
		Project project = project("SubsetOld");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Subset, old way");
		decide(project, session, List.of(byName(session, "Member").id()), "ACCEPTED", null);

		ApplyDocumentImportResultDto applied = apply(project, session);

		assertEquals(1, applied.created(), applied.toString());
		assertFalse(applied.sessionKept());
		assertEquals(0, applied.remaining());
		assertTrue(store.find(session.id()).isEmpty());
	}

	@Test
	void keepRemainingKeepsRefusedCandidatesToResolve() throws Exception {
		Project project = project("SubsetRefused");
		addStakeholder(project, noGoals, keys(StakeholderPermissionType.Edit, Project.class,
				Actor.class, UseCase.class, Scenario.class, GlossaryTerm.class, Story.class));
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Refused goals", noGoals);
		decide(project, session, ids(session), "ACCEPTED", null);

		ApplyDocumentImportResultDto applied = applyKeepingRest(project, session);

		assertEquals(2, applied.refused(), applied.toString());
		assertEquals(2, applied.remaining());
		assertTrue(applied.sessionKept());
		ImportSessionDto kept = queryGateway.getImportSession(project.getName(), session.id());
		assertEquals("APPLIED", kept.status(), "nothing left to review");
		assertEquals(3, kept.applied(), kept.toString());
		assertEquals(2, kept.unresolved(), kept.toString());

		// rejecting them leaves nothing to do, so the next apply finishes the session
		decide(project, kept, kept.candidates().stream().filter(c -> "Goal".equals(c.entityType()))
				.map(ImportCandidateDto::id).toList(), "REJECTED", null);
		ApplyDocumentImportResultDto done = applyKeepingRest(project, kept);
		assertEquals(0, done.created(), done.toString());
		assertFalse(done.sessionKept());
	}

	@Test
	void unchangedCandidatesLeftPendingDoNotHoldTheSession() throws Exception {
		Project project = project("SubsetUnchanged");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto first = extract(project, "Library");
		decide(project, first, ids(first), "ACCEPTED", null);
		apply(project, first);
		List<Map<String, Object>> v2 = libraryCandidates("Loans end on time",
				"Every tool comes back within fourteen days.");
		v2.get(0).put("sourceExcerpt", "Members borrow tools for up to two weeks.");
		reply(v2);
		ImportSessionDto second = extract(project, "Library");
		assertEquals(4, second.unchangedPending(), second.toString());
		decide(project, second, List.of(byName(second, "Loans end on time").id()), "ACCEPTED", null);

		ApplyDocumentImportResultDto applied = applyKeepingRest(project, second);

		assertEquals(1, applied.updated(), applied.toString());
		assertFalse(applied.sessionKept(), "the other four would change nothing");
		assertTrue(store.find(second.id()).isEmpty());
	}

	// ---- re-import ------------------------------------------------------------------------------

	@Test
	void aReImportUpdatesTheRewordedGoalLeavesTheRestAndConflictsOnAnEditedOne() throws Exception {
		Project project = project("Reimport");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto first = extract(project, "Library v1");
		decide(project, first, ids(first), "ACCEPTED", null);
		apply(project, first);
		Long goalId = inTransaction(() -> goal(project, "Loans end on time").getId());

		// v2 rewords the goal's excerpt; everything else is as it was
		List<Map<String, Object>> v2 = libraryCandidates("Loans end on time",
				"Every tool comes back on time.");
		v2.get(0).put("text", "Every tool comes back within fourteen days.");
		v2.get(0).put("sourceExcerpt", "Members borrow tools for up to two weeks.");
		// #609: the AI words the use case's description its own way this time; same passage
		v2.get(3).put("text", "A member borrows one of the library's tools.");
		reply(v2);
		ImportSessionDto second = extract(project, "Library v1");
		ImportCandidateDto matched = byName(second, "Loans end on time");
		assertEquals(goalId, matched.matchedEntityId(), "shown as an update to the goal");
		assertEquals("Every tool comes back on time.", matched.matchedEntityText());
		assertFalse(matched.unchanged(), "its passage changed");
		assertTrue(byName(second, "Borrow a tool").unchanged(), "only the AI's wording changed");
		assertTrue(byName(second, "Member").unchanged(), "same name, text and passage");
		// #614: the list's summary counts them, so the overview leaves them out
		ImportSessionDto listed = queryGateway.listImportSessions(project.getName()).stream()
				.filter(x -> x.id().equals(second.id())).findFirst().orElseThrow();
		assertEquals(4, listed.unchangedPending(), listed.toString());
		assertEquals(0, listed.unchangedAccepted(), listed.toString());
		decide(project, second, ids(second), "ACCEPTED", null);
		ApplyDocumentImportResultDto updated = apply(project, second);

		assertEquals(1, updated.updated(), updated.toString());
		assertEquals(4, updated.unchanged(), updated.toString());
		assertEquals("Every tool comes back within fourteen days.",
				inTransaction(() -> getProjectRepository().findById(Goal.class, goalId).getText()));

		// edited in Requel, then reworded again in the document: a conflict, and the session stays
		editGoalText(goalId, "Tools come back when the librarian says.");
		List<Map<String, Object>> v3 = libraryCandidates("Loans end on time", "unused");
		v3.get(0).put("text", "Every tool comes back within ten days.");
		v3.get(0).put("sourceExcerpt", "Every tool must come back on time.");
		reply(v3);
		ImportSessionDto third = extract(project, "Library v1");
		decide(project, third, ids(third), "ACCEPTED", null);
		ApplyDocumentImportResultDto conflicted = apply(project, third);

		assertEquals(1, conflicted.conflicts(), conflicted.toString());
		assertTrue(conflicted.sessionKept());
		assertEquals("APPLIED", queryGateway.getImportSession(project.getName(), third.id()).status());
		assertEquals("Tools come back when the librarian says.",
				inTransaction(() -> getProjectRepository().findById(Goal.class, goalId).getText()),
				"the Requel edit is kept");
	}

	// ---- authorization and refusals ---------------------------------------------------------------

	@Test
	void withoutEditOnGoalsTheGoalCandidatesAreRefusedAndTheRestApply() throws Exception {
		Project project = project("NoGoals");
		addStakeholder(project, noGoals, keys(StakeholderPermissionType.Edit, Project.class,
				Actor.class, UseCase.class, Scenario.class, GlossaryTerm.class, Story.class));
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "No goals", noGoals);
		decide(project, session, ids(session), "ACCEPTED", null);

		ApplyDocumentImportResultDto applied = apply(project, session);

		assertEquals(2, applied.refused(), applied.toString());
		assertEquals(3, applied.created(), applied.toString());
		assertTrue(applied.candidates().stream().filter(c -> "Goal".equals(c.entityType()))
				.allMatch(c -> "REFUSED".equals(c.applyStatus())));
		assertNull(inTransaction(() -> goal(project, "Loans end on time")));
	}

	// ---- #563: Word and PDF documents ----------------------------------------------------------

	@Test
	void aWordDocumentIsReadIntoMarkdownAndItsTableRowsAreExcerpts() throws Exception {
		Project project = project("Docx");
		reply(List.of(
				candidate("Goal", "Loans end on time", "Every tool comes back on time.",
						"Members borrow tools and bring them back on time."),
				candidate("GlossaryTerm", "Loan", "A tool out with a member.",
						"A tool out with a member")));
		authenticate(editor);

		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sourceTitle", "Library spec");
		input.put("fileName", "library.docx");
		input.put("contentBase64", Base64.getEncoder().encodeToString(docx()));
		ImportSessionDto started = (ImportSessionDto) gateway.execute(
				new GatewayRequest("StartDocumentImport", input)).result();
		assistantRunWorker.run(UUID.fromString(store.find(started.id()).orElseThrow().getRunId()));
		ImportSessionDto session = queryGateway.getImportSession(project.getName(), started.id());

		assertEquals("READY", session.status(), session.errorSummary());
		assertEquals(DocumentImportService.DOCX, session.mediaType());
		assertEquals("library.docx", session.fileName());
		assertTrue(prompt().contains("# Goals") && prompt().contains("| Loan | A tool out with a member |"),
				"the provider read the document as Markdown");
		assertTrue(byName(session, "Loans end on time").excerptFound());
		assertTrue(byName(session, "Loan").excerptFound(), "a table cell is an excerpt");
	}

	@Test
	void aPdfUploadedAsAFileIsReadAndExtracted() throws Exception {
		Project project = project("Pdf");
		reply(List.of(candidate("Goal", "Loans end on time", "Every tool comes back on time.",
				"Members borrow tools and bring them back on time.")));
		authenticate(editor);
		MockMultipartFile file = new MockMultipartFile("file", "library.pdf", "application/pdf",
				pdf("Members borrow tools and bring them back on time."));

		Command command = apiCommandFactory.newCommand("StartDocumentImport",
				new StartDocumentImportInput(project.getName(), null, null, null, null, null, null),
				file);
		commandHandler.execute(command);
		ImportSessionDto started = (ImportSessionDto) apiCommandFactory
				.extractResult("StartDocumentImport", command);
		assertEquals("library.pdf", started.sourceTitle(), "the file name is the default title");
		assistantRunWorker.run(UUID.fromString(store.find(started.id()).orElseThrow().getRunId()));
		ImportSessionDto session = queryGateway.getImportSession(project.getName(), started.id());

		assertEquals("READY", session.status(), session.errorSummary());
		assertEquals(DocumentImportService.PDF, session.mediaType());
		assertTrue(byName(session, "Loans end on time").excerptFound());
	}

	@Test
	void binaryDocumentsAreRefusedWhenMalformedMixedWithTextOrScanned() throws Exception {
		Project project = project("BinaryRefusals");
		authenticate(editor);

		assertEquals(GatewayException.Kind.INVALID_INPUT, startBinary(project, "both.docx",
				Base64.getEncoder().encodeToString(docx()), "and text").getKind());
		GatewayException asText = assertThrows(GatewayException.class,
				() -> startText(project, "spec.pdf", "text pretending to be a PDF"));
		assertTrue(asText.getMessage().contains("contentBase64"), asText.getMessage());
		assertTrue(startBinary(project, "x.docx", "not base64 !!", null).getMessage()
				.contains("not valid base64"));
		assertTrue(startBinary(project, "scan.pdf", Base64.getEncoder().encodeToString(
				scannedPdf()), null).getMessage().contains("no text layer"));
		assertTrue(startBinary(project, "big.pdf", Base64.getEncoder().encodeToString(
				new byte[8001]), null).getMessage().contains("requel.import.max-upload-bytes"));
		assertTrue(startBinary(project, "old.doc", "AAAA", null).getMessage()
				.contains("Save it as .docx"));
		assertTrue(documentImportService.availability(project, ImportMode.EXTRACT).mediaTypes()
				.containsAll(List.of(DocumentImportService.DOCX, DocumentImportService.PDF)));
	}

	@Test
	void aBinaryDocumentIsNotReadWhenTheImportCannotRun() throws Exception {
		Project project = project("BinaryAiOff");
		settingsStore.setEnabled(project.getId(), "egress.external", false, null);
		authenticate(editor);
		// a scanned PDF would be refused for its content; the egress refusal comes first
		GatewayException refused = startBinary(project, "scan.pdf",
				Base64.getEncoder().encodeToString(scannedPdf()), null);
		assertTrue(refused.getMessage().contains("external AI provider"), refused.getMessage());
	}

	private GatewayException startBinary(Project project, String fileName, String base64,
			String text) {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sourceTitle", fileName);
		input.put("fileName", fileName);
		input.put("contentBase64", base64);
		input.put("text", text);
		return assertThrows(GatewayException.class,
				() -> gateway.execute(new GatewayRequest("StartDocumentImport", input)));
	}

	private ImportSessionDto startText(Project project, String fileName, String text)
			throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sourceTitle", fileName);
		input.put("fileName", fileName);
		input.put("text", text);
		return (ImportSessionDto) gateway.execute(new GatewayRequest("StartDocumentImport", input))
				.result();
	}

	/** A .docx with a heading, a paragraph and a two-column table. */
	private static byte[] docx() throws IOException {
		try (XWPFDocument doc = new XWPFDocument()) {
			XWPFParagraph heading = doc.createParagraph();
			heading.setStyle("Heading1");
			heading.createRun().setText("Goals");
			doc.createParagraph().createRun()
					.setText("Members borrow tools and bring them back on time.");
			XWPFTable table = doc.createTable(2, 2);
			table.getRow(0).getCell(0).setText("Term");
			table.getRow(0).getCell(1).setText("Meaning");
			table.getRow(1).getCell(0).setText("Loan");
			table.getRow(1).getCell(1).setText("A tool out with a member");
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			doc.write(out);
			return out.toByteArray();
		}
	}

	/** A one-page PDF with the line. */
	private static byte[] pdf(String line) throws IOException {
		try (PDDocument doc = new PDDocument()) {
			PDPage page = new PDPage();
			doc.addPage(page);
			try (PDPageContentStream content = new PDPageContentStream(doc, page)) {
				content.beginText();
				content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 11);
				content.newLineAtOffset(72, 700);
				content.showText(line);
				content.endText();
			}
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			doc.save(out);
			return out.toByteArray();
		}
	}

	/** A one-page PDF with no text. */
	private static byte[] scannedPdf() throws IOException {
		try (PDDocument doc = new PDDocument()) {
			doc.addPage(new PDPage());
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			doc.save(out);
			return out.toByteArray();
		}
	}

	// ---- #511: drafting from a rough idea -----------------------------------------------------

	private static final String IDEA = "A tool library for our neighborhood: members borrow"
			+ " tools and bring them back on time.";

	@Test
	void anIdeaYieldsProposalsKeepingAssumptionsAndApplyingLinksThemToTheIdea() throws Exception {
		Project project = project("Idea");
		Map<String, Object> goal = candidate("Goal", "Loans end on time",
				"Every borrowed tool comes back on time.", "bring them back on time");
		goal.put("assumption", null);
		Map<String, Object> story = candidate("Story", "Reserve a tool ahead",
				"A member reserves a tool for the weekend.", "");
		story.put("storyType", "Success");
		story.put("primaryActor", "Member");
		story.put("assumption", "Members plan weekend projects, so they want a tool held.");
		Map<String, Object> member = candidate("Actor", "Member", "A neighbor who borrows tools.",
				"members borrow tools");
		reply(List.of(goal, member, story));
		authenticate(editor);

		ImportSessionDto started = startIdea(project, "Neighborhood tools", IDEA);
		assertEquals("EXTRACTING", started.status());
		assertEquals("PROPOSE", started.mode());
		assistantRunWorker.run(UUID.fromString(store.find(started.id()).orElseThrow().getRunId()));
		ImportSessionDto session = queryGateway.getImportSession(project.getName(), started.id());

		assertEquals("READY", session.status(), session.errorSummary());
		assertTrue(prompt().contains("REQUIREMENTS_PROPOSE") && prompt().contains("neighborhood"),
				"the idea went to the provider as a proposal");
		ImportCandidateDto quoted = byName(session, "Loans end on time");
		assertFalse(quoted.inferred());
		assertTrue(quoted.excerptFound(), "the goal quotes the idea");
		assertNull(quoted.assumption());
		ImportCandidateDto inferred = byName(session, "Reserve a tool ahead");
		assertTrue(inferred.inferred());
		assertFalse(inferred.excerptFound());
		assertEquals("Members plan weekend projects, so they want a tool held.",
				inferred.assumption());

		decide(project, session, ids(session), "ACCEPTED", null);
		ApplyDocumentImportResultDto applied = apply(project, session);

		assertEquals(3, applied.created(), applied.toString());
		assertEquals(3, queryGateway.findEntitiesBySource(project.getName(), "idea",
				"Neighborhood tools", null).links().size(), "the entities link to the idea");
		assertNull(queryGateway.findEntitiesBySource(project.getName(), "document",
				"Neighborhood tools", null), "there is no document source of that name");
	}

	@Test
	void availabilityIsByModeAndServerWideForAProjectNotCreatedYet() throws Exception {
		Project project = project("IdeaAvailability");
		assertTrue(documentImportService.availability(project, ImportMode.PROPOSE).available());
		assertTrue(documentImportService.availability(null, ImportMode.PROPOSE).available(),
				"the bundled proposal definition is enabled");
		assertEquals(ImportMode.EXTRACT, DocumentImportService.modeOf(null));
		assertEquals(ImportMode.PROPOSE, DocumentImportService.modeOf(" propose "));
		assertThrows(IllegalArgumentException.class, () -> DocumentImportService.modeOf("guess"));

		settingsStore.setEnabled(project.getId(), "egress.external", false, null);
		String reason = documentImportService.availability(project, ImportMode.PROPOSE).reason();
		assertTrue(reason.contains("drafted from an idea"), reason);
		authenticate(editor);
		GatewayException refused = assertThrows(GatewayException.class,
				() -> startIdea(project, "Refused", IDEA));
		assertEquals(GatewayException.Kind.INVALID_INPUT, refused.getKind());
	}

	private ImportSessionDto startIdea(Project project, String title, String text)
			throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sourceTitle", title);
		input.put("text", text);
		input.put("mediaType", "text/plain");
		input.put("mode", "PROPOSE");
		return (ImportSessionDto) gateway.execute(new GatewayRequest("StartDocumentImport", input))
				.result();
	}

	@Test
	void withRemoteEgressOffTheImportIsRefusedBeforeAnyCall() throws Exception {
		Project project = project("Egress");
		settingsStore.setEnabled(project.getId(), "egress.external", false, null);
		authenticate(editor);

		GatewayException refused = assertThrows(GatewayException.class, () -> start(project,
				"Egress", DOCUMENT));

		assertEquals(GatewayException.Kind.INVALID_INPUT, refused.getKind());
		assertTrue(refused.getMessage().contains("external AI provider"), refused.getMessage());
		assertTrue(queryGateway.listImportSessions(project.getName()).isEmpty());
		assertFalse(Files.exists(FAKE_CLI_DIR.resolve("prompt")), "no request was made");
	}

	@Test
	void anOverlongDocumentAndAnOversizeFileAreRefusedAndDeletingTheProjectRemovesItsSessions()
			throws Exception {
		Project project = project("Limits");
		authenticate(editor);

		GatewayException tooLong = assertThrows(GatewayException.class,
				() -> start(project, "Long", "x".repeat(5001)));
		assertEquals(GatewayException.Kind.INVALID_INPUT, tooLong.getKind());
		assertTrue(tooLong.getMessage().contains("requel.import.max-text-chars"));

		MockMultipartFile big = new MockMultipartFile("file", "big.md", "text/markdown",
				new byte[8001]);
		IllegalArgumentException oversize = assertThrows(IllegalArgumentException.class,
				() -> apiCommandFactory.newCommand("StartDocumentImport",
						new StartDocumentImportInput(project.getName(), "Big", null, null, null, null,
								null), big));
		assertTrue(oversize.getMessage().contains("requel.import.max-upload-bytes"));
		MockMultipartFile slides = new MockMultipartFile("file", "deck.pptx",
				"application/vnd.openxmlformats-officedocument.presentationml.presentation",
				new byte[10]);
		IllegalArgumentException unsupported = assertThrows(IllegalArgumentException.class,
				() -> apiCommandFactory.newCommand("StartDocumentImport",
						new StartDocumentImportInput(project.getName(), "Deck", null, null, null,
								null, null), slides));
		assertTrue(unsupported.getMessage().contains(".docx, .pdf"), unsupported.getMessage());
		MockMultipartFile doc = new MockMultipartFile("file", "old.doc", "application/msword",
				new byte[10]);
		IllegalArgumentException oldWord = assertThrows(IllegalArgumentException.class,
				() -> apiCommandFactory.newCommand("StartDocumentImport",
						new StartDocumentImportInput(project.getName(), "Old", null, null, null,
								null, null), doc));
		assertTrue(oldWord.getMessage().contains("Save it as .docx"), oldWord.getMessage());

		reply(libraryCandidates("Loans end on time", "x"));
		ImportSessionDto session = extract(project, "Kept until the project goes");
		deleteProject(project);
		assertTrue(store.find(session.id()).isEmpty());
	}

	@Test
	void anExtractionTheProviderFailsLeavesTheSessionFailed() throws Exception {
		Project project = project("Failed");
		Files.writeString(FAKE_CLI_DIR.resolve("reply.json"), "this is not the CLI's JSON");

		ImportSessionDto session = extract(project, "Broken");

		assertEquals("FAILED", session.status());
		assertNotNull(session.errorSummary());
	}

	@Test
	void theImportToolsAreOnMcp() {
		Set<String> writes = mcpWriteService.toolDescriptors().stream().map(t -> t.name())
				.collect(Collectors.toSet());
		assertTrue(writes.containsAll(Set.of("StartDocumentImport", "DecideImportCandidates",
				"ApplyDocumentImport", "DiscardDocumentImport")), writes.toString());
		String reads = objectMapper.valueToTree(mcpReadService.listTools()).toString();
		assertTrue(reads.contains("\"listImportSessions\"") && reads.contains("\"getImportSession\""),
				reads);
	}

	// ---- #565: refusals, discard, reads, retention, links ----------------------------------------

	private GatewayException refused(Project project, ImportSessionDto session, List<Long> ids,
			String decision, Map<String, Object> edited) {
		return assertThrows(GatewayException.class, () -> decide(project, session, ids, decision, edited));
	}

	@Test
	void aDecisionIsRefusedForABadValueAForeignCandidateAnEditOfManyOrANamelessEdit() throws Exception {
		Project project = project("Refuse");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Refusals");
		Long goal = byName(session, "Loans end on time").id();

		assertEquals(GatewayException.Kind.INVALID_INPUT,
				refused(project, session, List.of(goal), "MAYBE", null).getKind());
		assertEquals(GatewayException.Kind.NOT_FOUND,
				refused(project, session, List.of(goal, -1L), "ACCEPTED", null).getKind());
		assertEquals(GatewayException.Kind.INVALID_INPUT, refused(project, session, ids(session),
				"ACCEPTED", Map.of("name", "One name for all")).getKind());
		assertEquals(GatewayException.Kind.INVALID_INPUT, refused(project, session, List.of(goal),
				"ACCEPTED", Map.of("name", " ")).getKind());

		ImportSessionDto unchanged = queryGateway.getImportSession(project.getName(), session.id());
		assertEquals(0, unchanged.accepted(), "nothing was decided");
		assertEquals(0, unchanged.rejected());
	}

	@Test
	void anImportStillExtractingOrInAnotherProjectCannotBeDecided() throws Exception {
		Project project = project("Extracting");
		Project other = project("Other");
		authenticate(editor);
		ImportSessionDto extracting = start(project, "Not yet", DOCUMENT);

		GatewayException notReady = assertThrows(GatewayException.class, () -> decide(project,
				extracting, List.of(1L), "ACCEPTED", null));
		assertEquals(GatewayException.Kind.INVALID_INPUT, notReady.getKind());
		assertTrue(notReady.getMessage().contains("EXTRACTING"), notReady.getMessage());

		GatewayException elsewhere = assertThrows(GatewayException.class, () -> decide(other,
				extracting, List.of(1L), "ACCEPTED", null));
		assertEquals(GatewayException.Kind.NOT_FOUND, elsewhere.getKind());
	}

	@Test
	void discardingAnImportDeletesItAndItsCandidates() throws Exception {
		Project project = project("Discard");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Throw away");

		gateway.execute(new GatewayRequest("DiscardDocumentImport", Map.of("projectName",
				project.getName(), "sessionId", session.id())));

		assertTrue(store.find(session.id()).isEmpty());
		assertTrue(queryGateway.listImportSessions(project.getName()).isEmpty());
		assertNull(inTransaction(() -> goal(project, "Loans end on time")), "nothing was applied");
		GatewayException again = assertThrows(GatewayException.class, () -> gateway.execute(
				new GatewayRequest("DiscardDocumentImport", Map.of("projectName", project.getName(),
						"sessionId", session.id()))));
		assertEquals(GatewayException.Kind.NOT_FOUND, again.getKind());
	}

	@Test
	void theReadsAreForProjectMembersAndAnswer404ForWhatIsNotThere() throws Exception {
		Project project = project("Reads");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Readable");

		authenticate(editor);
		assertEquals(200, queryController.listImportSessions(project.getName()).getStatusCode().value());
		assertEquals(200, queryController.getImportSession(project.getName(), session.id())
				.getStatusCode().value());
		assertEquals(200, queryController.importAvailability(project.getName(), "propose")
				.getStatusCode().value());
		assertEquals(400, queryController.importAvailability(project.getName(), "guess")
				.getStatusCode().value());
		assertEquals(404, queryController.getImportSession(project.getName(), -1L)
				.getStatusCode().value());
		assertEquals(404, queryController.listImportSessions("No such project " + System.nanoTime())
				.getStatusCode().value());
		assertEquals(404, queryController.importAvailability("No such project " + System.nanoTime(), null)
				.getStatusCode().value());
		// #511: the server-wide answer, for a project not created yet
		assertEquals(200, serverAvailability.availability("propose").getStatusCode().value());
		assertEquals(400, serverAvailability.availability("guess").getStatusCode().value());

		authenticate(noGoals);
		assertEquals(403, queryController.listImportSessions(project.getName()).getStatusCode().value());
		assertEquals(403, queryController.getImportSession(project.getName(), session.id())
				.getStatusCode().value());
		assertEquals(403, queryController.importAvailability(project.getName(), null)
				.getStatusCode().value());
	}

	@Test
	void sessionsUntouchedForTheRetentionPeriodAreDeleted() throws Exception {
		Project project = project("Retention");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto old = extract(project, "Old");
		ImportSessionDto recent = extract(project, "Recent");
		jdbc.update("update import_sessions set date_updated = ? where id = ?",
				new java.sql.Timestamp(System.currentTimeMillis() - java.util.concurrent.TimeUnit.DAYS.toMillis(30)),
				old.id());

		assertTrue(documentImportService.deleteAbandoned() >= 1);

		assertTrue(store.find(old.id()).isEmpty(), "untouched for 30 days");
		assertTrue(store.find(recent.id()).isPresent(), "touched today");
	}

	@Test
	void aResultWithNoCandidatesFailsTheSessionWithItsSummary() throws Exception {
		Project project = project("NoResult");
		authenticate(editor);
		ImportSessionDto started = start(project, "Skipped", DOCUMENT);
		com.rreganjr.requel.assistant.api.AssistantContext context =
				new com.rreganjr.requel.assistant.api.AssistantContext(UUID.randomUUID(),
						new com.rreganjr.requel.assistant.api.UserRef(1L, editor),
						new com.rreganjr.requel.assistant.api.UserRef(2L, "assistant"),
						com.rreganjr.requel.assistant.api.EntityRef.of("Project", project.getId()),
						java.util.Locale.ROOT, java.time.Clock.systemUTC(), Map.of());
		com.rreganjr.requel.assistant.api.EntityRef target =
				com.rreganjr.requel.assistant.api.EntityRef.of("ImportSession", started.id());

		inTransaction(() -> candidateApplicator.apply(context, com.rreganjr.requel.assistant.api
				.AssistantResult.builder().assistantId("x").runId(context.runId())
				.summary("AI analysis is disabled; skipping.").build(), target));

		var failed = store.find(started.id()).orElseThrow();
		assertEquals("FAILED", failed.getStatus().name());
		assertEquals("AI analysis is disabled; skipping.", failed.getErrorSummary());
		// a result arriving after that changes nothing
		assertEquals(0, inTransaction(() -> candidateApplicator.apply(context,
				com.rreganjr.requel.assistant.api.AssistantResult.builder().assistantId("x")
						.runId(context.runId()).summary("late").build(), target)).appliedActionCount());
	}

	@Test
	void aUseCasesActorsAreLinkedAndOnesNotInTheProjectAreNamed() throws Exception {
		Project project = project("Actors");
		List<Map<String, Object>> candidates = libraryCandidates("Loans end on time",
				"Every tool comes back on time.");
		candidates.get(3).put("actors", List.of("Librarian", "Member"));
		candidates.add(candidate("Actor", "Librarian", "Keeps the tools.", "The librarian keeps"));
		reply(candidates);
		ImportSessionDto session = extract(project, "With actors");
		decide(project, session, ids(session).stream().filter(id -> !id.equals(byName(session,
				"Librarian").id())).toList(), "ACCEPTED", null);

		ApplyDocumentImportResultDto applied = apply(project, session);

		ImportCandidateDto useCase = applied.candidates().stream()
				.filter(c -> "Borrow a tool".equals(c.name())).findFirst().orElseThrow();
		assertEquals("Not in the project, so not linked: actor Librarian.", useCase.applyMessage());
		assertEquals(Set.of("Member"), inTransaction(() -> useCase(project, "Borrow a tool")
				.getActors().stream().map(Actor::getName).collect(Collectors.toSet())));
	}

	@Test
	void theStoreIgnoresMissingIdsAndCutsLongMessages() throws Exception {
		Project project = project("Store");
		reply(libraryCandidates("Loans end on time", "Every tool comes back on time."));
		ImportSessionDto session = extract(project, "Store");
		Long goal = byName(session, "Loans end on time").id();
		String longText = "x".repeat(1200);

		inTransaction(() -> {
			assertTrue(store.findCandidate(null).isEmpty());
			assertTrue(store.findCandidate(-1L).isEmpty());
			assertEquals("Goal", store.findCandidate(goal).orElseThrow().getEntityType());
			assertTrue(store.list(null).isEmpty());
			assertEquals(0, store.deleteForProject(null));
			assertTrue(store.decide(null, com.rreganjr.requel.project.ImportCandidateDecision.ACCEPTED, null).isEmpty());
			assertTrue(store.decide(-1L, com.rreganjr.requel.project.ImportCandidateDecision.ACCEPTED, null).isEmpty());
			store.ready(-1L, List.of(), null);
			store.fail(-1L, "nothing to fail");
			store.recordApply(-1L, "FAILED", "nothing to record", null);
			store.recordApply(goal, "FAILED", longText, null);
			store.fail(session.id(), longText);
			return null;
		});

		var failed = store.find(session.id()).orElseThrow();
		assertEquals(1000, failed.getErrorSummary().length());
		assertTrue(failed.getErrorSummary().endsWith("..."));
		assertEquals(1000, inTransaction(() -> store.findCandidate(goal).orElseThrow().getApplyMessage()).length());
	}

	/** The e2e run's dev fixture: READY sessions that review and apply like a real extraction's. */
	@Test
	void theDevFixturesSessionsReviewAndApplyLikeAnExtractionsAndAnUnknownProjectIs404() throws Exception {
		Project project = project("Fixture");
		com.rreganjr.requel.service.dev.DevImportFixtureController fixture =
				new com.rreganjr.requel.service.dev.DevImportFixtureController(store,
						getProjectRepository(), objectMapper);
		Long extractId = inTransaction(() -> (Long) fixture.createFixture(project.getName(),
				"Tool library", null).getBody().get("sessionId"));
		assertEquals(404, inTransaction(() -> fixture.createFixture("No such project "
				+ System.nanoTime(), "x", null).getStatusCode().value()));

		authenticate(editor);
		ImportSessionDto extracted = queryGateway.getImportSession(project.getName(), extractId);
		assertEquals("READY", extracted.status());
		assertEquals(List.of("Goal", "Goal", "Actor", "UseCase", "GlossaryTerm"),
				extracted.candidates().stream().map(ImportCandidateDto::entityType).toList());
		assertEquals(List.of("This is a fixture, not a real extraction."), extracted.warnings());
		decide(project, extracted, ids(extracted), "ACCEPTED", null);
		assertEquals(5, apply(project, extracted).created());

		// made after the apply, so its actor matches the one just created
		Long ideaId = inTransaction(() -> (Long) fixture.createFixture(project.getName(), "Idea",
				"propose").getBody().get("sessionId"));
		ImportSessionDto idea = queryGateway.getImportSession(project.getName(), ideaId);
		assertEquals("PROPOSE", idea.mode());
		assertTrue(byName(idea, "Reserve a tool ahead").inferred());
		assertEquals("Members plan weekend projects, so they want a tool held for them before they"
				+ " pick it up.", byName(idea, "Reserve a tool ahead").assumption());
		assertNotNull(byName(idea, "Member").matchedEntityId(), "the applied actor is matched");
	}

	// ---- helpers ---------------------------------------------------------------------------------

	/** Two goals, an actor, a use case with two steps that serves the first goal, and a term. */
	private static List<Map<String, Object>> libraryCandidates(String goalName, String goalText) {
		List<Map<String, Object>> candidates = new ArrayList<>();
		candidates.add(candidate("Goal", goalName, goalText, "Every tool must come back on time."));
		candidates.add(candidate("Goal", "Tools stay in good repair", "The librarian keeps the"
				+ " tools in good repair.", "The librarian keeps the tools in good repair."));
		candidates.add(candidate("Actor", "Member", "A person who borrows tools.",
				"Members borrow tools for up to two weeks."));
		Map<String, Object> useCase = candidate("UseCase", "Borrow a tool",
				"A member borrows a tool.", "A member picks a tool from the shelf; the system"
						+ " records the loan and its due date.");
		useCase.put("primaryActor", "Member");
		useCase.put("steps", List.of(Map.of("actorRole", "PRIMARY_ACTOR", "name",
				"picks a tool from the shelf"), Map.of("actorRole", "SYSTEM", "name",
				"records the loan and its due date")));
		useCase.put("goals", List.of(goalName));
		candidates.add(useCase);
		candidates.add(candidate("GlossaryTerm", "Loan", "A tool out with a member until its due"
				+ " date.", "a loan is when nothing at all"));
		return candidates;
	}

	private static Map<String, Object> candidate(String type, String name, String text,
			String excerpt) {
		Map<String, Object> candidate = new LinkedHashMap<>();
		candidate.put("type", type);
		candidate.put("name", name);
		candidate.put("text", text);
		candidate.put("storyType", null);
		candidate.put("primaryActor", null);
		candidate.put("steps", List.of());
		candidate.put("actors", List.of());
		candidate.put("goals", List.of());
		candidate.put("sourceExcerpt", excerpt);
		return candidate;
	}

	private void reply(List<Map<String, Object>> candidates) throws IOException {
		String reply = objectMapper.writeValueAsString(Map.of("candidates", candidates,
				"warnings", List.of()));
		Files.writeString(FAKE_CLI_DIR.resolve("reply.json"), objectMapper.writeValueAsString(
				Map.of("type", "result", "is_error", false, "result", reply,
						"total_cost_usd", 0.001,
						"usage", Map.of("input_tokens", 100, "output_tokens", 20))));
	}

	private ImportSessionDto extract(Project project, String title) throws Exception {
		return extract(project, title, editor);
	}

	/** Start an import as {@code username}, run its extraction, and read the session. */
	private ImportSessionDto extract(Project project, String title, String username)
			throws Exception {
		authenticate(username);
		ImportSessionDto started = start(project, title, DOCUMENT);
		assertEquals("EXTRACTING", started.status());
		String runId = store.find(started.id()).orElseThrow().getRunId();
		assertNotNull(runId, "the extraction was queued");
		assistantRunWorker.run(UUID.fromString(runId));
		return queryGateway.getImportSession(project.getName(), started.id());
	}

	private ImportSessionDto start(Project project, String title, String text)
			throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sourceTitle", title);
		input.put("text", text);
		input.put("mediaType", "text/markdown");
		return (ImportSessionDto) gateway.execute(new GatewayRequest("StartDocumentImport", input))
				.result();
	}

	private void decide(Project project, ImportSessionDto session, List<Long> ids,
			String decision, Map<String, Object> edited) throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("sessionId", session.id());
		input.put("candidateIds", ids);
		input.put("decision", decision);
		input.put("editedPayload", edited);
		gateway.execute(new GatewayRequest("DecideImportCandidates", input));
	}

	private ApplyDocumentImportResultDto apply(Project project, ImportSessionDto session)
			throws GatewayException {
		return (ApplyDocumentImportResultDto) gateway.execute(new GatewayRequest(
				"ApplyDocumentImport", Map.of("projectName", project.getName(), "sessionId",
						session.id()))).result();
	}

	/** #619: apply the accepted ones and keep the session for the others. */
	private ApplyDocumentImportResultDto applyKeepingRest(Project project, ImportSessionDto session)
			throws GatewayException {
		return (ApplyDocumentImportResultDto) gateway.execute(new GatewayRequest(
				"ApplyDocumentImport", Map.of("projectName", project.getName(), "sessionId",
						session.id(), "keepRemaining", true))).result();
	}

	private static List<Long> ids(ImportSessionDto session) {
		return session.candidates().stream().map(ImportCandidateDto::id).toList();
	}

	private static ImportCandidateDto byName(ImportSessionDto session, String name) {
		return session.candidates().stream().filter(c -> name.equals(c.name())).findFirst()
				.orElseThrow(() -> new AssertionError("no candidate " + name));
	}

	private static ImportCandidateDto byId(ImportSessionDto session, Long id) {
		return session.candidates().stream().filter(c -> id.equals(c.id())).findFirst()
				.orElseThrow();
	}

	private String prompt() throws IOException {
		return Files.readString(FAKE_CLI_DIR.resolve("prompt"));
	}

	private Goal goal(Project project, String name) {
		return getProjectRepository().findById(Project.class, project.getId()).getGoals().stream()
				.filter(g -> name.equals(g.getName())).findFirst().orElse(null);
	}

	private UseCase useCase(Project project, String name) {
		return getProjectRepository().findById(Project.class, project.getId()).getUseCases()
				.stream().filter(u -> name.equals(u.getName())).findFirst().orElse(null);
	}

	private <T> T inTransaction(java.util.function.Supplier<T> work) {
		return new TransactionTemplate(transactionManager).execute(status -> work.get());
	}

	private Project project(String prefix) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(prefix + " import " + System.nanoTime());
		command.setText("document import test project");
		command.setOrganizationName("ImportTestOrg-" + System.nanoTime());
		Project project = getCommandHandler().execute(command).getProject();
		addStakeholder(project, editor, keys(StakeholderPermissionType.Edit, Project.class,
				Goal.class, Actor.class, UseCase.class, Scenario.class, GlossaryTerm.class,
				Story.class));
		return project;
	}

	private void editGoalText(Long goalId, String text) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditGoalCommand command = getProjectCommandFactory().newEditGoalCommand();
		command.setEditedBy(admin);
		Goal goal = getProjectRepository().findById(Goal.class, goalId);
		command.setGoal(goal);
		command.setGoalContainer(goal.getProjectOrDomain());
		command.setName(goal.getName());
		command.setText(text);
		getCommandHandler().execute(command);
	}

	private void deleteProject(Project project) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		DeleteProjectCommand command = getProjectCommandFactory().newDeleteProjectCommand();
		command.setEditedBy(admin);
		command.setProject(getProjectRepository().findById(Project.class, project.getId()));
		getCommandHandler().execute(command);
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

	private static Set<String> keys(StakeholderPermissionType type, Class<?>... entityTypes) {
		return Arrays.stream(entityTypes)
				.map(c -> StakeholderPermissionImpl.generatePermissionKey(c, type))
				.collect(Collectors.toSet());
	}

	private static Path createFakeCli() {
		try {
			Path dir = Files.createTempDirectory("requel-fake-cli-import-");
			dir.toFile().deleteOnExit();
			Path script = dir.resolve("fake-claude");
			Files.writeString(script, String.join("\n",
					"#!/bin/sh",
					"# Fake claude for DocumentImportIT.",
					"here=$(dirname \"$0\")",
					"cat > \"$here/prompt\"",
					"cat \"$here/reply.json\"",
					""));
			Files.setPosixFilePermissions(script, PosixFilePermissions.fromString("rwxr-xr-x"));
			return dir;
		} catch (IOException e) {
			throw new IllegalStateException("could not create the fake CLI", e);
		}
	}
}
