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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.AddDomainResultDto;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;
import com.rreganjr.requel.service.api.dto.HideDomainResultDto;
import com.rreganjr.requel.service.api.dto.ProjectDomainDto;
import com.rreganjr.requel.service.domain.DomainQueryService;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #516: AddDomain copies a domain's base set into a project and raises its first questions, once per
 * version; HideDomain stops a domain being offered without breaking the projects that have it. The
 * fixture domain (domains/fixture-domain.xml) is loaded at startup; its base set is the goal "Pages
 * load fast", the actor Visitor, the story "Visitor finds the contact page" and the term "Site
 * Visitor".
 */
public class AddDomainIT extends AbstractIntegrationTestCase {

	private static final String FIRST_QUESTION = "Is this self-hosted, or built on a site builder?";

	@Autowired
	private CommandGateway commandGateway;

	@Autowired
	private QueryGateway queryGateway;

	@Autowired
	private DomainQueryService domainQueries;

	@Autowired
	private DomainLoader loader;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private User admin;
	private String ts;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
	}

	@Test
	void aProjectGetsTheBaseSetAndTheFirstQuestions() throws Exception {
		Project project = createProject("add");

		AddDomainResultDto result = addDomain("admin", project, "fixture-domain");

		assertThat(result.outcome()).isEqualTo("ADDED");
		assertThat(result.version()).isEqualTo(1);
		assertThat(result.questionsRaised()).isEqualTo(1);
		assertThat(names(project, "goals")).containsExactly("Pages load fast");
		assertThat(names(project, "actors")).containsExactly("Visitor");
		assertThat(names(project, "stories")).containsExactly("Visitor finds the contact page");
		assertThat(names(project, "terms")).containsExactly("Site Visitor");
		assertThat(names(project, "usecases")).isEmpty();
		assertThat(openIssueTexts(project)).containsExactly(FIRST_QUESTION);
		// the project's Open Issues read lists a question on the project itself
		assertThat(asUser("admin", () -> queryGateway.getOpenIssues(project.getName())))
				.singleElement().satisfies(issue -> {
					assertThat(issue.issueText()).isEqualTo(FIRST_QUESTION);
					assertThat(issue.entityType()).isEqualTo("Project");
					assertThat(issue.entityId()).isEqualTo(project.getId());
				});
		assertThat(projectDomains(project)).singleElement().satisfies(d -> {
			assertThat(d.key()).isEqualTo("fixture-domain");
			assertThat(d.name()).isEqualTo("Fixture Domain");
			assertThat(d.version()).isEqualTo(1);
			assertThat(d.loadedVersion()).isEqualTo(1);
			assertThat(d.hidden()).isFalse();
			assertThat(d.appliedBy()).isEqualTo("admin");
		});
	}

	@Test
	void addingTheSameDomainTwiceChangesNothing() throws Exception {
		Project project = createProject("twice");
		addDomain("admin", project, "fixture-domain");
		Map<String, Integer> before = counts(project);

		AddDomainResultDto again = addDomain("admin", project, "fixture-domain");

		assertThat(again.outcome()).isEqualTo("UNCHANGED");
		assertThat(again.previousVersion()).isEqualTo(1);
		assertThat(counts(project)).isEqualTo(before);
		assertThat(projectDomains(project)).hasSize(1);
	}

	@Test
	void twoDomainsWhoseBaseSetsShareAGoalNameLinkTheOneGoal() throws Exception {
		String key = "fixture-twin-" + ts;
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), key,
				"Fixture Twin " + ts), assistant());
		Project project = createProject("twin");

		addDomain("admin", project, "fixture-domain");
		AddDomainResultDto twin = addDomain("admin", project, key);

		assertThat(twin.created()).isZero();
		assertThat(twin.linked()).isEqualTo(4);
		assertThat(names(project, "goals")).containsExactly("Pages load fast");
		assertThat(projectDomains(project)).extracting(ProjectDomainDto::key)
				.containsExactlyInAnyOrder("fixture-domain", key);
	}

	@Test
	void aLaterVersionIsAppliedOverTheEarlierOne() throws Exception {
		String key = "fixture-upd-" + ts;
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), key,
				"Fixture Update " + ts), assistant());
		Project project = createProject("update");
		addDomain("admin", project, key);

		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE_V2), key,
				"Fixture Update " + ts), assistant());
		AddDomainResultDto updated = addDomain("admin", project, key);

		assertThat(updated.outcome()).isEqualTo("UPDATED");
		assertThat(updated.previousVersion()).isEqualTo(1);
		assertThat(updated.version()).isEqualTo(2);
		assertThat(names(project, "goals")).containsExactly("Pages load fast", "Pages load quickly");
		assertThat(projectDomains(project)).singleElement()
				.satisfies(d -> assertThat(d.version()).isEqualTo(2));
	}

	/** #644: what is added is the version the user reviewed, or nothing. */
	@Test
	void aVersionOtherThanTheReviewedOneIsRefusedAndNothingChanges() throws Exception {
		String key = "fixture-exp-" + ts;
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), key,
				"Fixture Expected " + ts), assistant());
		Project project = createProject("expected");
		assertThat(addDomain("admin", project, key, 1).outcome()).isEqualTo("ADDED");
		Map<String, Integer> before = counts(project);
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE_V2), key,
				"Fixture Expected " + ts), assistant());

		assertThatThrownBy(() -> addDomain("admin", project, key, 1)).isInstanceOf(GatewayException.class)
				.hasMessageContaining("is now version 2")
				.satisfies(e -> assertThat(((GatewayException) e).getKind())
						.isEqualTo(GatewayException.Kind.CONFLICT));

		assertThat(counts(project)).isEqualTo(before);
		assertThat(projectDomains(project)).singleElement()
				.satisfies(d -> assertThat(d.version()).isEqualTo(1));
		assertThat(addDomain("admin", project, key, 2).outcome()).isEqualTo("UPDATED");
	}

	@Test
	void withoutGoalEditAddingIsRefusedAndNothingChanges() throws Exception {
		Project project = createProject("refused");
		String username = "add-noedit-" + ts;
		createProjectUser(username);
		Set<String> permissions = new HashSet<>();
		for (Class<?> type : List.of(Annotation.class, Actor.class, UseCase.class, Scenario.class,
				Story.class, GlossaryTerm.class)) {
			permissions.add(StakeholderPermissionImpl.generatePermissionKey(type,
					StakeholderPermissionType.Edit));
		}
		addStakeholder(project, username, permissions);

		assertThatThrownBy(() -> addDomain(username, project, "fixture-domain"))
				.isInstanceOf(GatewayException.class);

		assertThat(names(project, "goals")).isEmpty();
		assertThat(names(project, "actors")).isEmpty();
		assertThat(openIssueTexts(project)).isEmpty();
		assertThat(projectDomains(project)).isEmpty();
	}

	@Test
	void anUnknownDomainIsRefused() throws Exception {
		Project project = createProject("unknown");
		assertThatThrownBy(() -> addDomain("admin", project, "no-such-domain-" + ts))
				.isInstanceOf(GatewayException.class).hasMessageContaining("no-such-domain");
	}

	@Test
	void deletingTheProjectRemovesItsDomainRecords() throws Exception {
		Project project = createProject("delete");
		addDomain("admin", project, "fixture-domain");
		Long id = project.getId();
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM project_domains WHERE project_id = ?",
				Integer.class, id)).isEqualTo(1);

		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		asUser("admin", () -> commandGateway.execute(new GatewayRequest("DeleteProject", input, "add-it")));

		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM project_domains WHERE project_id = ?",
				Integer.class, id)).isZero();
	}

	@Test
	void aHiddenDomainIsNotOfferedButItsProjectsKeepWorking() throws Exception {
		String key = "fixture-hide-" + ts;
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), key,
				"Fixture Hide " + ts), assistant());
		Project project = createProject("hide");
		addDomain("admin", project, key);
		String user = "hide-user-" + ts;
		createProjectUser(user);

		HideDomainResultDto hid = hide("admin", key, true);
		assertThat(hid.changed()).isTrue();
		assertThat(hide("admin", key, true).changed()).isFalse();

		assertThat(asUser(user, () -> queryGateway.listDomains())).extracting(DomainSummaryDto::key)
				.doesNotContain(key);
		assertThat(asUser("admin", () -> queryGateway.listDomains()))
				.filteredOn(d -> d.key().equals(key)).singleElement()
				.satisfies(d -> assertThat(d.hidden()).isTrue());
		assertThat(asUser(user, () -> queryGateway.getDomain(key)).key()).isEqualTo(key);
		assertThat(projectDomains(project)).singleElement()
				.satisfies(d -> assertThat(d.hidden()).isTrue());
		Project other = createProject("hide-other");
		assertThatThrownBy(() -> addDomain("admin", other, key))
				.isInstanceOf(GatewayException.class).hasMessageContaining("hidden");

		// a later version stays hidden
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE_V2), key,
				"Fixture Hide " + ts), assistant());
		assertThat(asUser("admin", () -> queryGateway.listDomains()))
				.filteredOn(d -> d.key().equals(key)).singleElement()
				.satisfies(d -> assertThat(d.hidden()).isTrue());

		assertThat(hide("admin", key, false).changed()).isTrue();
		assertThat(asUser(user, () -> queryGateway.listDomains())).extracting(DomainSummaryDto::key)
				.contains(key);
	}

	@Test
	void onlyASystemAdministratorHidesADomain() throws Exception {
		String user = "hide-nonadmin-" + ts;
		createProjectUser(user);
		assertThatThrownBy(() -> hide(user, "fixture-domain", true)).isInstanceOf(GatewayException.class);
	}

	// ---- helpers --------------------------------------------------------------------------------

	private AddDomainResultDto addDomain(String username, Project project, String key) throws GatewayException {
		return addDomain(username, project, key, null);
	}

	private AddDomainResultDto addDomain(String username, Project project, String key,
			Integer expectedVersion) throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("domainKey", key);
		if (expectedVersion != null) {
			input.put("expectedVersion", expectedVersion);
		}
		return asUser(username, () -> (AddDomainResultDto) commandGateway
				.execute(new GatewayRequest("AddDomain", input, "add-it")).result());
	}

	private HideDomainResultDto hide(String username, String key, boolean hidden) throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("domainKey", key);
		input.put("hidden", hidden);
		return asUser(username, () -> (HideDomainResultDto) commandGateway
				.execute(new GatewayRequest("HideDomain", input, "add-it")).result());
	}

	private List<ProjectDomainDto> projectDomains(Project project) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			try {
				return domainQueries.projectDomains(getProjectRepository().findProjectByName(project.getName()));
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	private List<String> names(Project project, String table) {
		return jdbcTemplate.queryForList("SELECT name FROM " + table
				+ " WHERE projectordomain_id = ? ORDER BY name", String.class, project.getId());
	}

	private List<String> openIssueTexts(Project project) {
		return jdbcTemplate.queryForList("SELECT a.text FROM annotations a WHERE a.grouping_object_id = ?"
				+ " AND a.annotation_type LIKE '%Issue%' AND a.resolved_by_position_id IS NULL",
				String.class, project.getId());
	}

	private Map<String, Integer> counts(Project project) {
		Map<String, Integer> counts = new java.util.TreeMap<>();
		for (String table : List.of("goals", "actors", "stories", "usecases", "terms")) {
			counts.put(table, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM " + table
					+ " WHERE projectordomain_id = ?", Integer.class, project.getId()));
		}
		counts.put("issues", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM annotations"
				+ " WHERE grouping_object_id = ? AND annotation_type LIKE '%Issue%'", Integer.class,
				project.getId()));
		return counts;
	}

	private User assistant() {
		return getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME);
	}

	private Project createProject(String label) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(label + "-" + ts);
		cmd.setText("add domain test project");
		cmd.setOrganizationName("AddDomainOrg-" + label + ts);
		return getCommandHandler().execute(cmd).getProject();
	}

	private void createProjectUser(String username) throws Exception {
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy((com.rreganjr.requel.user.User) admin);
		cmd.setUsername(username);
		cmd.setPassword("add-test");
		cmd.setRepassword("add-test");
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("AddDomainOrg");
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
	}

	private void addStakeholder(Project project, String username, Set<String> permissionKeys)
			throws Exception {
		EditUserStakeholderCommand cmd = getProjectCommandFactory().newEditUserStakeholderCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setUsername(username);
		cmd.setStakeholderPermissions(permissionKeys);
		getCommandHandler().execute(cmd);
	}

	private interface GatewayCall<T> {
		T call() throws GatewayException;
	}

	private static <T> T asUser(String username, GatewayCall<T> call) throws GatewayException {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken(username, "x", List.of()));
		try {
			return call.call();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}
}
