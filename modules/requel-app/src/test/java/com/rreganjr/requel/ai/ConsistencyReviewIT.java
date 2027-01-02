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
package com.rreganjr.requel.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledOnOs;
import org.junit.jupiter.api.condition.OS;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.requel.assistant.AbstractLexicalAssistantTest;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunEntity;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.service.api.dto.GoalDto;
import com.rreganjr.requel.service.api.dto.ScenarioDto;
import com.rreganjr.requel.service.api.dto.UseCaseDto;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * Issue #639, the Consistency review over HTTP: the scope preview is what a run compares, a caller
 * follows the run it started whatever runs after it, an issue is listed once with its items and as
 * it is now, reading needs the project, and running needs {@code Annotation[Edit]} on it. A fake CLI
 * keeps the prompt of an AI review, which names every item that was sent.
 */
@EnabledOnOs({ OS.LINUX, OS.MAC })
@AutoConfigureMockMvc
@TestPropertySource(properties = {
		"requel.ai.enabled=true",
		"requel.ai.provider=cli",
		"requel.ai.model=claude-cli",
		"spring.ai.model.chat=none",
		"requel.ai.cli.output-format=claude-json",
		"requel.ai.cli.timeout=30s" })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class ConsistencyReviewIT extends AbstractLexicalAssistantTest {

	private static final Path FAKE_CLI_DIR = createFakeCli();
	private static final Pattern INDEXED = Pattern.compile("\"ref\"\\s*:\\s*\"(\\w+:[\\w-]+)\"");

	@DynamicPropertySource
	static void cliCommand(DynamicPropertyRegistry registry) {
		registry.add("requel.ai.cli.command", () -> FAKE_CLI_DIR.resolve("fake-claude").toString());
	}

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private CommandGateway gateway;

	private String editorToken;
	private String readerToken;
	private String strangerToken;
	private String editor;
	private String reader;

	@BeforeAll
	void createUsers() throws Exception {
		initializeBaselineData();
		String ts = stamp();
		editor = "review-editor-" + ts;
		reader = "review-reader-" + ts;
		String stranger = "review-stranger-" + ts;
		for (String username : List.of(editor, reader, stranger)) {
			createUser(username);
		}
		editorToken = login(editor);
		readerToken = login(reader);
		strangerToken = login(stranger);
	}

	@BeforeEach
	void signIn() {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("project", null, List.of()));
	}

	@AfterEach
	void signOut() throws IOException {
		SecurityContextHolder.clearContext();
		Files.deleteIfExists(FAKE_CLI_DIR.resolve("prompt"));
	}

	/** The rules differ by kind of set, so each is compared with what its own run sent. */
	@Test
	void theScopePreviewIsWhatARunCompares() throws Exception {
		Project project = reviewedProject("ScopePreview");
		String name = project.getName();
		String ts = stamp();
		GoalDto root = goal(name, "Lend tools " + ts);
		GoalDto parent = goal(name, "Serve members " + ts);
		GoalDto child = goal(name, "Track loans " + ts);
		goal(name, "Unrelated " + ts);
		relate(name, root, parent);
		relate(name, child, root);
		execute("EditStory", Map.of("projectName", name, "name", "A member borrows " + ts, "text",
				"A member borrows a drill.", "storyTypeName", "Success"));
		ScenarioDto inner = scenario(name, "Check the card " + ts,
				List.of(Map.of("name", "scan the card " + ts, "text", "")));
		Long shared = inner.steps().get(0).id();
		String sharedKey = inner.steps().get(0).entityKey();
		UseCaseDto useCase = (UseCaseDto) execute("EditUseCase", Map.of("projectName", name, "name",
				"Borrow a tool " + ts, "primaryActorName", "Member " + ts));
		execute("EditScenario", Map.of("projectName", name, "scenarioId", useCase.scenarioId(),
				"steps", List.of(Map.of("name", "pick a tool " + ts, "text", ""),
						Map.of("stepId", inner.id(), "isScenario", true), Map.of("stepId", shared))));
		execute("AddGoalToGoalContainer", Map.of("projectName", name, "goalId", child.id(),
				"goalContainerId", useCase.id(), "containerType", "UseCase"));
		execute("EditGlossaryTerm", Map.of("projectName", name, "name", "tool " + ts, "text", "x"));

		JsonNode whole = scope(editorToken, project, "PROJECT", null);
		assertThat(sent(project, "PROJECT", null)).isEqualTo(refs(whole)).hasSizeGreaterThan(9);
		assertThat(whole.path("root").path("name").asString()).isEqualTo(name);
		assertThat(types(whole)).containsExactly("Goal", "Story", "Actor", "UseCase", "Scenario",
				"Step", "GlossaryTerm");

		JsonNode ofUseCase = scope(editorToken, project, "USE_CASE", useCase.entityKey());
		assertThat(sent(project, "USE_CASE", useCase.entityKey())).isEqualTo(refs(ofUseCase));
		assertThat(types(ofUseCase)).containsExactly("UseCase", "Actor", "Scenario", "Step");
		assertThat(refs(ofUseCase)).as("a step in two of its scenarios is there once")
				.contains("Step:" + sharedKey, "Scenario:" + inner.entityKey()).hasSize(6);
		assertThat(ofUseCase.path("total").asInt()).isEqualTo(6);

		JsonNode ofGoal = scope(editorToken, project, "GOAL", root.entityKey());
		assertThat(sent(project, "GOAL", root.id().toString())).isEqualTo(refs(ofGoal))
				.containsExactlyInAnyOrder("Goal:" + root.entityKey(), "Goal:" + parent.entityKey(),
						"Goal:" + child.entityKey(), "UseCase:" + useCase.entityKey());
		JsonNode first = ofGoal.path("groups").path(0).path("items").path(0);
		assertThat(first.path("entityKey").asString()).as("the root comes first")
				.isEqualTo(root.entityKey());
		assertThat(ofGoal.path("root")).isEqualTo(first);
	}

	/** Before #639 the project's run lost an issue as soon as a run over one of its goals saw it. */
	@Test
	void aRunKeepsItsIssuesWhateverRunsAfterIt() throws Exception {
		Project project = reviewedProject("ReviewRuns");
		Goal twoWeeks = newGoal(project, projectUser(), "Two-week loans " + stamp(),
				"Every borrowed tool is due back 14 days after checkout.");
		Goal threeWeeks = newGoal(project, projectUser(), "Three-week loans " + stamp(),
				"Every borrowed tool is due back 21 days after checkout.");
		signIn();
		relate(project.getName(), twoWeeks, threeWeeks);

		assertThat(latest(project, "PROJECT", null, "CANDIDATES").getResponse().getStatus())
				.as("never run").isEqualTo(204);
		String first = request(editorToken, project, "PROJECT", null, "CANDIDATES");
		JsonNode queued = run(editorToken, project, first);
		assertThat(queued.path("status").asString()).isEqualTo("QUEUED");
		assertThat(queued.path("issues")).isEmpty();
		assistantRunWorker.run(java.util.UUID.fromString(first));
		String ofGoal = request(editorToken, project, "GOAL", twoWeeks.getId().toString(), "CANDIDATES");
		assistantRunWorker.run(java.util.UUID.fromString(ofGoal));

		for (String runId : List.of(first, ofGoal)) {
			JsonNode run = run(readerToken, project, runId);
			assertThat(run.path("runId").asString()).isEqualTo(runId);
			assertThat(run.path("status").asString()).isEqualTo("SUCCEEDED");
			assertThat(run.path("mode").asString()).isEqualTo("CANDIDATES");
			assertThat(run.path("openIssues").asInt()).isEqualTo(1);
			assertThat(run.path("issuesFound").asInt()).isEqualTo(1);
			assertThat(run.path("issues")).as("one issue, not one for each item").hasSize(1);
			JsonNode issue = run.path("issues").path(0);
			assertThat(issue.path("findingType").asString()).isEqualTo("POSSIBLE_CONFLICT");
			assertThat(issue.path("mustBeResolved").asBoolean()).isFalse();
			assertThat(issue.path("stale").asBoolean()).isFalse();
			assertThat(issue.path("items").findValuesAsString("name"))
					.containsExactlyInAnyOrder(twoWeeks.getName(), threeWeeks.getName());
			assertThat(issue.path("items").findValuesAsString("entityKey")).hasSize(2)
					.allMatch(key -> key.startsWith("GO-"));
		}
		assertThat(run(editorToken, project, first).path("set").asString()).isEqualTo("PROJECT");
		assertThat(run(editorToken, project, ofGoal).path("root").path("name").asString())
				.isEqualTo(twoWeeks.getName());
		assertThat(json(latest(project, "PROJECT", null, "CANDIDATES")).path("runId").asString())
				.isEqualTo(first);
		assertThat(latest(project, "PROJECT", null, "ANALYSIS").getResponse().getStatus())
				.as("the other method has not run").isEqualTo(204);

		// the issue as it is now: stale once an item changes, then resolved, then gone
		editGoal(threeWeeks, projectUser(), threeWeeks.getName(),
				"Every borrowed power tool is due back 21 days after checkout.");
		JsonNode issue = run(editorToken, project, first).path("issues").path(0);
		assertThat(issue.path("stale").asBoolean()).isTrue();
		signIn();
		long issueId = issue.path("id").asLong();
		execute("ResolveIssue", Map.of("projectName", project.getName(), "issueId", issueId,
				"positionId", position(project.getName(), issueId)));
		JsonNode resolved = run(editorToken, project, first);
		assertThat(resolved.path("openIssues").asInt()).isZero();
		assertThat(resolved.path("issues").path(0).path("resolved").asBoolean()).isTrue();
		execute("DeleteIssue", Map.of("projectName", project.getName(), "issueId", issueId));
		JsonNode deleted = run(editorToken, project, first);
		assertThat(deleted.path("issues")).isEmpty();
		assertThat(deleted.path("issuesFound").asInt()).as("not a clean run").isEqualTo(1);
	}

	@Test
	void readingNeedsTheProjectAndRunningNeedsPermissionToWriteIssues() throws Exception {
		Project project = reviewedProject("ReviewAccess");
		Project other = reviewedProject("ReviewOther");
		signIn();
		GoalDto elsewhere = goal(other.getName(), "Elsewhere " + stamp());
		String runId = request(editorToken, project, "PROJECT", null, "CANDIDATES");

		for (String path : List.of("/scope", "/runs/" + runId, "/runs/latest", "/availability", "")) {
			perform(readerToken, get("/api/ai/corpus" + path), project).andExpect(status().isOk());
			perform(strangerToken, get("/api/ai/corpus" + path), project)
					.andExpect(status().isForbidden());
		}
		perform(readerToken, post("/api/ai/corpus"), project).andExpect(status().isForbidden());
		perform(strangerToken, post("/api/ai/corpus"), project).andExpect(status().isForbidden());

		// a run, and a root, of another project
		perform(editorToken, get("/api/ai/corpus/runs/" + runId), other).andExpect(status().isNotFound());
		for (MockHttpServletRequestBuilder request : List.of(get("/api/ai/corpus/scope"),
				get("/api/ai/corpus/runs/latest"), post("/api/ai/corpus"))) {
			perform(editorToken, request.param("set", "GOAL").param("rootId", elsewhere.entityKey()),
					project).andExpect(status().isNotFound());
		}
		perform(editorToken, get("/api/ai/corpus/scope").param("set", "GOAL").param("rootId",
				elsewhere.id().toString()), project).andExpect(status().isBadRequest());

		// callers from before #639 send no set, and the numeric id of a root
		mockMvc.perform(get("/api/ai/corpus").header("Authorization", "Bearer " + editorToken)
				.param("projectId", other.getId().toString()).param("set", "GOAL")
				.param("rootId", elsewhere.id().toString())).andExpect(status().isNoContent());
	}

	// ---- helpers -------------------------------------------------------------------------------

	/** The items an AI review of the set sends, from the prompt of one. */
	private Set<String> sent(Project project, String set, String root) throws Exception {
		Files.deleteIfExists(FAKE_CLI_DIR.resolve("prompt"));
		String runId = request(editorToken, project, set, root, "ANALYSIS");
		assistantRunWorker.run(java.util.UUID.fromString(runId));
		AssistantRunEntity run = assistantRunRepository.findById(runId).orElseThrow();
		assertThat(run.getStatus()).as(run.getErrorSummary()).isEqualTo("SUCCEEDED");
		Matcher matcher = INDEXED.matcher(Files.readString(FAKE_CLI_DIR.resolve("prompt")));
		Set<String> refs = new TreeSet<>();
		while (matcher.find()) {
			refs.add(matcher.group(1));
		}
		return refs;
	}

	private JsonNode scope(String token, Project project, String set, String root) throws Exception {
		return json(perform(token, withRoot(get("/api/ai/corpus/scope").param("set", set), root),
				project).andExpect(status().isOk()).andReturn());
	}

	private static Set<String> refs(JsonNode scope) {
		Set<String> refs = new TreeSet<>();
		int count = 0;
		for (JsonNode group : scope.path("groups")) {
			for (JsonNode item : group.path("items")) {
				assertThat(item.path("name").asString()).isNotBlank();
				assertThat(item.path("entityKey").asString()).isNotBlank();
				refs.add(item.path("entityType").asString() + ":" + item.path("entityKey").asString());
				count++;
			}
		}
		assertThat(count).as("each item once").isEqualTo(refs.size())
				.isEqualTo(scope.path("total").asInt());
		return refs;
	}

	private static List<String> types(JsonNode scope) {
		List<String> types = new ArrayList<>();
		scope.path("groups").forEach(group -> types.add(group.path("entityType").asString()));
		return types;
	}

	private String request(String token, Project project, String set, String root, String mode)
			throws Exception {
		return json(perform(token, withRoot(post("/api/ai/corpus").param("set", set)
				.param("mode", mode), root), project).andExpect(status().isAccepted()).andReturn())
						.path("runId").asString();
	}

	private JsonNode run(String token, Project project, String runId) throws Exception {
		return json(perform(token, get("/api/ai/corpus/runs/" + runId), project)
				.andExpect(status().isOk()).andReturn());
	}

	private MvcResult latest(Project project, String set, String root, String mode) throws Exception {
		return perform(readerToken, withRoot(get("/api/ai/corpus/runs/latest").param("set", set)
				.param("mode", mode), root), project).andReturn();
	}

	private static MockHttpServletRequestBuilder withRoot(MockHttpServletRequestBuilder request,
			String root) {
		return root == null ? request : request.param("rootId", root);
	}

	private ResultActions perform(String token, MockHttpServletRequestBuilder request,
			Project project) throws Exception {
		return mockMvc.perform(request.header("Authorization", "Bearer " + token)
				.param("projectId", project.getId().toString()));
	}

	private JsonNode json(MvcResult result) throws Exception {
		return objectMapper.readTree(result.getResponse().getContentAsString());
	}

	/** A project of the project user's, with the editor and the reader on it. */
	private Project reviewedProject(String prefix) throws Exception {
		Project project = newProject(prefix);
		addStakeholder(project, editor, Set.of(
				com.rreganjr.requel.annotation.Annotation.class.getName() + "[Edit]"));
		addStakeholder(project, reader, Set.of());
		return project;
	}

	private void addStakeholder(Project project, String username, Set<String> permissions)
			throws Exception {
		EditUserStakeholderCommand command = getProjectCommandFactory()
				.newEditUserStakeholderCommand();
		command.setEditedBy(projectUser());
		command.setProjectOrDomain(project);
		command.setUsername(username);
		command.setStakeholderPermissions(permissions);
		getCommandHandler().execute(command);
	}

	private GoalDto goal(String projectName, String name) throws Exception {
		return (GoalDto) execute("EditGoal", Map.of("projectName", projectName, "name", name, "text",
				"About " + name));
	}

	private void relate(String projectName, GoalDto from, GoalDto to) throws Exception {
		execute("EditGoalRelation", Map.of("projectName", projectName, "fromGoalName", from.name(),
				"toGoalName", to.name(), "relationType", "Supports"));
	}

	private void relate(String projectName, Goal from, Goal to) throws Exception {
		execute("EditGoalRelation", Map.of("projectName", projectName, "fromGoalName", from.getName(),
				"toGoalName", to.getName(), "relationType", "Supports"));
	}

	private ScenarioDto scenario(String projectName, String name, List<Map<String, Object>> steps)
			throws Exception {
		return (ScenarioDto) execute("EditScenario", Map.of("projectName", projectName, "name", name,
				"scenarioTypeName", "Alternative", "steps", steps));
	}

	/** A position to resolve the issue with. */
	private Long position(String projectName, long issueId) throws Exception {
		return ((com.rreganjr.requel.service.api.dto.PositionDto) execute("EditPosition", Map.of(
				"projectName", projectName, "issueId", issueId, "text", "Fine as it is."))).id();
	}

	private Object execute(String commandType, Map<String, Object> input) throws Exception {
		return gateway.execute(new GatewayRequest(commandType, input)).result();
	}

	private void createUser(String username) throws Exception {
		EditUserCommand command = getUserCommandFactory().newEditUserCommand();
		command.setEditedBy(getUserRepository().findUserByUsername("admin"));
		command.setUsername(username);
		command.setPassword(username);
		command.setRepassword(username);
		command.setName(username);
		command.setEmailAddress(username + "@example.com");
		command.setPhoneNumber("");
		command.setOrganizationName("Review Org");
		command.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(command);
	}

	private String login(String username) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password",
						username)))).andExpect(status().isOk()).andReturn();
		return json(result).path("token").asString();
	}

	private static Path createFakeCli() {
		try {
			Path dir = Files.createTempDirectory("requel-fake-cli-");
			dir.toFile().deleteOnExit();
			ObjectMapper mapper = new ObjectMapper();
			Files.writeString(dir.resolve("reply.json"), mapper.writeValueAsString(Map.of("type",
					"result", "is_error", false, "result", mapper.writeValueAsString(Map.of("summary",
							"Nothing found.", "findings", List.of(), "warnings", List.of())),
					"total_cost_usd", 0.001, "usage", Map.of("input_tokens", 1, "output_tokens", 1))));
			Path script = dir.resolve("fake-claude");
			Files.writeString(script, String.join("\n", "#!/bin/sh",
					"# Fake claude for ConsistencyReviewIT.", "here=$(dirname \"$0\")",
					"cat > \"$here/prompt\"", "cat \"$here/reply.json\"", ""));
			Files.setPosixFilePermissions(script, PosixFilePermissions.fromString("rwxr-xr-x"));
			return dir;
		} catch (IOException e) {
			throw new IllegalStateException("could not create the fake CLI", e);
		}
	}
}
