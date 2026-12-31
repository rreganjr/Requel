/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ExternalSource;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProvenanceStore;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.SourceLinkRelation;
import com.rreganjr.requel.project.SourceLocatorType;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.AddScenarioToUseCaseCommand;
import com.rreganjr.requel.project.command.DeleteReportGeneratorCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditReportGeneratorCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.impl.BuiltinReportGenerators;
import com.rreganjr.requel.project.impl.ReportGeneratorImpl;
import com.rreganjr.requel.project.impl.repository.init.BuiltinReportGeneratorUpgrader;
import com.rreganjr.requel.service.api.dto.ErrorResponse;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.query.ProjectQueryController;
import com.rreganjr.requel.user.User;

/**
 * Issue #275: emit through ReportGenerator, end to end — the bundled ticket generator over a
 * project built through the commands, the project version, failures, the bundled generators on
 * new, imported and existing projects, and the export changes the generators depend on.
 */
public class ReportGenerationIT extends AbstractIntegrationTestCase {

	private static final String TICKET = BuiltinReportGenerators.TICKET_MARKDOWN.key();
	private static final String HTML = BuiltinReportGenerators.PROJECT_HTML.key();
	private static final String GHERKIN = BuiltinReportGenerators.GHERKIN.key();
	private static final String REQIF = BuiltinReportGenerators.REQIF.key();
	private static final String EARS = BuiltinReportGenerators.REQUIREMENTS_EARS.key();
	private static final String AGENTS = BuiltinReportGenerators.AGENTS_MD.key();
	private static final String DSL = BuiltinReportGenerators.STRUCTURIZR_DSL.key();
	private static final String DESIGN = BuiltinReportGenerators.DESIGN_MD.key();
	private static final String TASKS = BuiltinReportGenerators.TASKS_MD.key();

	@Autowired
	private ProjectQueryController projectQueryController;

	@Autowired
	private ProvenanceStore provenanceStore;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private com.rreganjr.requel.assistant.core.AssistantRunWorker assistantRunWorker;

	@Autowired
	private com.rreganjr.requel.assistant.core.persistence.AssistantRunRepository assistantRunRepository;

	private User admin;
	private Project project;
	private Goal replaceable;
	private Goal invisible;
	private UseCase useCase;
	private Scenario additional;

	@BeforeEach
	void setUpFixture() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		project = createProject("emit-" + System.nanoTime());

		replaceable = goal("Operators are replaceable",
				"More than one person can fill the Operator role.");
		invisible = goal("Viewers stay invisible", "Viewers are never shown to the panel.");
		Actor operator = actor("Operator", "Runs a live room.");
		actor("Viewer", "Watches the relay.");
		useCase = useCase("End a room", "An operator ends a room.", operator.getName(),
				"Open the admin console", "Press End");
		Scenario sub = scenario("Confirm the end", List.of(newStep("Confirm in the dialog")));
		additional = scenario("End from the room list", List.of(
				existingStep(useCase.getScenario().getSteps().get(1)), existingStep(sub)));
		addScenario(useCase, additional);
		GlossaryTerm webinar = term("webinar", "A Zoom webinar.", null);
		term("livestream", "The viewer relay.", webinar);

		issue(replaceable, "Who holds the second seat?", IssueSeverity.HIGH);
		issue(invisible, "Is the watch page public?", IssueSeverity.LOW);

