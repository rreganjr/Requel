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

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.annotation.Note;
import com.rreganjr.requel.assistant.core.AssistantRunWorker;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.dev.DevImportFixtureController;
import com.rreganjr.requel.service.docimport.DocumentImportService;
import com.rreganjr.requel.service.query.diagram.C4Workspace;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #587: proposing a C4 model from the requirements, end to end on H2 with a fake CLI provider
 * giving a fixed reply: the start reads the requirements, the run parses the proposal, and the
 * apply creates the elements and relationships with provenance and a note each.
 */
@EnabledOnOs({ OS.LINUX, OS.MAC })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestPropertySource(properties = {
		"requel.ai.enabled=true",
		"requel.ai.provider=cli",
		"requel.ai.model=claude-cli",
		"spring.ai.model.chat=none",
		"requel.ai.cli.output-format=claude-json",
		"requel.ai.cli.timeout=30s" })
public class ModelProposalIT extends AbstractIntegrationTestCase {

	private static final Path FAKE_CLI_DIR = createFakeCli();
	private static final String TITLE = DocumentImportService.DEFAULT_MODEL_TITLE;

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
	private PlatformTransactionManager transactionManager;
	@Autowired
	private com.fasterxml.jackson.databind.ObjectMapper springObjectMapper;

	private final ObjectMapper objectMapper = new ObjectMapper();
	private String noModelRights;

	@BeforeAll
	void users() throws Exception {
		initializeBaselineData();
		noModelRights = "model-no-rights-" + System.currentTimeMillis();
		createUser(noModelRights);
	}

	@AfterEach
	void reset() throws IOException {
		SecurityContextHolder.clearContext();
		Files.deleteIfExists(FAKE_CLI_DIR.resolve("prompt"));
	}

	/**
	 * AC1: the sample without its solution model, and the spike's model as the reply. Accepting
	 * every candidate creates it all, and the result draws the views the full sample does.
	 */
	@Test
	void aFixedProposalOnTheSampleAcceptsCleanlyAndRebuildsItsModel() throws Exception {
		String projectName = importSample(true);
		reply(spike(projectName, keyOf(projectName, "Project User")));

		ImportSessionDto session = propose(projectName);

		assertEquals("READY", session.status(), session.errorSummary());
		assertEquals("MODEL", session.mode());
		assertEquals(14, session.candidates().size());
		String prompt = prompt();
		assertThat(prompt).contains("MODEL_PROPOSE").contains("# Requirements of " + projectName)
				.contains("## Use cases").contains("Primary actor: ")
				.contains("[" + keyOf(projectName, "Project User") + "] Project User")
				.contains("\"SolutionElement\"");
		ImportCandidateDto web = byName(session, "Web application");
		assertEquals("SolutionElement", web.entityType());
		assertEquals("CONTAINER", web.payload().get("kind"));
		assertEquals("Requel", web.payload().get("parent"));
		assertEquals("People work in screens.", web.reason());
		assertEquals(List.of(keyOf(projectName, "Project User")), web.sources());
		assertThat(web.sourcesFound()).isTrue();
		assertEquals(List.of("technology"), web.invented());
		assertThat(web.inferred()).isTrue();
		ImportCandidateDto uses = byName(session, "Project User → Web application");
		assertEquals("ModelRelationship", uses.entityType());
		assertThat(uses.invented()).isEmpty();
		assertThat(uses.inferred()).isFalse();

		decide(projectName, session, ids(session), "ACCEPTED");
		ApplyDocumentImportResultDto result = apply(projectName, session);

		assertThat(result.candidates()).allSatisfy(c -> assertThat(c.applyStatus())
				.as(c.name() + ": " + c.applyMessage()).isEqualTo("CREATED"));
		assertEquals(14, result.created());
		assertEquals(outline(importSample(false)), outline(projectName),
				"the proposal rebuilds the sample's model");
		assertEquals(2, (int) read(projectName, p -> p.getModelRelationships().stream()
				.filter(r -> r.getName().equals("Project User → Web application")).findFirst()
				.orElseThrow().getUseCases().size()), "the use cases it realizes are cited");
		assertEquals(14, queryGateway.findEntitiesBySource(projectName,
				DocumentImportService.MODEL_SOURCE_SYSTEM, TITLE, null).links().size());
		String note = read(projectName, p -> notes(p.getSolutionElements().stream()
				.filter(e -> e.getName().equals("Web application")).findFirst().orElseThrow()));
		assertEquals("Proposed from the requirements (C4 model). People work in screens. From: "
				+ keyOf(projectName, "Project User") + ". Invented: technology (no requirement"
				+ " states it).", note);
		List<String> allNotes = read(projectName, p -> p.getSolutionElements().stream()
				.map(e -> notes(e)).toList());
		assertThat(allNotes).allSatisfy(n -> assertThat(n).startsWith("Proposed from the requirements"));
	}

