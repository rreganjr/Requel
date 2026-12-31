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

	/** #645: the base set's stakeholder, elements and relationship, and nothing for a user. */
	@Test
	void theBaseSetsModelAndStakeholderAreAddedOnceAndNoAccountIsMade() throws Exception {
		String key = loadModel();
		Project project = createProject("model");
		int users = count("SELECT COUNT(*) FROM users");
		int permissions = count("SELECT COUNT(*) FROM stakeholders_permissions");

		AddDomainResultDto result = addDomain("admin", project, key);

		assertThat(result.created()).isEqualTo(7);
		assertThat(result.linked()).isZero();
		assertThat(elements(project)).containsExactly("Shop|SYSTEM|null|null", "Web App|CONTAINER|Angular|Shop");
		assertThat(relationships(project)).containsExactly("Customer > Web App: Buys products with (HTTPS)");
		assertThat(count("SELECT COUNT(*) FROM model_relationship_use_cases mu JOIN model_relationships r"
				+ " ON r.id = mu.relationship_id WHERE r.projectordomain_id = " + project.getId())).isEqualTo(1);
		assertThat(accountlessStakeholders(project)).containsExactly("Finance Team");
		assertThat(count("SELECT COUNT(*) FROM stakeholders_goals sg JOIN stakeholders s ON s.id = sg.abstract_stakeholder_id"
				+ " WHERE s.name = 'Finance Team' AND s.projectordomain_id = " + project.getId())).isEqualTo(1);
		assertThat(count("SELECT COUNT(*) FROM users")).isEqualTo(users);
		assertThat(count("SELECT COUNT(*) FROM stakeholders_permissions")).isEqualTo(permissions);

		// the same content as a later version matches all of it and adds nothing
		loader.load(new String(model(key), StandardCharsets.UTF_8).replace("version=\"1\">", "version=\"2\">")
				.getBytes(StandardCharsets.UTF_8), assistant());
		AddDomainResultDto again = addDomain("admin", project, key);
		assertThat(again.outcome()).isEqualTo("UPDATED");
		assertThat(again.created()).isZero();
		assertThat(again.linked()).isEqualTo(7);
		assertThat(elements(project)).hasSize(2);
		assertThat(relationships(project)).hasSize(1);
	}

	/** #645: what the project says stays; only what it left blank is filled in. */
	@Test
	void aMatchingElementRelationshipAndStakeholderKeepWhatTheProjectSays() throws Exception {
		String key = loadModel();
		Project project = createProject("model-match");
		asUser("admin", () -> {
			run("EditNonUserStakeholder", project, Map.of("name", "Finance Team", "text", "Our own words."));
			run("EditSolutionElement", project, Map.of("name", "SHOP", "kind", "SYSTEM"));
			Long shop = id("solution_elements", project, "SHOP");
			run("EditSolutionElement", project, Map.of("name", "Web App", "kind", "CONTAINER", "parentId", shop,
					"technology", "React"));
			run("EditActor", project, Map.of("name", "Customer"));
			return run("EditModelRelationship", project, Map.of("fromType", "Actor", "fromId",
					id("actors", project, "Customer"), "toType", "SolutionElement", "toId",
					id("solution_elements", project, "Web App"), "description", "Shops with"));
		});

		AddDomainResultDto result = addDomain("admin", project, key);

		assertThat(result.created()).isEqualTo(2); // the goal and the use case
		assertThat(result.linked()).isEqualTo(5);
		assertThat(elements(project)).containsExactly("SHOP|SYSTEM|null|null", "Web App|CONTAINER|React|SHOP");
		assertThat(jdbcTemplate.queryForObject("SELECT text FROM solution_elements WHERE id = ?", String.class,
				id("solution_elements", project, "SHOP"))).isEqualTo("The shop itself.");
		assertThat(relationships(project)).containsExactly("Customer > Web App: Shops with (HTTPS)");
		assertThat(jdbcTemplate.queryForObject("SELECT text FROM stakeholders WHERE id = ?", String.class,
				id("stakeholders", project, "Finance Team"))).isEqualTo("Our own words.");
	}

	/** #611: the same for an actor's description and kind, which a base set or an answer can bring. */
	@Test
	void aMatchingActorKeepsWhatTheProjectSaysAndGetsWhatItLeftBlank() throws Exception {
		String key = "fixture-kinds-" + ts;
		loader.load(new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), key,
				"Fixture Kinds " + ts), StandardCharsets.UTF_8)
				.replace("<actor id=\"A1\"", "<actor id=\"A1\" kind=\"SYSTEM\"")
				.getBytes(StandardCharsets.UTF_8), assistant());
		Project blank = createProject("actor-blank");
		Project ours = createProject("actor-ours");
		asUser("admin", () -> {
			run("EditActor", blank, Map.of("name", "Visitor"));
			return run("EditActor", ours, Map.of("name", "Visitor", "description", "Our own words.",
					"kind", "PERSON"));
		});

		addDomain("admin", blank, key);
		addDomain("admin", ours, key);

		assertThat(actor(blank, "Visitor")).containsExactly("Someone who reads the site.", "SYSTEM");
		assertThat(actor(ours, "Visitor")).containsExactly("Our own words.", "PERSON");
	}

	/** Its description and kind. */
	private List<String> actor(Project project, String name) {
		return jdbcTemplate.queryForObject("SELECT text, kind FROM actors WHERE id = ?",
				(row, n) -> java.util.Arrays.asList(row.getString(1), row.getString(2)), id("actors", project, name));
	}

	/** #645: each is created, counted and linked to the domain, though they share a name. */
	@Test
	void elementsOfOneNameInDifferentPlacesAreAllAdded() throws Exception {
		String key = "fixture-model-same-" + ts;
		loader.load(DomainLoaderIT.withSecondWebApp(DomainLoaderIT.rekey(DomainLoaderIT.read(
				DomainLoaderIT.MODEL_FIXTURE), key, "Fixture Model Same " + ts)), assistant());
		Project project = createProject("model-same");

		assertThat(addDomain("admin", project, key).created()).isEqualTo(10);

		assertThat(elements(project)).containsExactlyInAnyOrder("Back Office|SYSTEM|null|null",
				"Shop|SYSTEM|null|null", "Web App|CONTAINER|Angular|Shop", "Web App|CONTAINER|null|Back Office");
		assertThat(relationships(project)).hasSize(2);
		assertThat(count("SELECT COUNT(*) FROM entity_source_links l JOIN solution_elements e ON e.id = l.target_id"
				+ " WHERE l.target_type = 'SolutionElement' AND e.projectordomain_id = " + project.getId())).isEqualTo(4);
		assertThat(count("SELECT COUNT(*) FROM entity_source_links l JOIN model_relationships r ON r.id = l.target_id"
				+ " WHERE l.target_type = 'ModelRelationship' AND r.projectordomain_id = " + project.getId())).isEqualTo(2);
	}

	/**
	 * #645: a stakeholder in the base set needs Edit on Stakeholder. The base set has an actor, and editing
	 * actors grants editing elements and relationships, so those are refused in DomainOptionApplyIT.
	 */
	@Test
	void withoutStakeholderEditAddingAStakeholderIsRefusedAndNothingChanges() throws Exception {
		String key = loadModel();
		Project project = createProject("model-refused");
		String username = "model-nostake-" + ts;
		createProjectUser(username);
		Set<String> permissions = new HashSet<>();
		for (Class<?> type : List.of(Annotation.class, com.rreganjr.requel.project.Goal.class, UseCase.class)) {
			permissions.add(StakeholderPermissionImpl.generatePermissionKey(type, StakeholderPermissionType.Edit));
		}
		addStakeholder(project, username, permissions);

		assertThatThrownBy(() -> addDomain(username, project, key)).isInstanceOf(GatewayException.class)
				.satisfies(e -> assertThat(((GatewayException) e).getKind())
						.isEqualTo(GatewayException.Kind.UNAUTHORIZED));
		assertThat(names(project, "goals")).isEmpty();
		assertThat(elements(project)).isEmpty();
		assertThat(accountlessStakeholders(project)).isEmpty();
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

	private byte[] model(String key) throws Exception {
		return DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.MODEL_FIXTURE), key, "Fixture Model " + ts);
	}

	private String loadModel() throws Exception {
		String key = "fixture-model-" + ts;
		loader.load(model(key), assistant());
		return key;
	}

	private Object run(String command, Project project, Map<String, Object> values) throws GatewayException {
		Map<String, Object> input = new HashMap<>(values);
		input.put("projectName", project.getName());
		return commandGateway.execute(new GatewayRequest(command, input, "add-it")).result();
	}

	private int count(String sql) {
		return jdbcTemplate.queryForObject(sql, Integer.class);
	}

	private Long id(String table, Project project, String name) {
		return jdbcTemplate.queryForObject("SELECT id FROM " + table
				+ " WHERE projectordomain_id = ? AND name = ?", Long.class, project.getId(), name);
	}

	/** Each as name|kind|technology|parent. */
	private List<String> elements(Project project) {
		return jdbcTemplate.query("SELECT e.name, e.kind, e.technology, p.name FROM solution_elements e"
				+ " LEFT JOIN solution_elements p ON p.id = e.parent_id WHERE e.projectordomain_id = ? ORDER BY e.name",
				(row, n) -> row.getString(1) + "|" + row.getString(2) + "|" + row.getString(3) + "|"
						+ row.getString(4), project.getId());
	}

	/** Each as from > to: text (technology), for relationships from an actor to an element. */
	private List<String> relationships(Project project) {
		return jdbcTemplate.query("SELECT a.name, e.name, r.text, r.technology FROM model_relationships r"
				+ " JOIN actors a ON a.id = r.from_actor_id JOIN solution_elements e ON e.id = r.to_element_id"
				+ " WHERE r.projectordomain_id = ?", (row, n) -> row.getString(1) + " > " + row.getString(2) + ": "
						+ row.getString(3) + " (" + row.getString(4) + ")", project.getId());
	}

	private List<String> accountlessStakeholders(Project project) {
		return jdbcTemplate.queryForList("SELECT name FROM stakeholders WHERE projectordomain_id = ?"
				+ " AND user_id IS NULL ORDER BY name", String.class, project.getId());
	}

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