		inTransaction(() -> {
			ExternalSource ticket = provenanceStore.recordSource(new ProvenanceStore.SourceSpec(
					project.getId(), "jira", "PROJ-1", SourceLocatorType.URL,
					"https://example.com/browse/PROJ-1", "PROJ-1", null, "ticket", null), admin)
					.source();
			ExternalSource guide = provenanceStore.recordSource(new ProvenanceStore.SourceSpec(
					project.getId(), "doc", "guide", SourceLocatorType.PATH, "docs/guide.pdf",
					"Production Guide", null, "guide", "Authoritative for behaviour."), admin)
					.source();
			provenanceStore.addAuthority(ticket, guide, "the guide wins", admin);
			provenanceStore.link(new ProvenanceStore.LinkSpec(ticket,
					SourceLinkRelation.DERIVED_FROM, "Goal", replaceable.getId(), "AC1", null, null,
					null), admin);
			return null;
		});
	}

	@AfterEach
	void clearSecurityContext() {
		SecurityContextHolder.clearContext();
	}

	// --- the ticket generator ------------------------------------------------------------------

	@Test
	void theTicketGeneratorRendersEveryStructuralSection() throws Exception {
		ResponseEntity<?> response = run(generator(TICKET));
		assertEquals(200, response.getStatusCode().value());
		assertEquals("text/markdown;charset=UTF-8",
				response.getHeaders().getContentType().toString());
		assertTrue(response.getHeaders().getFirst("Content-Disposition").endsWith(".md\""));
		String ticket = body(response);

		assertTrue(ticket.startsWith("# " + project.getName() + "\n"), ticket);
		// #542: entities are cited by their keys, which are random, so these match any key.
		assertTrue(has(ticket, "- `GO-" + RND + "` \\*\\*Operators are replaceable\\*\\* — More than one person"), ticket);
		assertTrue(has(ticket, "- `GO-" + RND + "` \\*\\*Viewers stay invisible\\*\\*"), ticket);
		assertTrue(has(ticket, "- `AC-" + RND + "` \\*\\*Operator\\*\\* — Runs a live room\\."), ticket);
		assertTrue(has(ticket, "### `UC-" + RND + "` End a room"), ticket);
		assertTrue(ticket.contains("Primary actor: Operator"), ticket);
		assertTrue(has(ticket, "\\*\\*Scenario: `SC-" + RND + "` End from the room list\\*\\*\n\n"
				+ "1\\. `SP-" + RND + "` Press End\n2\\. `SC-" + RND + "` Confirm the end\n"
				+ "   1\\. `SP-" + RND + "` Confirm in the dialog\n"), ticket);
		assertTrue(has(ticket, "- `GT-" + RND + "` \\*\\*livestream\\*\\* — The viewer relay\\. \\(see \\*\\*webinar\\*\\*\\)"), ticket);
		assertTrue(ticket.indexOf("**HIGH** Who holds the second seat?")
				< ticket.indexOf("**LOW** Is the watch page public?"), ticket);
		assertTrue(ticket.contains("- **PROJ-1** (ticket) — jira PROJ-1, https://example.com/browse/PROJ-1\n"
				+ "  - Defers to: Production Guide (the guide wins)\n"
				+ "  - Derived: Operators are replaceable (AC1)\n"), ticket);
		assertTrue(ticket.contains("Sources: Production Guide, PROJ-1"), ticket);
	}

	/** #542: the random part of a key, as a regex. */
	private static final String RND = "[0-9A-Z]{6}";

	private static boolean has(String text, String regex) {
		return java.util.regex.Pattern.compile(regex).matcher(text).find();
	}

	@Test
	void traceabilityCountsMatchTheProjectSummary() throws Exception {
		String ticket = body(run(generator(TICKET)));
		ProjectDto summary = inTransaction(() -> projectQueryController.toProjectDto(
				getProjectRepository().findProjectByName(project.getName())));
		String expected = "Requel project \"" + project.getName() + "\": " + summary.goalCount()
				+ " goals, " + summary.actorCount() + " actors, " + summary.useCaseCount()
				+ " use cases, " + summary.scenarioCount() + " scenarios, 3 steps, "
				+ summary.storyCount() + " stories, " + summary.glossaryTermCount()
				+ " glossary terms, ";
		assertTrue(ticket.contains(expected), expected + "\n---\n" + ticket);
	}

	@Test
	void anUnchangedProjectRendersByteIdentically() throws Exception {
		byte[] first = bytes(run(generator(TICKET)));
		byte[] second = bytes(run(generator(TICKET)));
		assertEquals(new String(first, StandardCharsets.UTF_8),
				new String(second, StandardCharsets.UTF_8));
	}

	@Test
	void theVersionChangesWithTheContentAndComesBackWhenTheEditIsReverted() throws Exception {
		String original = version(body(run(generator(TICKET))));
		assertEquals(12, original.length(), original);

		editGoalText(replaceable, "More than two people can fill the Operator role.");
		String edited = version(body(run(generator(TICKET))));
		assertNotEquals(original, edited);

		editGoalText(replaceable, "More than one person can fill the Operator role.");
		assertEquals(original, version(body(run(generator(TICKET)))),
				"the fingerprint ignores JPA versions, so a reverted edit is the original version");
	}

	@Test
	void theHtmlGeneratorIsHtmlAndNamesTheVersion() throws Exception {
		ResponseEntity<?> response = run(generator(HTML));
		assertEquals("text/html;charset=UTF-8", response.getHeaders().getContentType().toString());
		String html = body(response);
		assertTrue(html.contains("Project version: " + version(body(run(generator(TICKET))))), html);
		assertFalse(html.contains("Revision:"), html);
	}

	@Test
	void aGeneratorAskingForAMissingEntityIsA422NamingIt() throws Exception {
		ReportGenerator broken = createGenerator("Needs a missing goal", """
				<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
				    xmlns:rp="http://www.rreganjr.com/requel">
				  <xsl:output method="text"/>
				  <xsl:template match="/rp:project">
				    <xsl:if test="count(rp:goals/rp:goal[rp:name = 'Blocking check']) = 0">
				      <xsl:message terminate="yes">The report references goal named Blocking check, which is not in the project.</xsl:message>
				    </xsl:if>
				  </xsl:template>
				</xsl:stylesheet>
				""", null);
		ResponseEntity<?> response = run(broken);
		assertEquals(422, response.getStatusCode().value());
		ErrorResponse error = (ErrorResponse) response.getBody();
		assertEquals("REPORT_FAILED", error.error());
		assertEquals("Report \"Needs a missing goal\" failed: The report references goal named "
				+ "Blocking check, which is not in the project.", error.message());
	}

	@Test
	void aTemplateErrorIsA422AndLeavesNoExportFileBehind() throws Exception {
		File tmp = new File(System.getProperty("java.io.tmpdir"));
		Set<String> before = exportFiles(tmp);
		ResponseEntity<?> response = run(createGenerator("Not XSLT", "not a stylesheet", null));
		assertEquals(422, response.getStatusCode().value());
		run(generator(TICKET));
		assertEquals(Set.of(), leftBehind(tmp, before), "the temporary export is deleted, on failure too");
	}

	// --- the Gherkin generator (#496) ----------------------------------------------------------

	@Test
	void theGherkinGeneratorWritesAFeatureFileCucumberReads() throws Exception {
		ResponseEntity<?> response = run(generator(GHERKIN));
		assertEquals("text/x-gherkin;charset=UTF-8", response.getHeaders().getContentType().toString());
		assertTrue(response.getHeaders().getFirst("Content-Disposition").endsWith(".feature\""));
		String feature = body(response);
		assertEquals(feature, body(run(generator(GHERKIN))), "an unchanged project, the same bytes");
		assertTrue(feature.startsWith("# Requel project version: "), feature);
		assertEquals(version(body(run(generator(TICKET)))), version(feature),
				"the same project version as the ticket");

		io.cucumber.messages.types.Feature parsed = parseGherkin(feature);
		assertEquals(project.getName(), parsed.getName());
		io.cucumber.messages.types.Rule rule = parsed.getChildren().get(0).getRule().orElseThrow();
		assertEquals("End a room", rule.getName());
		List<io.cucumber.messages.types.Scenario> scenarios = rule.getChildren().stream()
				.flatMap(c -> c.getScenario().stream()).toList();
		assertEquals(List.of("End a room", "End from the room list"),
				scenarios.stream().map(io.cucumber.messages.types.Scenario::getName).toList());
		// No actor roles here: the first step is When, the rest And; the sub-scenario is flattened.
		assertEquals(List.of("When Press End", "And Confirm in the dialog"),
				scenarios.get(1).getSteps().stream()
						.map(st -> st.getKeyword().trim() + " " + st.getText()).toList());
		assertTrue(scenarios.get(0).getTags().stream().map(t -> t.getName())
				.anyMatch(t -> t.matches("@UC-" + RND)), "the use case's key is a tag");
	}

	@Test
	void theTagParameterIsPassedToTheGenerator() throws Exception {
		String feature = body(run(generator(GHERKIN), "tag", "Nothing Has This"));
		assertTrue(feature.contains("@nothing-has-this\nFeature: "), feature);
		assertEquals(0, parseGherkin(feature).getChildren().size(), feature);
	}

	@Test
	void aParameterTheGeneratorDoesNotTakeIsA400NamingIt() throws Exception {
		ErrorResponse wrongName = (ErrorResponse) run(generator(GHERKIN), "tags", "x").getBody();
		assertEquals("The report Gherkin Features has no parameter tags; it takes tag.",
				wrongName.message());
		ResponseEntity<?> ticket = run(generator(TICKET), "tag", "x");
		assertEquals(400, ticket.getStatusCode().value());
		assertEquals("The report Ticket (Markdown) has no parameter tag; it takes none.",
				((ErrorResponse) ticket.getBody()).message());
		assertEquals("projectVersion is set by Requel and can't be given.", ((ErrorResponse) run(
				generator(GHERKIN), "projectVersion", "x").getBody()).message());
		assertEquals("The parameter tag must be given once.", ((ErrorResponse) run(
				generator(GHERKIN), "tag", "a", "tag", "b").getBody()).message());
		assertEquals(400, run(generator(GHERKIN), "tag", "x".repeat(201)).getStatusCode().value());
		assertEquals("\"bad name\" is not a report parameter name.", ((ErrorResponse) run(
				generator(GHERKIN), "bad name", "x").getBody()).message());
	}

	@Test
	void theReportListNamesEachGeneratorsParameters() {
		assertEquals(List.of("tag"), ProjectQueryController
				.toReportGeneratorSummaryDto(generator(GHERKIN)).parameters());
		assertEquals(List.of(), ProjectQueryController
				.toReportGeneratorSummaryDto(generator(TICKET)).parameters());
	}

	@Test
	void theReportRunReadFindsAGeneratorByIdKeyOrName() {
		ReportGenerator gherkin = generator(GHERKIN);
		var byKey = output(GHERKIN, Map.of("tag", List.of("nothing")));
		assertEquals("Gherkin Features", byKey.name());
		assertEquals("text/x-gherkin", byKey.mediaType());
		assertEquals(".feature", byKey.fileExtension());
		assertTrue(byKey.content().contains("@nothing\nFeature: "), byKey.content());
		assertEquals(".feature", output("gherkin FEATURES", Map.of()).fileExtension());
		assertEquals(".feature", output(String.valueOf(gherkin.getId()), Map.of()).fileExtension());
		assertEquals(".md", output(TICKET, null).fileExtension());

		ProjectQueryController.NoSuchReportGeneratorException missing = org.junit.jupiter.api.Assertions
				.assertThrows(ProjectQueryController.NoSuchReportGeneratorException.class,
						() -> output("cucumber", Map.of()));
		assertTrue(missing.getMessage().contains("has no report generator cucumber; it has"
				+ " AGENTS, Gherkin Features, HTML Specification, ReqIF, Requirements (EARS), Structurizr DSL,"
				+ " Ticket (Markdown), design, tasks."),
				missing.getMessage());
		IllegalArgumentException wrong = org.junit.jupiter.api.Assertions.assertThrows(
				IllegalArgumentException.class, () -> output(TICKET, Map.of("tag", List.of("x"))));
		assertTrue(wrong.getMessage().contains("it takes none"), wrong.getMessage());
	}

	// --- the ReqIF generator (#512) ------------------------------------------------------------

	@Test
	void theReqifGeneratorWritesAValidReqifFile() throws Exception {
		ResponseEntity<?> response = run(generator(REQIF));
		assertEquals("application/reqif+xml;charset=UTF-8",
				response.getHeaders().getContentType().toString());
		assertTrue(response.getHeaders().getFirst("Content-Disposition").endsWith("ReqIF.reqif\""));
		String reqif = body(response);
		com.rreganjr.requel.project.report.ReqifSchema.validate(reqif);
		assertTrue(reqif.contains("<TITLE>" + project.getName() + "</TITLE>"), reqif);
		assertTrue(reqif.matches("(?s).*<SPEC-OBJECT IDENTIFIER=\"UC-" + RND + "\" .*"),
				"a use case is a spec object identified by its key");
		assertTrue(reqif.contains("RQ-RT-USECASE-SCENARIO"), "the use case's scenarios are related");
	}

	@Test
	void theRunTimeIsSetByRequelAndOnlyItChanges() throws Exception {
		String first = body(run(generator(REQIF)));
		java.util.regex.Matcher at = java.util.regex.Pattern
				.compile("<CREATION-TIME>([^<]+)</CREATION-TIME>").matcher(first);
		assertTrue(at.find(), first);
		java.time.Instant generated = java.time.Instant.parse(at.group(1));
		assertTrue(Math.abs(java.time.Duration.between(generated, java.time.Instant.now()).toMinutes()) < 5,
				"generatedAt is the run time: " + generated);
		Thread.sleep(1100);
		String second = body(run(generator(REQIF)));
		assertEquals(first.replace(at.group(1), "T"), second.replaceAll(
				"\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z", "T"), "only the run time differs");

		assertEquals("generatedAt is set by Requel and can't be given.", ((ErrorResponse) run(
				generator(GHERKIN), "generatedAt", "x").getBody()).message());
		assertEquals(List.of(), ProjectQueryController
				.toReportGeneratorSummaryDto(generator(REQIF)).parameters());
	}

	// --- bundled generators --------------------------------------------------------------------

	@Test
	void aNewProjectGetsEveryBundledGeneratorKeyed() {
		Map<String, String> keyed = inTransaction(() -> reloaded().getReportGenerators().stream()
				.filter(r -> r.getBuiltinKey() != null)
				.collect(Collectors.toMap(ReportGenerator::getBuiltinKey, ReportGenerator::getName)));
		assertEquals(Map.of(HTML, "HTML Specification", TICKET, "Ticket (Markdown)", GHERKIN,
				"Gherkin Features", REQIF, "ReqIF", EARS, "Requirements (EARS)", AGENTS, "AGENTS", DSL, "Structurizr DSL",
				DESIGN, "design", TASKS, "tasks"), keyed);
	}

	@Test
	void newTextDetachesABundledGeneratorAndARenameDoesNot() throws Exception {
		ReportGenerator html = generator(HTML);
		EditReportGeneratorCommand rename = getProjectCommandFactory().newEditReportGeneratorCommand();
		rename.setEditedBy(admin);
		rename.setProjectOrDomain(project);
		rename.setReportGenerator(html);
		rename.setName("Spec");
		rename.setText(html.getText());
		getCommandHandler().execute(rename);
		assertEquals(HTML, inTransaction(() -> getProjectRepository()
				.findById(ReportGenerator.class, html.getId()).getBuiltinKey()));

		EditReportGeneratorCommand edit = getProjectCommandFactory().newEditReportGeneratorCommand();
		edit.setEditedBy(admin);
		edit.setProjectOrDomain(project);
		edit.setReportGenerator(getProjectRepository().findById(ReportGenerator.class, html.getId()));
		edit.setText(html.getText() + "<!-- mine -->");
		getCommandHandler().execute(edit);
		assertNull(inTransaction(() -> getProjectRepository()
				.findById(ReportGenerator.class, html.getId()).getBuiltinKey()));
	}

	@Test
	void theUpgraderAdoptsUneditedCopiesAddsMissingOnesAndLeavesEditedOnes() throws Exception {
		// A project from before #275: an unkeyed CRLF copy of the HTML bundle, no ticket generator.
		ReportGenerator html = generator(HTML);
		inTransaction(() -> {
			ReportGeneratorImpl impl = (ReportGeneratorImpl) getProjectRepository()
					.findById(ReportGenerator.class, html.getId());
			impl.setBuiltinKey(null);
			impl.setText(BuiltinReportGenerators.PROJECT_HTML.text().replace("\n", "\r\n"));
			return null;
		});
		DeleteReportGeneratorCommand delete = getProjectCommandFactory()
				.newDeleteReportGeneratorCommand();
		delete.setEditedBy(admin);
		delete.setReportGenerator(generator(TICKET));
		getCommandHandler().execute(delete);
		DeleteReportGeneratorCommand deleteGherkin = getProjectCommandFactory()
				.newDeleteReportGeneratorCommand();
		deleteGherkin.setEditedBy(admin);
		deleteGherkin.setReportGenerator(generator(GHERKIN));
		getCommandHandler().execute(deleteGherkin);
		DeleteReportGeneratorCommand deleteReqif = getProjectCommandFactory()
				.newDeleteReportGeneratorCommand();
		deleteReqif.setEditedBy(admin);
		deleteReqif.setReportGenerator(generator(REQIF));
		getCommandHandler().execute(deleteReqif);
		DeleteReportGeneratorCommand deleteEars = getProjectCommandFactory()
				.newDeleteReportGeneratorCommand();
		deleteEars.setEditedBy(admin);
		deleteEars.setReportGenerator(generator(EARS));
		getCommandHandler().execute(deleteEars);
		DeleteReportGeneratorCommand deleteAgents = getProjectCommandFactory()
				.newDeleteReportGeneratorCommand();
		deleteAgents.setEditedBy(admin);
		deleteAgents.setReportGenerator(generator(AGENTS));
		getCommandHandler().execute(deleteAgents);
		// And a second project whose HTML copy was edited.
		Project other = createProject("emit-edited-" + System.nanoTime());
		Long editedId = inTransaction(() -> {
			ReportGeneratorImpl impl = (ReportGeneratorImpl) getProjectRepository()
					.findProjectByName(other.getName()).getReportGenerators().stream()
					.filter(r -> HTML.equals(r.getBuiltinKey())).findFirst().orElseThrow();
			impl.setBuiltinKey(null);
			impl.setText(impl.getText() + "<!-- edited -->");
			return impl.getId();
		});

		upgrader().initialize();
		upgrader().initialize(); // idempotent

		List<String> keys = inTransaction(() -> reloaded().getReportGenerators().stream()
				.map(ReportGenerator::getBuiltinKey).sorted().toList());
		assertEquals(List.of(AGENTS, DESIGN, GHERKIN, HTML, REQIF, EARS, DSL, TASKS, TICKET), keys,
				"adopted the copy, added the ticket, Gherkin, ReqIF, EARS, AGENTS and Structurizr DSL generators once each");
		assertNull(inTransaction(() -> getProjectRepository()
				.findById(ReportGenerator.class, editedId).getBuiltinKey()), "edited copy left alone");
	}

	// --- export ------------------------------------------------------------------------------

	@Test
	void anExportRoundTripKeepsBundledKeysAndAdditionalScenarios() throws Exception {
		byte[] xml = export(project);
		String text = new String(xml, StandardCharsets.UTF_8);
		assertTrue(text.contains("builtin=\"" + TICKET + "\""), "the export carries the key");
		assertTrue(text.contains("<additionalScenarios>"), "and the additional scenarios");

		ImportProjectCommand command = getProjectCommandFactory().newImportProjectCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(admin);
		String importedName = "emit-imported-" + System.nanoTime();
		command.setName(importedName);
		command.setInputStream(new ByteArrayInputStream(xml));
		getCommandHandler().execute(command);

		inTransaction(() -> {
			Project imported = getProjectRepository().findProjectByName(importedName);
			assertEquals(Set.of(HTML, TICKET, GHERKIN, REQIF, EARS, AGENTS, DSL, DESIGN, TASKS), imported.getReportGenerators().stream()
					.map(ReportGenerator::getBuiltinKey).collect(Collectors.toSet()),
					"keys kept and no duplicate bundled generators added");
			UseCase importedUseCase = imported.getUseCases().stream()
					.filter(u -> u.getName().equals(useCase.getName())).findFirst().orElseThrow();
			assertEquals(List.of(additional.getName()), importedUseCase.getAdditionalScenarios()
					.stream().map(Scenario::getName).toList());
			return null;
		});
	}

	@Test
	void anIssueStaleOnAnEntityCarriesItInTheExport() throws Exception {
		ensureDictionaryLoaded();
		// "groal" is a deliberate misspelling: the legacy lexical assistant raises a finding on it.
		Goal groal = goal("Hand-over groal " + System.nanoTime(), "a clear requirement.");
		runLatestQueuedRun(groal.getId());
		Long issueId = inTransaction(() -> getProjectRepository().findById(Goal.class, groal.getId())
				.getAnnotations().stream()
				.filter(a -> a.getText() != null && a.getText().contains("groal"))
				.map(a -> a.getId()).findFirst()
				.orElseThrow(() -> new AssertionError("expected a finding on 'groal'")));
		String staleOn = "staleOn=\"GOL_" + groal.getId() + "\"";
		assertFalse(annotationElement(export(project), issueId).contains("staleOn"),
				"fresh right after the run");

		editGoalText(groal, "a clearer requirement.");
		assertTrue(annotationElement(export(project), issueId).contains(staleOn),
				"the edit makes it stale on that goal");
	}

	// --- helpers -------------------------------------------------------------------------------

	/** The opening tag of the exported annotation with this id. */
	private static String annotationElement(byte[] xml, Long annotationId) {
		String text = new String(xml, StandardCharsets.UTF_8);
		int at = text.indexOf("id=\"ANN_" + annotationId + "\"");
		assertTrue(at >= 0, "annotation " + annotationId + " is in the export");
		return text.substring(text.lastIndexOf('<', at), text.indexOf('>', at) + 1);
	}

	private void runLatestQueuedRun(Long goalId) {
		com.rreganjr.requel.assistant.core.persistence.AssistantRunEntity queued = assistantRunRepository
				.findAll().stream()
				.filter(run -> "Goal".equals(run.getTargetType()) && goalId.equals(run.getTargetId())
						&& "QUEUED".equals(run.getStatus()))
				.reduce((first, second) -> second)
				.orElseThrow(() -> new AssertionError("no QUEUED assistant run for the goal"));
		assistantRunWorker.run(queued.getRunId());
	}

	/**
	 * The call inside a transaction, as open-session-in-view gives a real request, rolled back
	 * because a run only reads (and a failing one leaves the transaction rollback-only).
	 */
	private ResponseEntity<?> run(ReportGenerator generator) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			status.setRollbackOnly();
			return projectQueryController.runReport(project.getName(), generator.getId().toString(), null);
		});
	}

	/** #496: a run with query parameters, each given once unless listed twice. */
	private ResponseEntity<?> run(ReportGenerator generator, String... nameValues) {
		org.springframework.util.LinkedMultiValueMap<String, String> params =
				new org.springframework.util.LinkedMultiValueMap<>();
		for (int i = 0; i < nameValues.length; i += 2) {
			params.add(nameValues[i], nameValues[i + 1]);
		}
		return new TransactionTemplate(transactionManager).execute(status -> {
			status.setRollbackOnly();
			return projectQueryController.runReport(project.getName(), generator.getId().toString(), params);
		});
	}

	/** #496: the gateway's report-run read, by id, key or name. */
	private com.rreganjr.requel.service.api.dto.ReportOutputDto output(String generator,
			Map<String, List<String>> params) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			status.setRollbackOnly();
			try {
				return projectQueryController.runReportOutput(project.getName(), generator, params);
			} catch (RuntimeException e) {
				throw e;
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	/** #496: the Gherkin document, read back with the Cucumber parser; fails on a parse error. */
	private static io.cucumber.messages.types.Feature parseGherkin(String text) {
		List<io.cucumber.messages.types.Envelope> envelopes = io.cucumber.gherkin.GherkinParser
				.builder().includeSource(false).includePickles(false).build()
				.parse("requel.feature", text.getBytes(StandardCharsets.UTF_8)).toList();
		envelopes.stream().flatMap(e -> e.getParseError().stream()).findFirst()
				.ifPresent(e -> { throw new AssertionError(e.getMessage() + "\n" + text); });
		return envelopes.stream().flatMap(e -> e.getGherkinDocument().stream())
				.flatMap(d -> d.getFeature().stream()).findFirst()
				.orElseThrow(() -> new AssertionError("no feature in\n" + text));
	}

	private static String body(ResponseEntity<?> response) {
		assertEquals(200, response.getStatusCode().value(), String.valueOf(response.getBody()));
		return new String((byte[]) response.getBody(), StandardCharsets.UTF_8);
	}

	private static byte[] bytes(ResponseEntity<?> response) {
		assertEquals(200, response.getStatusCode().value(), String.valueOf(response.getBody()));
		return (byte[]) response.getBody();
	}

	private static String version(String rendered) {
		int at = rendered.indexOf("version: ");
		assertTrue(at >= 0, rendered);
		int from = at + "version: ".length();
		int to = from;
		while (to < rendered.length() && Character.isLetterOrDigit(rendered.charAt(to))) {
			to++;
		}
		return rendered.substring(from, to);
	}

	/**
	 * The export files in the folder that weren't there before and stay there. #695: a test in the other
	 * JVM can have an export of its own in the same folder for a moment, so a new file gets time to go.
	 */
	private static Set<String> leftBehind(File dir, Set<String> before) throws InterruptedException {
		Set<String> left = new HashSet<>(exportFiles(dir));
		left.removeAll(before);
		for (int i = 0; i < 50 && !left.isEmpty(); i++) {
			Thread.sleep(100);
			left.retainAll(exportFiles(dir));
		}
		return left;
	}

	private static Set<String> exportFiles(File dir) {
		String[] names = dir.list((d, name) -> name.startsWith("projectExport")
				&& name.endsWith(".xml"));
		return names == null ? Set.of() : Set.of(names);
	}

	private ReportGenerator generator(String key) {
		return inTransaction(() -> reloaded().getReportGenerators().stream()
				.filter(r -> key.equals(r.getBuiltinKey())).findFirst()
				.orElseThrow(() -> new AssertionError("no bundled generator " + key)));
	}

	private Project reloaded() {
		return getProjectRepository().findProjectByName(project.getName());
	}

	private BuiltinReportGeneratorUpgrader upgrader() {
		return applicationContext.getBean(BuiltinReportGeneratorUpgrader.class);
	}

	private byte[] export(Project exported) {
		return inTransaction(() -> {
			try {
				ExportProjectCommand command = getProjectCommandFactory().newExportProjectCommand();
				command.setProject(getProjectRepository().findProjectByName(exported.getName()));
				ByteArrayOutputStream out = new ByteArrayOutputStream();
				command.setOutputStream(out);
				getCommandHandler().execute(command);
				return out.toByteArray();
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	private <T> T inTransaction(Supplier<T> work) {
		return new TransactionTemplate(transactionManager).execute(status -> work.get());
	}

	private Project createProject(String name) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(name);
		cmd.setText("emit integration test");
		cmd.setOrganizationName("EmitOrg-" + System.nanoTime());
		return getCommandHandler().execute(cmd).getProject();
	}

	private ReportGenerator createGenerator(String name, String text, String key) throws Exception {
		EditReportGeneratorCommand cmd = getProjectCommandFactory().newEditReportGeneratorCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText(text);
		if (key != null) {
			cmd.setBuiltinKey(key);
		}
		return getCommandHandler().execute(cmd).getReportGenerator();
	}

	private Goal goal(String name, String text) throws Exception {
		EditGoalCommand cmd = getProjectCommandFactory().newEditGoalCommand();
		cmd.setEditedBy(admin);
		cmd.setGoalContainer(project);
		cmd.setName(name);
		cmd.setText(text);
		return getCommandHandler().execute(cmd).getGoal();
	}

	private void editGoalText(Goal goal, String text) throws Exception {
		EditGoalCommand cmd = getProjectCommandFactory().newEditGoalCommand();
		cmd.setEditedBy(admin);
		cmd.setGoal(getProjectRepository().findById(Goal.class, goal.getId()));
		cmd.setText(text);
		getCommandHandler().execute(cmd);
	}

	private Actor actor(String name, String text) throws Exception {
		EditActorCommand cmd = getProjectCommandFactory().newEditActorCommand();
		cmd.setEditedBy(admin);
		cmd.setActorContainer(project);
		cmd.setName(name);
		cmd.setText(text);
		return getCommandHandler().execute(cmd).getActor();
	}

	private EditScenarioStepCommand newStep(String name) {
		EditScenarioStepCommand cmd = getProjectCommandFactory().newEditScenarioStepCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText("Text for " + name);
		cmd.setScenarioTypeName(ScenarioType.Primary.name());
		return cmd;
	}

	private EditScenarioStepCommand existingStep(com.rreganjr.requel.project.Step step) {
		EditScenarioStepCommand cmd = getProjectCommandFactory().newEditScenarioStepCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setStep(step);
		return cmd;
	}

	private UseCase useCase(String name, String text, String primaryActorName, String... stepNames)
			throws Exception {
		List<EditScenarioStepCommand> steps = new ArrayList<>();
		for (String stepName : stepNames) {
			steps.add(newStep(stepName));
		}
		EditUseCaseCommand cmd = getProjectCommandFactory().newEditUseCaseCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText(text);
		cmd.setPrimaryActorName(primaryActorName);
		cmd.setStepCommands(steps);
		return getCommandHandler().execute(cmd).getUseCase();
	}

	private Scenario scenario(String name, List<EditScenarioStepCommand> steps) throws Exception {
		EditScenarioCommand cmd = getProjectCommandFactory().newEditScenarioCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText("Scenario " + name);
		cmd.setScenarioTypeName(ScenarioType.Primary.name());
		cmd.setStepCommands(steps);
		return getCommandHandler().execute(cmd).getScenario();
	}

	private void addScenario(UseCase target, Scenario scenario) throws Exception {
		AddScenarioToUseCaseCommand cmd = getProjectCommandFactory().newAddScenarioToUseCaseCommand();
		cmd.setEditedBy(admin);
		cmd.setUseCase(target);
		cmd.setScenario(scenario);
		getCommandHandler().execute(cmd);
	}

	private GlossaryTerm term(String name, String text, GlossaryTerm canonical) throws Exception {
		EditGlossaryTermCommand cmd = getProjectCommandFactory().newEditGlossaryTermCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText(text);
		if (canonical != null) {
			cmd.setCanonicalTerm(canonical);
		}
		return getCommandHandler().execute(cmd).getGlossaryTerm();
	}

	private void issue(Goal goal, String text, IssueSeverity severity) throws Exception {
		EditIssueCommand cmd = getAnnotationCommandFactory().newEditIssueCommand();
		cmd.setEditedBy(admin);
		cmd.setGroupingObject(project);
		cmd.setAnnotatable(goal);
		cmd.setText(text);
		cmd.setMustBeResolved(true);
		cmd.setSeverity(severity);
		getCommandHandler().execute(cmd);
	}
}
