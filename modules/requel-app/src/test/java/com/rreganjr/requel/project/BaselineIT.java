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

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.EntityChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.IssueChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDto;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #500: baselines over the command API and the reads, and once over the in-process gateway: take,
 * list, download (and import the download), rename, delete, the fixture diff, a diff against now
 * with no edits, restore as a new project, the PRE_IMPORT baseline, permissions, and the delete of
 * a project's baselines with the project.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class BaselineIT extends AbstractIntegrationTestCase {

	private static final String PASSWORD = "baseline-test";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private BaselineStore baselineStore;

	@Autowired
	private QueryGateway queryGateway;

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
		project = newProject("baseline-" + ts);
	}

	/** AC: taking a baseline stores the export and fingerprint; the download imports. */
	@Test
	void takeListAndDownloadABaselineThatImports() throws Exception {
		goal("Reduce churn " + ts, "Keep customers a year");
		JsonNode taken = ok(command(adminToken, "CreateBaseline", Map.of("projectName",
				project.getName(), "name", "Before review")));
		assertThat(taken.get("name").asText()).isEqualTo("Before review");
		assertThat(taken.get("trigger").asText()).isEqualTo("MANUAL");
		assertThat(taken.get("createdBy").asText()).isNotBlank();
		assertThat(taken.get("contentFingerprint").asText()).hasSize(12);
		assertThat(taken.get("sizeBytes").asLong()).isPositive();
		long id = taken.get("id").asLong();

		JsonNode list = read("/baselines");
		assertThat(list).hasSize(1);
		assertThat(list.get(0).get("id").asLong()).isEqualTo(id);

		MvcResult download = mockMvc.perform(get("/api/projects/" + project.getName()
				+ "/baselines/" + id + "/xml").header("Authorization", "Bearer " + adminToken))
				.andReturn();
		assertThat(download.getResponse().getStatus()).isEqualTo(200);
		assertThat(download.getResponse().getHeader("Content-Disposition"))
				.contains("Before_review.xml");
		byte[] xml = download.getResponse().getContentAsByteArray();
		assertThat(new String(xml, StandardCharsets.UTF_8)).contains("Reduce churn " + ts);

		ImportProjectCommand importCommand = getProjectCommandFactory().newImportProjectCommand();
		importCommand.setEditedBy(admin);
		importCommand.setName("imported-" + ts);
		importCommand.setInputStream(new ByteArrayInputStream(xml));
		Project imported = getCommandHandler().execute(importCommand).getProject();
		assertThat(imported.getGoals()).extracting(Goal::getName).contains("Reduce churn " + ts);
	}

	@Test
	void renameThenDelete() throws Exception {
		long id = takeBaseline("v1");
		JsonNode renamed = ok(command(adminToken, "EditBaseline", Map.of("projectName",
				project.getName(), "baselineId", id, "name", "Signed off")));
		assertThat(renamed.get("name").asText()).isEqualTo("Signed off");
		assertThat(read("/baselines").get(0).get("name").asText()).isEqualTo("Signed off");

		ok(command(adminToken, "DeleteBaseline", Map.of("projectName", project.getName(),
				"baselineId", id)));
		assertThat(read("/baselines")).isEmpty();

		assertThat(command(adminToken, "DeleteBaseline", Map.of("projectName", project.getName(),
				"baselineId", id)).getResponse().getStatus()).isEqualTo(404);
		assertThat(httpStatus("/baselines/" + id + "/xml", adminToken)).isEqualTo(404);
		assertThat(httpStatus("/baselines/diff?from=" + id, adminToken)).isEqualTo(404);
	}

	/**
	 * AC: the fixture diff, one entity added, one removed, one renamed, one text edit, one link
	 * added, one issue resolved (and, from #501, one approval), reports exactly those.
	 */
	@Test
	void diffOfTheFixtureReportsExactlyItsChanges() throws Exception {
		long removed = goal("Drop the fax line " + ts, "");
		long renamed = goal("Faster checkout " + ts, "");
		long edited = goal("Fewer returns " + ts, "Cut returns by ten percent");
		long story = id(ok(command(adminToken, "EditStory", Map.of("projectName",
				project.getName(), "name", "Gift returns " + ts, "text", "A buyer returns a gift",
				"storyTypeName", "Success"))));
		long issue = addIssue("Goal", edited, "Ten percent of what?", true);
		long from = takeBaseline("fixture");

		long added = goal("Open a second store " + ts, "");
		ok(command(adminToken, "DeleteGoal", Map.of("projectName", project.getName(), "goalId",
				removed)));
		ok(command(adminToken, "EditGoal", Map.of("projectName", project.getName(), "goalId",
				renamed, "name", "Quicker checkout " + ts, "text", "")));
		ok(command(adminToken, "EditGoal", Map.of("projectName", project.getName(), "goalId",
				edited, "name", "Fewer returns " + ts, "text", "Cut returns by twenty percent")));
		ok(command(adminToken, "AddGoalToGoalContainer", Map.of("projectName", project.getName(),
				"goalContainerId", story, "goalId", edited, "containerType", "Story")));
		long position = id(ok(command(adminToken, "EditPosition", Map.of("projectName",
				project.getName(), "issueId", issue, "text", "Of orders shipped"))));
		ok(command(adminToken, "ResolveIssue", Map.of("projectName", project.getName(), "issueId",
				issue, "positionId", position)));
		ok(command(adminToken, "Approve", Map.of("projectName", project.getName(), "entityType",
				"Story", "entityId", story)));

		BaselineDiffDto diff = diff(from, "now");
		assertThat(diff.from().id()).isEqualTo(from);
		assertThat(diff.to()).isNull();

		List<String> summary = new ArrayList<>();
		for (EntityChangeDto change : diff.entities()) {
			summary.add(change.change() + " " + change.type() + " " + change.id());
		}
		assertThat(summary).containsExactly("REMOVED Goal " + removed, "CHANGED Goal " + renamed,
				"CHANGED Goal " + edited, "ADDED Goal " + added, "CHANGED Story " + story);

		EntityChangeDto renamedChange = change(diff, "Goal", renamed);
		assertThat(renamedChange.nameDiff()).extracting(s -> s.op() + ":" + s.text())
				.containsExactly("REMOVED:Faster", "ADDED:Quicker", "EQUAL:checkout " + ts);
		assertThat(renamedChange.textDiff()).isEmpty();

		EntityChangeDto editedChange = change(diff, "Goal", edited);
		assertThat(editedChange.nameDiff()).isEmpty();
		assertThat(editedChange.textDiff()).extracting(s -> s.op() + ":" + s.text())
				.containsExactly("EQUAL:Cut returns by", "REMOVED:ten", "ADDED:twenty",
						"EQUAL:percent");

		EntityChangeDto storyChange = change(diff, "Story", story);
		assertThat(storyChange.linksAdded()).extracting(r -> r.entityType() + " " + r.id())
				.containsExactly("Goal " + edited);
		assertThat(storyChange.linksRemoved()).isEmpty();
		assertThat(storyChange.reviewStatusFrom()).isEqualTo("Draft");
		assertThat(storyChange.reviewStatusTo()).isEqualTo("Approved");

		assertThat(diff.issues()).filteredOn(i -> !"OPENED".equals(i.change()))
				.extracting(IssueChangeDto::id, IssueChangeDto::change)
				.containsExactly(org.assertj.core.groups.Tuple.tuple(issue, "RESOLVED"));
		IssueChangeDto resolved = diff.issues().stream().filter(i -> i.id() == issue).findFirst()
				.orElseThrow();
		assertThat(resolved.on()).extracting(r -> r.entityType() + " " + r.id())
				.containsExactly("Goal " + edited);

		// Baseline to baseline gives the same entities, through the gateway (the MCP and CLI path).
		long to = takeBaseline("after");
		BaselineDiffDto between;
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			between = queryGateway.diffBaselines(project.getName(), from, Long.toString(to));
			assertThat(queryGateway.listBaselines(project.getName())).extracting(BaselineDto::id)
					.containsExactly(to, from);
		} finally {
			SecurityContextHolder.clearContext();
		}
		assertThat(between.to().id()).isEqualTo(to);
		assertThat(between.entities()).isEqualTo(diff.entities());
	}

	/** AC: a diff against now with no edits reports no changes. */
	@Test
	void diffAgainstNowWithNoEditsIsEmpty() throws Exception {
		goal("Steady state " + ts, "Nothing changes here");
		long from = takeBaseline("unchanged");
		BaselineDiffDto diff = diff(from, null);
		assertThat(diff.entities()).isEmpty();
		assertThat(diff.issues()).isEmpty();
	}

	/** AC: restore as new project creates a project whose content matches the baseline. */
	@Test
	void restoreAsANewProject() throws Exception {
		goal("Ship on time " + ts, "Every release on its date");
		long id = takeBaseline("release 1");
		goal("Added later " + ts, "");

		JsonNode restored = ok(command(adminToken, "RestoreBaseline", Map.of("projectName",
				project.getName(), "baselineId", id)));
		String restoredName = restored.get("name").asText();
		assertThat(restoredName).isEqualTo(project.getName() + " (release 1)");
		Project copy = getProjectRepository().findProjectByName(restoredName);
		assertThat(copy.getGoals()).extracting(Goal::getName)
				.containsExactly("Ship on time " + ts);
		assertThat(getProjectRepository().findProjectByName(project.getName()).getGoals())
				.hasSize(2);

		JsonNode named = ok(command(adminToken, "RestoreBaseline", Map.of("projectName",
				project.getName(), "baselineId", id, "newName", "copy-" + ts)));
		assertThat(named.get("name").asText()).isEqualTo("copy-" + ts);
	}

	/** AC: importing over an existing project leaves a PRE_IMPORT baseline of its prior state. */
	@Test
	void importOverAnExistingProjectTakesAPreImportBaseline() throws Exception {
		goal("Before the import " + ts, "");
		long manual = takeBaseline("source");
		byte[] xml = com.rreganjr.requel.service.baseline.BaselineService.gunzip(
				baselineStore.readXmlGz(project.getId(), manual).orElseThrow());

		ImportProjectCommand importCommand = getProjectCommandFactory().newImportProjectCommand();
		importCommand.setEditedBy(admin);
		importCommand.setProject(getProjectRepository().findProjectByName(project.getName()));
		importCommand.setInputStream(new ByteArrayInputStream(xml));
		getCommandHandler().execute(importCommand);

		List<Baseline> baselines = baselineStore.list(project.getId());
		assertThat(baselines).extracting(Baseline::getTrigger)
				.containsExactly(BaselineTrigger.PRE_IMPORT, BaselineTrigger.MANUAL);
		Baseline preImport = baselines.get(0);
		assertThat(preImport.getName()).isNull();
		assertThat(preImport.getCreatedBy()).isNotNull();
	}

	/** AC: without Project[Edit] take/rename/delete are refused; without read access, the reads. */
	@Test
	void permissions() throws Exception {
		long id = takeBaseline("guarded");
		String reader = "baseline-reader-" + ts;
		String outsider = "baseline-outsider-" + ts;
		createProjectUser(reader);
		createProjectUser(outsider);
		addStakeholder(reader, Set.of(StakeholderPermissionImpl.generatePermissionKey(Goal.class,
				StakeholderPermissionType.Edit)));
		String readerToken = login(reader, PASSWORD);
		String outsiderToken = login(outsider, PASSWORD);

		assertThat(command(readerToken, "CreateBaseline", Map.of("projectName", project.getName(),
				"name", "nope")).getResponse().getStatus()).isEqualTo(403);
		assertThat(command(readerToken, "EditBaseline", Map.of("projectName", project.getName(),
				"baselineId", id, "name", "nope")).getResponse().getStatus()).isEqualTo(403);
		assertThat(command(readerToken, "DeleteBaseline", Map.of("projectName",
				project.getName(), "baselineId", id)).getResponse().getStatus()).isEqualTo(403);
		assertThat(httpStatus("/baselines", readerToken)).isEqualTo(200);
		assertThat(httpStatus("/baselines/" + id + "/xml", readerToken)).isEqualTo(200);

		assertThat(httpStatus("/baselines", outsiderToken)).isEqualTo(403);
		assertThat(httpStatus("/baselines/" + id + "/xml", outsiderToken)).isEqualTo(403);
		assertThat(httpStatus("/baselines/diff?from=" + id, outsiderToken)).isEqualTo(403);
		assertThat(command(outsiderToken, "RestoreBaseline", Map.of("projectName",
				project.getName(), "baselineId", id)).getResponse().getStatus()).isEqualTo(403);
	}

	/** AC: DeleteProject removes its baselines. */
	@Test
	void deletingTheProjectDeletesItsBaselines() throws Exception {
		takeBaseline("one");
		takeBaseline("two");
		Long projectId = project.getId();
		assertThat(baselineStore.list(projectId)).hasSize(2);
		ok(command(adminToken, "DeleteProject", Map.of("projectName", project.getName())));
		assertThat(baselineStore.list(projectId)).isEmpty();
	}

	// ---- helpers --------------------------------------------------------------------------------

	private long takeBaseline(String name) throws Exception {
		return ok(command(adminToken, "CreateBaseline", Map.of("projectName", project.getName(),
				"name", name))).get("id").asLong();
	}

	private BaselineDiffDto diff(long from, String to) throws Exception {
		String path = "/baselines/diff?from=" + from + (to == null ? "" : "&to=" + to);
		return objectMapper.treeToValue(read(path), BaselineDiffDto.class);
	}

	private static EntityChangeDto change(BaselineDiffDto diff, String type, long id) {
		return diff.entities().stream().filter(c -> c.type().equals(type) && c.id() == id)
				.findFirst().orElseThrow();
	}

	private long goal(String name, String text) throws Exception {
		return id(ok(command(adminToken, "EditGoal", Map.of("projectName", project.getName(),
				"name", name, "text", text))));
	}

	private long addIssue(String entityType, long entityId, String text, boolean mustBeResolved)
			throws Exception {
		return id(ok(command(adminToken, "EditIssue", Map.of("projectName", project.getName(),
				"entityType", entityType, "entityId", entityId, "text", text,
				"mustBeResolved", mustBeResolved))));
	}

	private Project newProject(String name) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(name);
		cmd.setText("baseline test project");
		cmd.setOrganizationName("BaselineOrg-" + name);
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
		cmd.setOrganizationName("BaselineOrg");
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

	/** GET /api/projects/{name}{path} as admin. */
	private JsonNode read(String path) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/" + project.getName() + path)
				.header("Authorization", "Bearer " + adminToken)).andReturn();
		assertThat(result.getResponse().getStatus()).as(result.getResponse().getContentAsString())
				.isEqualTo(200);
		return objectMapper.readTree(result.getResponse().getContentAsString());
	}

	private int httpStatus(String path, String token) throws Exception {
		return mockMvc.perform(get("/api/projects/" + project.getName() + path)
				.header("Authorization", "Bearer " + token)).andReturn().getResponse().getStatus();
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