	/** Proposing what the project already has links it, changes nothing and adds no duplicate. */
	@Test
	void onTheFullSampleTheSameProposalLinksWhatIsThereAndAddsNothing() throws Exception {
		String projectName = importSample(false);
		List<String> before = outline(projectName);
		reply(spike(projectName, keyOf(projectName, "Project User")));
		ImportSessionDto session = propose(projectName);
		assertEquals("READY", session.status(), session.errorSummary());
		assertThat(byName(session, "API").matchedEntityId()).as("shown as already there").isNotNull();

		decide(projectName, session, ids(session), "ACCEPTED");
		ApplyDocumentImportResultDto result = apply(projectName, session);

		assertThat(result.candidates()).allSatisfy(c -> {
			assertThat(c.applyStatus()).as(c.name() + ": " + c.applyMessage()).isEqualTo("UNCHANGED");
			assertThat(c.applyMessage()).startsWith("Already in the project");
		});
		assertEquals(before, outline(projectName));
		assertEquals(14, queryGateway.findEntitiesBySource(projectName,
				DocumentImportService.MODEL_SOURCE_SYSTEM, TITLE, null).links().size(),
				"each is linked to the proposal");
	}

	/** AC2: rejecting every candidate leaves no element, relationship, note or link. */
	@Test
	void rejectedCandidatesLeaveNothingBehind() throws Exception {
		String projectName = importSample(true);
		reply(spike(projectName, keyOf(projectName, "Project User")));
		ImportSessionDto session = propose(projectName);

		decide(projectName, session, ids(session), "REJECTED");
		ApplyDocumentImportResultDto result = apply(projectName, session);

		assertEquals(0, result.created());
		assertEquals(0, (int) read(projectName, p -> p.getSolutionElements().size()));
		assertEquals(0, (int) read(projectName, p -> p.getModelRelationships().size()));
		var sources = queryGateway.findEntitiesBySource(projectName,
				DocumentImportService.MODEL_SOURCE_SYSTEM, TITLE, null);
		assertThat(sources == null ? List.of() : sources.links()).isEmpty();
	}

	/**
	 * A relationship whose end was rejected fails with why, and the rest apply; a cited key that
	 * isn't in the requirements is flagged.
	 */
	@Test
	void aRelationshipToARejectedElementFailsAndTheRestApply() throws Exception {
		String projectName = importSample(true);
		List<Map<String, Object>> candidates = spike(projectName, "UC-ZZZZZZ");
		reply(candidates);
		ImportSessionDto session = propose(projectName);
		assertThat(byName(session, "Web application").sourcesFound()).isFalse();

		Long api = byName(session, "API").id();
		decide(projectName, session, ids(session).stream().filter(id -> !id.equals(api)).toList(),
				"ACCEPTED");
		decide(projectName, session, List.of(api), "REJECTED");
		ApplyDocumentImportResultDto result = apply(projectName, session);

		Map<String, String> statuses = result.candidates().stream()
				.collect(Collectors.toMap(ImportCandidateDto::name, ImportCandidateDto::applyStatus));
		assertEquals("FAILED", statuses.get("Web application → API"));
		assertThat(byName(result.candidates(), "Web application → API").applyMessage())
				.isEqualTo("Not in the project: API. Accept it too, or add it first.");
		assertEquals(4, statuses.values().stream().filter("FAILED"::equals).count(),
				"the four relationships to or from the API");
		assertEquals(9, result.created());
		assertEquals(5, (int) read(projectName, p -> p.getSolutionElements().size()));
	}

