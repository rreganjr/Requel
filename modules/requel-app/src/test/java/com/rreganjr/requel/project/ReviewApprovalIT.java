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

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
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
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.GoalDto;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #501: review status and approval, over the app's command API (and once over the gateway, the
 * path MCP and the CLI take): the permissions, the must-resolve block, changed since approval,
 * revoking, the stale-version check, every reviewable type, copying, and the startup backfill of
 * Approve to the project's owners.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class ReviewApprovalIT extends AbstractIntegrationTestCase {

	private static final String PASSWORD = "review-test";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private CommandGateway commandGateway;

	@Autowired
	private JdbcTemplate jdbcTemplate;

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
		project = newProject("review-" + ts);
	}

	/** AC1: Edit without Approve can submit for review, but Approve and Revoke are refused (403). */
	@Test
	void editWithoutApproveCanSubmitButNotApprove() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Ship it " + ts, "Ship v1"))));
		String username = "review-editor-" + ts;
		createProjectUser(username);
		addStakeholder(username, Set.of(key(Goal.class, StakeholderPermissionType.Edit)));
		String token = login(username, PASSWORD);

		JsonNode inReview = ok(command(token, "SetReviewStatus", statusInput("Goal", goal, "InReview")));
		assertThat(inReview.at("/review/status").asText()).isEqualTo("InReview");

		assertThat(command(token, "Approve", target("Goal", goal)).getResponse().getStatus()).isEqualTo(403);
		ok(command(adminToken, "Approve", target("Goal", goal)));
		assertThat(command(token, "RevokeApproval", target("Goal", goal)).getResponse().getStatus())
				.isEqualTo(403);
	}

	/** AC2: an open must-resolve issue blocks Approve; an advisory one doesn't; resolving it unblocks. */
	@Test
	void openMustResolveIssueBlocksApproval() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Cut costs " + ts, "By 10%"))));
		addIssue("Goal", goal, "Advisory only", false);
		long issue = addIssue("Goal", goal, "Measured how?", true);

		JsonNode read = readGoal(goal);
		assertThat(read.at("/review/blockingIssues/0/issueId").asLong()).isEqualTo(issue);
		assertThat(read.at("/review/blockingIssues").size()).isEqualTo(1);

		MvcResult refused = command(adminToken, "Approve", target("Goal", goal));
		assertThat(refused.getResponse().getStatus()).isEqualTo(409);
		assertThat(refused.getResponse().getContentAsString()).contains("must-resolve").contains("Measured how?");

		long position = id(ok(command(adminToken, "EditPosition", Map.of("projectName", project.getName(),
				"issueId", issue, "text", "By quarterly spend"))));
		ok(command(adminToken, "ResolveIssue", Map.of("projectName", project.getName(), "issueId", issue,
				"positionId", position)));

		JsonNode approved = ok(command(adminToken, "Approve", target("Goal", goal)));
		assertThat(approved.at("/review/status").asText()).isEqualTo("Approved");
		assertThat(approved.at("/review/approvedBy").asText()).isNotBlank();
		assertThat(approved.at("/review/approvedAt").isMissingNode()).isFalse();
	}

	/** A must-resolve issue on one of its steps blocks a scenario's approval. */
	@Test
	void aStepsIssueBlocksItsScenario() throws Exception {
		JsonNode scenario = ok(command(adminToken, "EditScenario", scenarioInput("Checkout " + ts,
				List.of("Clerk scans the items", "Clerk takes payment"))));
		long scenarioId = id(scenario);
		long stepId = scenario.at("/steps/1/id").asLong();
		addIssue("Step", stepId, "Which payment types?", true);

		MvcResult refused = command(adminToken, "Approve", target("Scenario", scenarioId));
		assertThat(refused.getResponse().getStatus()).isEqualTo(409);
		assertThat(refused.getResponse().getContentAsString()).contains("Which payment types?");
	}

	/** AC3: editing an approved goal flags it; editing it back clears it; re-approving takes the new wording. */
	@Test
	void changedSinceApprovalFollowsTheWording() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Grow sales " + ts, "By 5%"))));
		ok(command(adminToken, "Approve", target("Goal", goal)));
		assertThat(readGoal(goal).at("/review/changedSinceApproval").asBoolean()).isFalse();

		editGoal(goal, "Grow sales " + ts, "By 7%");
		JsonNode changed = readGoal(goal);
		assertThat(changed.at("/review/status").asText()).isEqualTo("Approved");
		assertThat(changed.at("/review/changedSinceApproval").asBoolean()).isTrue();

		editGoal(goal, "Grow sales " + ts, "By 5%");
		assertThat(readGoal(goal).at("/review/changedSinceApproval").asBoolean()).isFalse();

		editGoal(goal, "Grow sales " + ts, "By 9%");
		ok(command(adminToken, "Approve", target("Goal", goal)));
		assertThat(readGoal(goal).at("/review/changedSinceApproval").asBoolean()).isFalse();
	}

	/** Editing a step of an approved scenario flags the scenario. */
	@Test
	void editingAStepFlagsItsApprovedScenario() throws Exception {
		JsonNode scenario = ok(command(adminToken, "EditScenario", scenarioInput("Refund " + ts,
				List.of("Clerk finds the sale", "Clerk refunds it"))));
		long scenarioId = id(scenario);
		long stepId = scenario.at("/steps/0/id").asLong();
		ok(command(adminToken, "Approve", target("Scenario", scenarioId)));

		JsonNode step = ok(command(adminToken, "EditScenarioStep", Map.of("projectName", project.getName(),
				"stepId", stepId, "name", "Clerk looks up the sale", "text", "Clerk looks up the sale")));
		assertThat(step).isNotNull();

		JsonNode read = read("/scenarios/" + scenarioId);
		assertThat(read.at("/review/status").asText()).isEqualTo("Approved");
		assertThat(read.at("/review/changedSinceApproval").asBoolean()).isTrue();
	}

	/** AC4: Revoke returns to Draft and clears the record. */
	@Test
	void revokeReturnsToDraft() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Retain staff " + ts, ""))));
		ok(command(adminToken, "Approve", target("Goal", goal)));
		JsonNode revoked = ok(command(adminToken, "RevokeApproval", target("Goal", goal)));
		assertThat(revoked.at("/review/status").asText()).isEqualTo("Draft");
		assertThat(revoked.at("/review/approvedBy").isMissingNode()).isTrue();
		assertThat(revoked.at("/review/approvedAt").isMissingNode()).isTrue();
		assertThat(revoked.at("/review/changedSinceApproval").asBoolean()).isFalse();
	}

	/** A stale version is refused like any other edit; SetReviewStatus doesn't approve or leave Approved. */
	@Test
	void refusesStaleVersionsAndStatusShortcuts() throws Exception {
		JsonNode created = ok(command(adminToken, "EditGoal", goalInput("Open stores " + ts, "")));
		long goal = id(created);
		int version = created.get("version").asInt();

		Map<String, Object> stale = new HashMap<>(target("Goal", goal));
		stale.put("version", version - 1);
		MvcResult staleResult = command(adminToken, "Approve", stale);
		assertThat(staleResult.getResponse().getStatus()).isEqualTo(409);
		assertThat(staleResult.getResponse().getContentAsString()).contains("STALE_VERSION");

		assertThat(command(adminToken, "SetReviewStatus", statusInput("Goal", goal, "Approved"))
				.getResponse().getStatus()).isEqualTo(400);
		ok(command(adminToken, "Approve", target("Goal", goal)));
		assertThat(command(adminToken, "SetReviewStatus", statusInput("Goal", goal, "InReview"))
				.getResponse().getStatus()).isEqualTo(400);
		assertThat(command(adminToken, "Approve", target("Nope", goal)).getResponse().getStatus())
				.isEqualTo(400);
	}

	/** Every reviewable type: approve each one, and the project read counts them. */
	@Test
	void everyReviewableTypeCanBeApproved() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Goal " + ts, ""))));
		long actor = id(ok(command(adminToken, "EditActor", Map.of("projectName", project.getName(),
				"name", "Clerk" + ts, "description", ""))));
		long story = id(ok(command(adminToken, "EditStory", Map.of("projectName", project.getName(),
				"name", "Story " + ts, "text", "", "storyTypeName", "Success"))));
		long useCase = id(ok(command(adminToken, "EditUseCase", Map.of("projectName", project.getName(),
				"name", "Use case " + ts, "text", "", "primaryActorName", "Clerk" + ts))));
		long scenario = id(ok(command(adminToken, "EditScenario", scenarioInput("Scenario " + ts,
				List.of("Clerk does it")))));
		long term = id(ok(command(adminToken, "EditGlossaryTerm", Map.of("projectName", project.getName(),
				"name", "till" + ts, "text", "the cash drawer"))));
		// #584: the project read counts the solution model's review status too.
		long element = id(ok(command(adminToken, "EditSolutionElement", Map.of("projectName", project.getName(),
				"name", "Till system " + ts, "kind", "SYSTEM"))));
		long relationship = id(ok(command(adminToken, "EditModelRelationship", Map.of(
				"projectName", project.getName(), "fromType", "Actor", "fromId", actor,
				"toType", "SolutionElement", "toId", element))));

		Map<String, Long> ids = new java.util.LinkedHashMap<>();
		ids.put("Goal", goal);
		ids.put("Actor", actor);
		ids.put("Story", story);
		ids.put("UseCase", useCase);
		ids.put("Scenario", scenario);
		ids.put("GlossaryTerm", term);
		ids.put("SolutionElement", element);
		ids.put("ModelRelationship", relationship);
		for (Map.Entry<String, Long> e : ids.entrySet()) {
			JsonNode approved = ok(command(adminToken, "Approve", target(e.getKey(), e.getValue())));
			assertThat(approved.at("/review/status").asText()).as(e.getKey()).isEqualTo("Approved");
			assertThat(approved.get("id").asLong()).as(e.getKey()).isEqualTo(e.getValue());
		}

		JsonNode summary = read("").get("reviewSummary").get("types");
		assertThat(summary).hasSize(8);
		for (JsonNode type : summary) {
			assertThat(type.get("approved").asInt()).as(type.get("entityType").asText()).isGreaterThanOrEqualTo(1);
		}
	}

	/** A copy of an approved goal starts as a Draft. */
	@Test
	void aCopyStartsAsDraft() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Hire " + ts, "Two engineers"))));
		ok(command(adminToken, "Approve", target("Goal", goal)));
		JsonNode copy = ok(command(adminToken, "CopyGoal", Map.of("projectName", project.getName(),
				"goalId", goal, "newGoalName", "Hire " + ts + " copy")));
		assertThat(copy.at("/review/status").asText()).isEqualTo("Draft");
	}

	/** AC6 over the gateway (MCP, the CLI): Approve returns the entity's DTO, approved. */
	@Test
	void approvesOverTheGateway() throws Exception {
		long goal = id(ok(command(adminToken, "EditGoal", goalInput("Gateway goal " + ts, ""))));
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			GoalDto approved = (GoalDto) commandGateway.execute(new GatewayRequest("Approve",
					Map.of("projectName", project.getName(), "entityType", "Goal", "entityId", goal),
					"review-it")).result();
			assertThat(approved.review().status()).isEqualTo("Approved");
			assertThatThrownBy(() -> commandGateway.execute(new GatewayRequest("SetReviewStatus",
					Map.of("projectName", project.getName(), "entityType", "Goal", "entityId", goal,
							"status", "Draft"), "review-it")))
					.isInstanceOf(GatewayException.class);
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	/**
	 * Decision 6: at startup a Project Grant holder gets Approve on every reviewable type; someone
	 * with only Edit doesn't.
	 */
	@Test
	void startupBackfillsApproveToProjectGrantHolders() throws Exception {
		String owner = "review-owner-" + ts;
		String editor = "review-plain-" + ts;
		createProjectUser(owner);
		createProjectUser(editor);
		addStakeholder(owner, Set.of(key(Project.class, StakeholderPermissionType.Grant),
				key(Project.class, StakeholderPermissionType.Edit)));
		addStakeholder(editor, Set.of(key(Goal.class, StakeholderPermissionType.Edit)));

		initializeBaselineData(); // runs StakeholderPermissionsInitializer, as at startup

		JsonNode ownerPermissions = myPermissions(login(owner, PASSWORD));
		for (String type : List.of("Goal", "Story", "UseCase", "Scenario", "Actor", "GlossaryTerm")) {
			assertThat(ownerPermissions.at("/permissions/" + type).toString()).as(type).contains("Approve");
		}
		assertThat(myPermissions(login(editor, PASSWORD)).at("/permissions/Goal").toString())
				.doesNotContain("Approve");
	}

	/**
	 * #703: an upgrade that brings new permissions gives them to an owner in every project. The
	 * owner's stakeholders of different projects are equal, and a set of them kept only the first.
	 */
	@Test
	void startupBackfillsEveryProjectOfTheSameOwner() throws Exception {
		List<Project> owned = List.of(newProject("Owned A " + ts), newProject("Owned B " + ts),
				newProject("Owned C " + ts));
		String ids = owned.stream().map(p -> p.getId().toString()).collect(Collectors.joining(","));
		// as they were before 2.0 and 2.2 added these permissions
		int removed = jdbcTemplate.update("delete from stakeholders_permissions where stakeholder_id in"
				+ " (select id from stakeholders where projectordomain_id in (" + ids + "))"
				+ " and stakeholder_permission_id in (select id from stakeholder_permissions where"
				+ " permission_type = 'Approve' or entity_type like '%.SolutionElement'"
				+ " or entity_type like '%.ModelRelationship' or entity_type like '%.AssistantDefinition')");
		assertThat(removed).isGreaterThan(3 * 6);
		for (Project one : owned) {
			assertThat(permissions(one).toString()).doesNotContain("SolutionElement", "Approve");
		}

		initializeBaselineData(); // runs StakeholderPermissionsInitializer, as at startup

		for (Project one : owned) {
			JsonNode held = permissions(one);
			assertThat(held.path("SolutionElement").toString()).as(one.getName())
					.contains("Edit", "Delete", "Grant", "Approve");
			assertThat(held.path("ModelRelationship").toString()).as(one.getName())
					.contains("Edit", "Delete", "Grant", "Approve");
			assertThat(held.path("AssistantDefinition").toString()).as(one.getName()).contains("Edit");
			assertThat(held.path("Goal").toString()).as(one.getName()).contains("Approve");
		}
	}

	// ---- helpers --------------------------------------------------------------------------------

	/** What admin may do in a project, by type. */
	private JsonNode permissions(Project one) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get("/api/projects/{name}/my-permissions", one.getName())
				.header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk()).andReturn()
				.getResponse().getContentAsString()).path("permissions");
	}

	private Project newProject(String name) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(name);
		cmd.setText("review test project");
		cmd.setOrganizationName("ReviewOrg-" + name);
		return getCommandHandler().execute(cmd).getProject();
	}

	private void createProjectUser(String username) throws Exception {
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy(admin);
		cmd.setUsername(username);
		cmd.setPassword(PASSWORD);
		cmd.setRepassword(PASSWORD);
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("ReviewOrg");
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
	}

	private void addStakeholder(String username, Set<String> permissionKeys) throws Exception {
		EditUserStakeholderCommand cmd = getProjectCommandFactory().newEditUserStakeholderCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setUsername(username);
		cmd.setStakeholderPermissions(permissionKeys);
		getCommandHandler().execute(cmd);
	}

	private static String key(Class<?> type, StakeholderPermissionType permission) {
		return StakeholderPermissionImpl.generatePermissionKey(type, permission);
	}

	private long addIssue(String entityType, long entityId, String text, boolean mustBeResolved)
			throws Exception {
		return id(ok(command(adminToken, "EditIssue", Map.of("projectName", project.getName(),
				"entityType", entityType, "entityId", entityId, "text", text,
				"mustBeResolved", mustBeResolved))));
	}

	private void editGoal(long goal, String name, String text) throws Exception {
		ok(command(adminToken, "EditGoal", Map.of("projectName", project.getName(), "goalId", goal,
				"name", name, "text", text)));
	}

	private Map<String, Object> goalInput(String name, String text) {
		return Map.of("projectName", project.getName(), "name", name, "text", text);
	}

	private Map<String, Object> scenarioInput(String name, List<String> steps) {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("name", name);
		input.put("text", "");
		input.put("scenarioTypeName", "Primary");
		input.put("steps", steps.stream()
				.map(s -> Map.of("name", s, "text", s, "isScenario", false)).toList());
		return input;
	}

	private Map<String, Object> target(String entityType, long entityId) {
		return Map.of("projectName", project.getName(), "entityType", entityType, "entityId", entityId);
	}

	private Map<String, Object> statusInput(String entityType, long entityId, String status) {
		return Map.of("projectName", project.getName(), "entityType", entityType, "entityId", entityId,
				"status", status);
	}

	private JsonNode readGoal(long goal) throws Exception {
		return read("/goals/" + goal);
	}

	/** GET /api/projects/{name}{path} as admin. */
	private JsonNode read(String path) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/" + project.getName() + path)
				.header("Authorization", "Bearer " + adminToken)).andReturn();
		assertThat(result.getResponse().getStatus()).as(result.getResponse().getContentAsString())
				.isEqualTo(200);
		return objectMapper.readTree(result.getResponse().getContentAsString());
	}

	private JsonNode myPermissions(String token) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/" + project.getName() + "/my-permissions")
				.header("Authorization", "Bearer " + token)).andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString());
	}

	private String login(String username, String password) throws Exception {
		return objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password", password))))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asText();
	}

	private MvcResult command(String token, String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + token)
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
