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

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * Issue #370 over HTTP: a SystemAdmin writes an organization's definitions with the same commands
 * as a project's (organizationName instead of projectName) and reads them under
 * {@code /api/admin}. Every project in the organization sees them, a project's customization wins
 * for that project only, and its revert brings the organization's back. Anyone else gets a 403;
 * broken rules are 422s on their fields and a stale version a 409.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
		"requel.ai.enabled=true",
		"requel.ai.provider=noop",
		"spring.ai.model.chat=none" })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class OrganizationDefinitionsApiIT extends AbstractIntegrationTestCase {

	private static final String BUNDLED_GOAL = "ai-review-goal";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	private String organization;
	private String ourProject;
	private String otherProject;
	private String adminToken;
	private String authorToken;

	@BeforeAll
	void setUpFixture() throws Exception {
		initializeBaselineData();
		User admin = getUserRepository().findUserByUsername("admin");
		long ts = System.currentTimeMillis();
		organization = "OrgDefsApi-" + ts;
		ourProject = "org-ours-" + ts;
		otherProject = "org-other-" + ts;
		Project ours = newProject(admin, ourProject, organization);
		Project other = newProject(admin, otherProject, "Other-" + organization);
		String author = "org-author-" + ts;
		createUser(author);
		String definitions = StakeholderPermissionImpl.generatePermissionKey(
				com.rreganjr.requel.project.AssistantDefinition.class,
				StakeholderPermissionType.Edit);
		addStakeholder(ours, author, Set.of(definitions));
		addStakeholder(other, author, Set.of(definitions));
		adminToken = login("admin");
		authorToken = login(author);
	}

	@Test
	void anOrganizationsDefinitionReachesItsProjectsOnly() throws Exception {
		JsonNode created = result(command(adminToken, "CreateAssistantDefinition",
				policy("org-house-style")).andExpect(status().isOk()));
		assertThat(created.path("source").asString()).isEqualTo("ORGANIZATION");

		assertThat(keys(read(adminToken, "/api/admin/organizations/" + organization
				+ "/definitions"))).contains("org-house-style", BUNDLED_GOAL);
		JsonNode seen = byKey(read(authorToken, "/api/projects/" + ourProject + "/definitions"),
				"org-house-style");
		assertThat(seen.path("source").asString()).isEqualTo("ORGANIZATION");
		assertThat(seen.path("lockVersion").asInt()).isZero();
		assertThat(keys(read(authorToken, "/api/projects/" + otherProject + "/definitions")))
				.doesNotContain("org-house-style");
	}

	@Test
	void aProjectsCustomizationWinsThereOnlyAndItsRevertBringsTheOrganizationsBack()
			throws Exception {
		JsonNode orgFork = result(command(adminToken, "ForkAssistantDefinition",
				Map.of("organizationName", organization, "key", BUNDLED_GOAL))
				.andExpect(status().isOk()));
		assertThat(orgFork.path("forkedFromSource").asString()).isEqualTo("BUNDLED");
		Map<String, Object> edit = goalEdit(organization, null, orgFork, "Organization rules.");
		JsonNode orgEdited = result(command(adminToken, "EditAssistantDefinition", edit)
				.andExpect(status().isOk()));

		JsonNode projectFork = result(command(authorToken, "ForkAssistantDefinition",
				Map.of("projectName", ourProject, "key", BUNDLED_GOAL)).andExpect(status().isOk()));
		assertThat(projectFork.path("forkedFromSource").asString()).isEqualTo("ORGANIZATION");
		assertThat(projectFork.path("forkedFromVersion").asInt())
				.isEqualTo(orgEdited.path("version").asInt());
		assertThat(projectFork.path("instructions").asString()).isEqualTo("Organization rules.");
		JsonNode projectEdited = result(command(authorToken, "EditAssistantDefinition",
				goalEdit(null, ourProject, projectFork, "Project rules."))
				.andExpect(status().isOk()));
		JsonNode detail = read(authorToken, "/api/projects/" + ourProject + "/definitions/"
				+ BUNDLED_GOAL);
		assertThat(detail.path("bundled").path("source").asString()).isEqualTo("ORGANIZATION");
		assertThat(detail.path("bundled").path("instructions").asString())
				.isEqualTo("Organization rules.");
		assertThat(detail.path("revertsTo").path("source").asString()).isEqualTo("ORGANIZATION");

		assertThat(byKey(read(adminToken, "/api/admin/organizations/" + organization
				+ "/definitions"), BUNDLED_GOAL).path("instructions").asString())
				.isEqualTo("Organization rules.");
		command(authorToken, "RevertAssistantDefinition", Map.of("projectName", ourProject,
				"key", BUNDLED_GOAL, "version", projectEdited.path("lockVersion").asInt()))
				.andExpect(status().isOk());
		JsonNode back = byKey(read(authorToken, "/api/projects/" + ourProject + "/definitions"),
				BUNDLED_GOAL);
		assertThat(back.path("source").asString()).isEqualTo("ORGANIZATION");
		assertThat(back.path("instructions").asString()).isEqualTo("Organization rules.");

		command(adminToken, "RevertAssistantDefinition", Map.of("organizationName", organization,
				"key", BUNDLED_GOAL, "version", orgEdited.path("lockVersion").asInt()))
				.andExpect(status().isOk());
		assertThat(byKey(read(authorToken, "/api/projects/" + ourProject + "/definitions"),
				BUNDLED_GOAL).path("source").asString()).isEqualTo("BUNDLED");
	}

	/**
	 * #638: a project copied a bundled definition, then its organization customized it. The copy's
	 * baseline is still the bundled one, but a revert brings the organization's.
	 */
	@Test
	void aCopyOfABundledDefinitionRevertsToTheOrganizationsOnceThereIsOne() throws Exception {
		String key = "ai-review-story";
		JsonNode copy = result(command(authorToken, "ForkAssistantDefinition",
				Map.of("projectName", ourProject, "key", key)).andExpect(status().isOk()));
		String ours = "/api/projects/" + ourProject + "/definitions/" + key;
		assertThat(read(authorToken, ours).path("revertsTo").path("source").asString())
				.isEqualTo("BUNDLED");

		JsonNode orgCopy = result(command(adminToken, "ForkAssistantDefinition",
				Map.of("organizationName", organization, "key", key)).andExpect(status().isOk()));
		JsonNode detail = read(authorToken, ours);
		assertThat(detail.path("bundled").path("source").asString()).isEqualTo("BUNDLED");
		assertThat(detail.path("revertsTo").path("source").asString()).isEqualTo("ORGANIZATION");
		assertThat(detail.path("revertsTo").path("inEffectFor").get(0).asString()).isEqualTo("Story");
		assertThat(read(adminToken, "/api/admin/organizations/" + organization + "/definitions/"
				+ key).path("revertsTo").path("source").asString()).isEqualTo("BUNDLED");

		command(authorToken, "RevertAssistantDefinition", Map.of("projectName", ourProject,
				"key", key, "version", copy.path("lockVersion").asInt())).andExpect(status().isOk());
		JsonNode reverted = read(authorToken, ours);
		assertThat(reverted.path("definition").path("source").asString()).isEqualTo("ORGANIZATION");
		assertThat(reverted.path("revertsTo").isObject()).isFalse();
		command(adminToken, "RevertAssistantDefinition", Map.of("organizationName", organization,
				"key", key, "version", orgCopy.path("lockVersion").asInt()))
				.andExpect(status().isOk());
	}

	@Test
	void onlyASystemAdminReadsAndWritesAnOrganizationsDefinitions() throws Exception {
		mockMvc.perform(get("/api/admin/organizations/" + organization + "/definitions")
				.header("Authorization", "Bearer " + authorToken))
				.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/admin/organizations/" + organization + "/definitions/"
				+ BUNDLED_GOAL).header("Authorization", "Bearer " + authorToken))
				.andExpect(status().isForbidden());
		command(authorToken, "CreateAssistantDefinition", policy("denied"))
				.andExpect(status().isForbidden());
		command(authorToken, "ForkAssistantDefinition", Map.of("organizationName", organization,
				"key", BUNDLED_GOAL)).andExpect(status().isForbidden());
		mockMvc.perform(get("/api/admin/organizations/no-such-org-" + organization
				+ "/definitions").header("Authorization", "Bearer " + adminToken))
				.andExpect(status().isNotFound());
	}

	/** #565: one definition, with the bundled baseline when its key is bundled; 404s otherwise. */
	@Test
	void aSystemAdminReadsOneDefinitionWithItsBundledBaseline() throws Exception {
		String base = "/api/admin/organizations/" + organization + "/definitions/";
		JsonNode bundled = read(adminToken, base + BUNDLED_GOAL);
		assertThat(bundled.path("definition").path("key").asString()).isEqualTo(BUNDLED_GOAL);
		assertThat(bundled.path("bundled").path("key").asString()).isEqualTo(BUNDLED_GOAL);

		result(command(adminToken, "CreateAssistantDefinition", policy("org-only-read"))
				.andExpect(status().isOk()));
		JsonNode own = read(adminToken, base + "org-only-read");
		assertThat(own.path("definition").path("source").asString()).isEqualTo("ORGANIZATION");
		assertThat(own.path("bundled").isNull() || own.path("bundled").isMissingNode()).isTrue();

		mockMvc.perform(get(base + "no-such-key").header("Authorization", "Bearer " + adminToken))
				.andExpect(status().isNotFound());
		mockMvc.perform(get("/api/admin/organizations/no-such-org-" + organization
				+ "/definitions/" + BUNDLED_GOAL).header("Authorization", "Bearer " + adminToken))
				.andExpect(status().isNotFound());
	}

	@Test
	void anOrganizationsWritesMeetTheProjectRules() throws Exception {
		Map<String, Object> bad = new HashMap<>(policy("Not A Key"));
		bad.put("contextProviders", List.of("telepathy"));
		bad.put("executorBean", "commandHandler");
		JsonNode body = objectMapper.readTree(command(adminToken, "CreateAssistantDefinition", bad)
				.andExpect(status().isUnprocessableEntity()).andReturn().getResponse()
				.getContentAsString());
		assertThat(body.path("violations").findValuesAsString("field"))
				.contains("key", "contextProviders", "executorBean");

		Map<String, Object> both = new HashMap<>(policy("both-scopes"));
		both.put("projectName", ourProject);
		command(adminToken, "CreateAssistantDefinition", both)
				.andExpect(status().isUnprocessableEntity());

		JsonNode created = result(command(adminToken, "CreateAssistantDefinition",
				policy("org-stale")).andExpect(status().isOk()));
		Map<String, Object> stale = new HashMap<>(policy("org-stale"));
		stale.put("version", created.path("lockVersion").asInt() + 5);
		command(adminToken, "EditAssistantDefinition", stale).andExpect(status().isConflict());
		command(adminToken, "DeleteAssistantDefinition", Map.of("organizationName", organization,
				"key", "org-stale", "version", created.path("lockVersion").asInt()))
				.andExpect(status().isOk());
		assertThat(keys(read(adminToken, "/api/admin/organizations/" + organization
				+ "/definitions"))).doesNotContain("org-stale");
	}

	private Map<String, Object> policy(String key) {
		Map<String, Object> input = new HashMap<>();
		input.put("organizationName", organization);
		input.put("kind", "POLICY");
		input.put("key", key);
		input.put("displayName", "House style");
		input.put("scope", List.of());
		input.put("contextProviders", List.of("entity"));
		input.put("instructions", "Goals name an owner.\n\n{{vocabulary}}");
		input.put("vocabulary", List.of(Map.of("type", "RULE_BROKEN", "description",
				"the rule is broken")));
		input.put("localOnly", false);
		return input;
	}

	private Map<String, Object> goalEdit(String organizationName, String projectName,
			JsonNode view, String instructions) {
		Map<String, Object> input = new HashMap<>();
		if (organizationName != null) {
			input.put("organizationName", organizationName);
		}
		if (projectName != null) {
			input.put("projectName", projectName);
		}
		input.put("key", BUNDLED_GOAL);
		input.put("version", view.path("lockVersion").asInt());
		input.put("displayName", view.path("displayName").asString());
		input.put("scope", objectMapper.convertValue(view.path("scope"), List.class));
		input.put("contextProviders", objectMapper.convertValue(view.path("contextProviders"),
				List.class));
		input.put("instructions", instructions);
		input.put("vocabulary", objectMapper.convertValue(view.path("vocabulary"), List.class));
		input.put("localOnly", view.path("localOnly").asBoolean());
		return input;
	}

	private JsonNode read(String token, String path) throws Exception {
		return objectMapper.readTree(mockMvc.perform(get(path)
				.header("Authorization", "Bearer " + token)).andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString());
	}

	private static List<String> keys(JsonNode list) {
		return list.findValuesAsString("key");
	}

	private static JsonNode byKey(JsonNode list, String key) {
		for (JsonNode node : list) {
			if (key.equals(node.path("key").asString())) {
				return node;
			}
		}
		throw new AssertionError("no definition " + key + " in " + list);
	}

	private ResultActions command(String token, String type, Map<String, Object> input)
			throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input)));
	}

	private JsonNode result(ResultActions actions) throws Exception {
		return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString())
				.path("entity");
	}

	private Project newProject(User admin, String name, String organizationName)
			throws Exception {
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(name);
		command.setText("organization definitions test");
		command.setOrganizationName(organizationName);
		return getCommandHandler().execute(command).getProject();
	}

	private void createUser(String username) throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditUserCommand command = getUserCommandFactory().newEditUserCommand();
		command.setEditedBy(admin);
		command.setUsername(username);
		command.setPassword(username);
		command.setRepassword(username);
		command.setName(username);
		command.setEmailAddress(username + "@example.com");
		command.setPhoneNumber("");
		command.setOrganizationName(organization);
		command.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(command);
	}

	private void addStakeholder(Project project, String username, Set<String> permissionKeys)
			throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		EditUserStakeholderCommand command = getProjectCommandFactory()
				.newEditUserStakeholderCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setUsername(username);
		command.setStakeholderPermissions(permissionKeys);
		getCommandHandler().execute(command);
	}

	private String login(String username) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username,
						"password", username))))
				.andExpect(status().isOk()).andReturn();
		return objectMapper.readTree(result.getResponse().getContentAsString()).get("token")
				.asString();
	}
}