	/**
	 * The dev fixture's model proposal (what e2e reviews) applies cleanly on the sample without
	 * its model: the system named for the project, two containers, an external system, and the
	 * relationships from the first actor and between the containers.
	 */
	@Test
	void theDevFixturesModelProposalAppliesCleanly() throws Exception {
		String projectName = importSample(true);
		DevImportFixtureController fixture = new DevImportFixtureController(store,
				getProjectRepository(), springObjectMapper);
		Long sessionId = new TransactionTemplate(transactionManager).execute(s -> (Long) fixture
				.createFixture(projectName, "Tool library", "MODEL").getBody().get("sessionId"));
		authenticate("admin");
		ImportSessionDto session = queryGateway.getImportSession(projectName, sessionId);
		assertEquals("READY", session.status());
		assertEquals("C4 model", session.sourceTitle());
		assertEquals(6, session.candidates().size());
		assertThat(byName(session, "Web application").invented()).containsExactly("technology");
		assertThat(byName(session, "Web application").sourcesFound()).isTrue();

		decide(projectName, session, ids(session), "ACCEPTED");
		ApplyDocumentImportResultDto result = apply(projectName, session);

		assertThat(result.candidates()).allSatisfy(c -> assertThat(c.applyStatus())
				.as(c.name() + ": " + c.applyMessage()).isEqualTo("CREATED"));
		assertEquals(4, (int) read(projectName, p -> p.getSolutionElements().size()));
	}

	/**
	 * What a candidate names but the project lacks: an actor end fails it, a use case is left
	 * uncited and said so. Text sent with a model proposal is refused.
	 */
	@Test
	void namesWhatItCouldNotFind() throws Exception {
		String projectName = importSample(true);
		authenticate("admin");
		GatewayException withText = assertThrows(GatewayException.class, () -> gateway.execute(
				new GatewayRequest("StartDocumentImport", Map.of("projectName", projectName,
						"mode", "MODEL", "text", "my own requirements"))));
		assertThat(withText.getMessage()).contains("send no text or file");

		List<Map<String, Object>> candidates = new ArrayList<>();
		candidates.add(element("Requel", "The system.", "SYSTEM", null, null, false));
		candidates.add(element("Web application", "Screens.", "CONTAINER", "Requel", null, false));
		candidates.add(relationship("Actor", "Nobody", "Web application", "Uses", null, List.of()));
		candidates.add(relationship("Actor", "Project User", "Web application", "Uses", null,
				List.of("No such use case")));
		reply(candidates);
		ImportSessionDto session = propose(projectName);
		decide(projectName, session, ids(session), "ACCEPTED");

		ApplyDocumentImportResultDto result = apply(projectName, session);

		ImportCandidateDto nobody = byName(result.candidates(), "Nobody → Web application");
		assertEquals("FAILED", nobody.applyStatus());
		assertEquals("Not in the project: actor Nobody.", nobody.applyMessage());
		ImportCandidateDto uses = byName(result.candidates(), "Project User → Web application");
		assertEquals("CREATED", uses.applyStatus());
		assertThat(uses.applyMessage()).contains("Not in the project, so not cited: use case No such"
				+ " use case.");
	}

	/** Nothing to propose from: refused before any call. */
	@Test
	void aProjectWithNoUseCasesIsRefused() throws Exception {
		String projectName = newProject();
		authenticate("admin");
		GatewayException refused = assertThrows(GatewayException.class, () -> start(projectName));
		assertThat(refused.getMessage()).contains(DocumentImportService.NO_USE_CASES);
		assertThat(Files.exists(FAKE_CLI_DIR.resolve("prompt"))).isFalse();
	}

	/**
	 * A reviewer without Edit on solution elements has them refused; nothing is half made. (Edit
	 * on actors, or on use cases, implies it, so this one edits neither.)
	 */
	@Test
	void withoutEditOnTheModelTheCandidatesAreRefused() throws Exception {
		String projectName = importSample(true);
		addStakeholder(projectName, noModelRights, keys(StakeholderPermissionType.Edit,
				Project.class, Goal.class, GlossaryTerm.class, Story.class));
		reply(spike(projectName, keyOf(projectName, "Project User")));
		ImportSessionDto session = propose(projectName, noModelRights);
		decide(projectName, session, ids(session), "ACCEPTED");

		ApplyDocumentImportResultDto result = apply(projectName, session);

		assertThat(byName(result.candidates(), "Requel").applyStatus()).isEqualTo("REFUSED");
		assertEquals(0, result.created());
		assertEquals(0, (int) read(projectName, p -> p.getSolutionElements().size()));
	}

	// ---- helpers ---------------------------------------------------------------------------------

	/**
	 * The #383 spike's model, as the sample holds it: Requel with four containers, an external
	 * Email system, and eight relationships, the first citing the two use cases. The Web
	 * application cites {@code key} and says its technology is invented.
	 */
	private List<Map<String, Object>> spike(String projectName, String key) {
		List<String> useCases = read(projectName, p -> p.getUseCases().stream().map(UseCase::getName)
				.sorted().toList());
		List<Map<String, Object>> c = new ArrayList<>();
		c.add(element("Requel", "A collaborative system for the elicitation and analysis of"
				+ " requirements facilitated by automated assistants.", "SYSTEM", null, null, false));
		c.add(element("Email", "Delivers account and change notifications.", "SYSTEM", null, null,
				true));
		Map<String, Object> web = element("Web application", "The screens project users and"
				+ " administrators work in.", "CONTAINER", "Requel", "Angular", false);
		web.put("reason", "People work in screens.");
		web.put("sources", List.of(key.toLowerCase()));
		web.put("invented", List.of("technology", "guess"));
		c.add(web);
		c.add(element("API", "Commands and queries over the requirements; runs the assistants.",
				"CONTAINER", "Requel", "Java, Spring Boot", false));
		c.add(element("Automated Assistant", "Analyzes requirements as they are added and adds"
				+ " issues and notes.", "CONTAINER", "Requel", "Java, NLP", false));
		c.add(element("Database", "Projects, requirements, annotations and users.", "CONTAINER",
				"Requel", "MySQL", false));
		c.add(relationship("Actor", "Project User", "Web application", "Creates projects and"
				+ " requirements, discusses issues, logs in", "HTTPS", useCases));
		c.add(relationship("Actor", "System Admin", "Web application", "Creates users and manages"
				+ " their permissions", "HTTPS", List.of()));
		c.add(relationship("SolutionElement", "Web application", "API", "Calls", "JSON/HTTPS",
				List.of()));
		c.add(relationship("SolutionElement", "API", "Database", "Reads and writes", "JDBC",
				List.of()));
		c.add(relationship("SolutionElement", "API", "Automated Assistant", "Runs after each change",
				null, List.of()));
		c.add(relationship("SolutionElement", "Automated Assistant", "Database", "Adds issues and"
				+ " notes", "JDBC", List.of()));
		c.add(relationship("SolutionElement", "API", "Email", "Sends account and change"
				+ " notifications", "SMTP", List.of()));
		Map<String, Object> delivers = relationship("SolutionElement", "Email", "Project User",
				"Delivers notifications to", null, List.of());
		((Map<String, Object>) delivers.get("to")).put("type", "Actor");
		c.add(delivers);
		return c;
	}

	private static Map<String, Object> element(String name, String text, String kind,
			String parent, String technology, boolean external) {
		Map<String, Object> c = candidate("SolutionElement", name, text);
		c.put("kind", kind);
		c.put("parent", parent);
		c.put("technology", technology);
		c.put("external", external);
		c.put("from", end(null, null));
		c.put("to", end(null, null));
		return c;
	}

	private static Map<String, Object> relationship(String fromType, String from, String to,
			String text, String technology, List<String> useCases) {
		Map<String, Object> c = candidate("ModelRelationship", from + " → " + to, text);
		c.put("kind", null);
		c.put("parent", null);
		c.put("technology", technology);
		c.put("external", false);
		c.put("from", end(fromType, from));
		c.put("to", end("SolutionElement", to));
		c.put("useCases", useCases);
		return c;
	}

	private static Map<String, Object> candidate(String type, String name, String text) {
		Map<String, Object> c = new LinkedHashMap<>();
		c.put("type", type);
		c.put("name", name);
		c.put("text", text);
		c.put("useCases", List.of());
		c.put("reason", "The spike has it.");
		c.put("sources", List.of());
		c.put("invented", List.of());
		return c;
	}

	private static Map<String, Object> end(String type, String name) {
		Map<String, Object> end = new HashMap<>();
		end.put("type", type);
		end.put("name", name);
		return end;
	}

	private void reply(List<Map<String, Object>> candidates) throws IOException {
		String reply = objectMapper.writeValueAsString(Map.of("candidates", candidates,
				"warnings", List.of()));
		Files.writeString(FAKE_CLI_DIR.resolve("reply.json"), objectMapper.writeValueAsString(
				Map.of("type", "result", "is_error", false, "result", reply,
						"total_cost_usd", 0.001,
						"usage", Map.of("input_tokens", 100, "output_tokens", 20))));
	}

	private ImportSessionDto propose(String projectName) throws Exception {
		return propose(projectName, "admin");
	}

	/** Start a model proposal as {@code username}, run it, and read the session. */
	private ImportSessionDto propose(String projectName, String username) throws Exception {
		authenticate(username);
		ImportSessionDto started = start(projectName);
		assertEquals("EXTRACTING", started.status());
		String runId = store.find(started.id()).orElseThrow().getRunId();
		assistantRunWorker.run(UUID.fromString(runId));
		return queryGateway.getImportSession(projectName, started.id());
	}

	private ImportSessionDto start(String projectName) throws GatewayException {
		return (ImportSessionDto) gateway.execute(new GatewayRequest("StartDocumentImport",
				Map.of("projectName", projectName, "mode", "MODEL"))).result();
	}

	private void decide(String projectName, ImportSessionDto session, List<Long> ids,
			String decision) throws GatewayException {
		gateway.execute(new GatewayRequest("DecideImportCandidates", Map.of("projectName",
				projectName, "sessionId", session.id(), "candidateIds", ids, "decision", decision)));
	}

	private ApplyDocumentImportResultDto apply(String projectName, ImportSessionDto session)
			throws GatewayException {
		return (ApplyDocumentImportResultDto) gateway.execute(new GatewayRequest(
				"ApplyDocumentImport", Map.of("projectName", projectName, "sessionId",
						session.id()))).result();
	}

	private static List<Long> ids(ImportSessionDto session) {
		return session.candidates().stream().map(ImportCandidateDto::id).toList();
	}

	private static ImportCandidateDto byName(ImportSessionDto session, String name) {
		return byName(session.candidates(), name);
	}

	private static ImportCandidateDto byName(List<ImportCandidateDto> candidates, String name) {
		return candidates.stream().filter(c -> name.equals(c.name())).findFirst()
				.orElseThrow(() -> new AssertionError("no candidate " + name));
	}

	private String prompt() throws IOException {
		return Files.readString(FAKE_CLI_DIR.resolve("prompt"), StandardCharsets.UTF_8);
	}

	/** The model's outline without the entity keys, which differ between projects. */
	private List<String> outline(String projectName) {
		return read(projectName, p -> C4Workspace.outline(C4Workspace.of(p).workspace()).stream()
				.map(line -> line.replaceAll(" [A-Z]{2}-[0-9A-Z]{6}$", "")).sorted().toList());
	}

	private String keyOf(String projectName, String actorName) {
		return read(projectName, p -> p.getActors().stream().filter(a -> a.getName().equals(actorName))
				.findFirst().orElseThrow().getEntityKey());
	}

	private String notes(ProjectOrDomainEntity entity) {
		return entity.getAnnotations().stream().filter(a -> a instanceof Note).map(a -> a.getText())
				.collect(Collectors.joining(" | "));
	}

	private <T> T read(String projectName, java.util.function.Function<Project, T> work) {
		TransactionTemplate tx = new TransactionTemplate(transactionManager);
		tx.setReadOnly(true);
		return tx.execute(s -> work.apply(getProjectRepository().findProjectByName(projectName)));
	}

	/** The Requel sample, as an admin; {@code withoutModel} strips its solution model first. */
	private String importSample(boolean withoutModel) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		String projectName = "model-sample-" + System.nanoTime();
		String xml;
		try (java.io.InputStream sample = getClass().getClassLoader()
				.getResourceAsStream("doc/samples/Requel.xml")) {
			xml = new String(java.util.Objects.requireNonNull(sample, "doc/samples/Requel.xml")
					.readAllBytes(), StandardCharsets.UTF_8);
		}
		if (withoutModel) {
			xml = xml.replaceAll("(?s)\\s*<solutionElements>.*?</solutionElements>", "")
					.replaceAll("(?s)\\s*<relationships>.*?</relationships>", "");
		}
		ImportProjectCommand command = applicationContext.getBean("importProjectCommand",
				ImportProjectCommand.class);
		command.setAnalysisEnabled(false);
		command.setEditedBy(admin);
		command.setName(projectName);
		command.setInputStream(new java.io.ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
		getCommandHandler().execute(command);
		return projectName;
	}

	private String newProject() throws Exception {
		String name = "model-empty-" + System.nanoTime();
		User admin = getUserRepository().findUserByUsername("admin");
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(name);
		command.setText("Nothing yet");
		command.setOrganizationName("ModelOrg-" + name);
		getCommandHandler().execute(command);
		return name;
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
		cmd.setOrganizationName("ModelTestOrg");
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
	}

	private void addStakeholder(String projectName, String username, Set<String> permissionKeys)
			throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditUserStakeholderCommand cmd = getProjectCommandFactory().newEditUserStakeholderCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(getProjectRepository().findProjectByName(projectName));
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
			Path dir = Files.createTempDirectory("requel-fake-cli-model-");
			dir.toFile().deleteOnExit();
			Path script = dir.resolve("fake-claude");
			Files.writeString(script, String.join("\n",
					"#!/bin/sh",
					"# Fake claude for ModelProposalIT.",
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
