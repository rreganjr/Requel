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
package com.rreganjr.requel.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.identity.User;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.AddScenarioToUseCaseCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGoalRelationCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.command.RemoveActorFromActorContainerCommand;
import com.rreganjr.requel.project.command.RemoveGoalFromGoalContainerCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.service.api.dto.AddDomainResultDto;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #720: a project gets every link and every scenario that the domain's file has. In the fixture
 * (xml/domains/fixture-links.xml) one answer adds a goal, an actor, a story and a scenario, and another
 * the stakeholder, actor, story and use case that list them. A test takes the items off an answer to
 * put them in the base set, so that they arrive first.
 */
public class DomainLinksIT extends AbstractIntegrationTestCase {

	private static final String ITEMS = "Can a member keep a tool overnight?";
	private static final String ADD_ITEMS = "Yes, overnight";
	private static final String ITEM_REFS = "<adds><ref id=\"G2\"/><ref id=\"A2\"/><ref id=\"S2\"/><ref id=\"SC4\"/></adds>";

	private static final String OWNERS = "Does someone hand the tools out?";
	private static final String ADD_OWNERS = "Yes, at a desk";
	private static final String OWNER_REFS = "<adds><ref id=\"ST1\"/><ref id=\"A1\"/><ref id=\"S1\"/><ref id=\"UC1\"/>"
			+ "<ref id=\"SC1\"/><ref id=\"SC2\"/><ref id=\"SC3\"/></adds>";

	/** One goal supports the other. */
	private static final String RELATION = "<goalRelations><goalRelation relationType=\"Supports\" toGoal=\"G2\"/></goalRelations>";

	private static final String SAFE = "Tools are safe to use";
	private static final String ON_TIME = "Tools come back on time";
	private static final String DESK = "Lend a tool at the desk";
	private static final String RESERVED = "Lend a reserved tool";
	private static final String REFUSE = "Refuse a member with an overdue tool";

	/** What the file says each owner has. */
	private static final Map<String, List<String>> ALL_LINKS = Map.ofEntries(
			Map.entry("Library Board: goals", List.of(SAFE, ON_TIME)),
			Map.entry("Librarian: goals", List.of(SAFE, ON_TIME)),
			Map.entry("Member borrows a drill: goals", List.of(ON_TIME)),
			Map.entry("Member borrows a drill: actors", List.of("Librarian", "Member")),
			Map.entry("Member borrows a drill: scenarios", List.of(DESK, "Return a tool")),
			Map.entry("Member returns a saw late: actors", List.of("Member")),
			Map.entry("Lend a tool: goals", List.of(SAFE, ON_TIME)),
			Map.entry("Lend a tool: actors", List.of("Member")),
			Map.entry("Lend a tool: stories", List.of("Member borrows a drill", "Member returns a saw late")),
			Map.entry("Lend a tool: main scenario", List.of(DESK)),
			Map.entry("Lend a tool: other scenarios", List.of(RESERVED, REFUSE)),
			Map.entry(SAFE + ": Supports", List.of(ON_TIME)));

	@Autowired
	private DomainLoader loader;

	@Autowired
	private CommandGateway commandGateway;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private User admin;
	private String ts;
	private String key;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
		key = "links-" + ts;
	}

	// ---- links both ways ----

	@Test
	void whatAnAnswerAddsIsLinkedToTheOwnersThatWereThereFirst() throws Exception {
		load(file().replace(OWNER_REFS, ""));
		Project project = createProject("owners-first");
		addDomain("admin", project);
		assertThat(links(project)).containsEntry("Library Board: goals", List.of(SAFE))
				.containsEntry("Librarian: goals", List.of(SAFE))
				.containsEntry("Member borrows a drill: actors", List.of("Librarian"));

		choose("admin", project, ITEMS, ADD_ITEMS);

		assertThat(links(project)).isEqualTo(ALL_LINKS);
	}

	@Test
	void theOwnersThatAnAnswerAddsAreLinkedToWhatWasThereFirst() throws Exception {
		load(file().replace(ITEM_REFS, ""));
		Project project = createProject("items-first");
		addDomain("admin", project);

		choose("admin", project, OWNERS, ADD_OWNERS);

		assertThat(links(project)).isEqualTo(ALL_LINKS);
	}

	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void twoAnswersGiveTheSameLinksInEitherOrder(boolean ownersFirst) throws Exception {
		load(file());
		Project project = createProject("two-answers-" + ownersFirst);
		addDomain("admin", project);

		if (ownersFirst) {
			choose("admin", project, OWNERS, ADD_OWNERS);
			choose("admin", project, ITEMS, ADD_ITEMS);
		} else {
			choose("admin", project, ITEMS, ADD_ITEMS);
			choose("admin", project, OWNERS, ADD_OWNERS);
		}

		assertThat(links(project)).isEqualTo(ALL_LINKS);
	}

	@Test
	void answeringAgainAddsNoSecondLink() throws Exception {
		load(file());
		Project project = createProject("again");
		addDomain("admin", project);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		Map<String, Integer> before = rows(project);
		assertThat(before).containsEntry("goals", 2).containsEntry("scenarios", 9)
				.containsEntry("stakeholders_goals", 2).containsEntry("usecase_scenarios", 2)
				.containsEntry("goal_relations", 1);

		choose("admin", project, ITEMS, ADD_ITEMS);
		choose("admin", project, OWNERS, ADD_OWNERS);

		assertThat(rows(project)).isEqualTo(before);
	}

	/** The answer asks for Edit on what it adds, a scenario; the story it would change was there before. */
	@Test
	void anAnswerLeavesItsScenarioOffAStoryThePersonMayNotEdit() throws Exception {
		load(file().replace(OWNER_REFS, "").replace(ITEM_REFS, "<adds><ref id=\"SC4\"/></adds>"));
		Project project = createProject("no-story-edit");
		addDomain("admin", project);

		choose(userWith(project, Annotation.class, Actor.class, Scenario.class), project, ITEMS, ADD_ITEMS);

		assertThat(links(project)).containsEntry("Member borrows a drill: scenarios", List.of(DESK));
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM scenarios WHERE projectordomain_id = ?"
				+ " AND name = 'Return a tool'", Integer.class, project.getId())).isEqualTo(1);

		choose("admin", project, ITEMS, ADD_ITEMS);

		assertThat(links(project)).isEqualTo(ALL_LINKS);
	}

	/** The use case only brings its primary actor along: a link of that actor's that was taken out stays out. */
	@Test
	void anAnswerLeavesOutTheLinksOfWhatItOnlyBringsAlong() throws Exception {
		load(file().replace(OWNER_REFS, OWNER_REFS.replace("<ref id=\"A1\"/><ref id=\"S1\"/>", "")));
		Project project = createProject("brings-along");
		addDomain("admin", project);
		assertThat(links(project)).containsEntry("Member borrows a drill: actors", List.of("Librarian"))
				.containsEntry("Librarian: goals", List.of(SAFE));
		takeOffStory(project, "Librarian");
		takeOffActor(project, SAFE);

		choose("admin", project, OWNERS, ADD_OWNERS);

		assertThat(links(project)).doesNotContainKey("Member borrows a drill: actors").doesNotContainKey("Librarian: goals")
				.containsEntry("Library Board: goals", List.of(SAFE))
				.containsEntry("Lend a tool: stories", List.of("Member borrows a drill"))
				.containsEntry("Lend a tool: other scenarios", List.of(RESERVED, REFUSE));
	}

	/** As the guide says: the answer adds the Librarian itself. */
	@Test
	void anAnswerChosenAgainPutsBackTheLinksOfWhatItAdds() throws Exception {
		load(file());
		Project project = createProject("chosen-again");
		addDomain("admin", project);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		takeOffStory(project, "Librarian");
		takeOffActor(project, SAFE);

		choose("admin", project, OWNERS, ADD_OWNERS);

		assertThat(links(project)).isEqualTo(ALL_LINKS);
	}

	// ---- a use case's scenarios ----

	@Test
	void aUseCaseArrivesWithItsOtherScenariosAndTheirStepsNameItsPrimaryActor() throws Exception {
		load(file().replace(OWNER_REFS, ""));
		Project project = createProject("three-scenarios");

		addDomain("admin", project);

		inTransaction(() -> {
			UseCase lend = useCase(project);
			assertThat(lend.getScenario().getName()).isEqualTo(DESK);
			assertThat(names(lend.getAdditionalScenarios())).containsExactly(RESERVED, REFUSE);
			assertThat(steps(project, DESK)).containsExactly("Librarian checks the member's card",
					"The system records the loan");
			assertThat(steps(project, RESERVED)).containsExactly("Librarian checks the member's card",
					"Librarian takes the reserved tool from the shelf", "The system records the loan");
			assertThat(steps(project, REFUSE)).containsExactly("Librarian checks the member's card",
					"Librarian asks for the overdue tool");
			return null;
		});
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM scenarios WHERE projectordomain_id = ?"
				+ " AND name = 'checks the member''s card'", Integer.class, project.getId()))
				.as("the step the three share").isEqualTo(1);
	}

	/** Its own scenarios and primary actor stay; one of the domain's that has other steps keeps them, and is asked about. */
	@Test
	void aUseCaseTheProjectHasGainsTheScenariosItLacksAndLosesNone() throws Exception {
		load(file().replace(OWNER_REFS, ""));
		Project project = createProject("own-use-case");
		createUseCase(project, "Lend a tool", "Volunteer");
		Scenario byPost = createScenario(project, "Lend a tool by post", "The volunteer wraps the tool");
		createScenario(project, RESERVED, "The volunteer finds the tool");
		addScenario(project, byPost);

		addDomain("admin", project);
		choose("admin", project, ITEMS, ADD_ITEMS);

		inTransaction(() -> {
			UseCase lend = useCase(project);
			assertThat(lend.getPrimaryActor().getName()).isEqualTo("Volunteer");
			assertThat(lend.getScenario().getName()).isEqualTo("Lend a tool");
			assertThat(names(lend.getAdditionalScenarios())).containsExactly(RESERVED, DESK, "Lend a tool by post",
					REFUSE);
			assertThat(steps(project, RESERVED)).containsExactly("The volunteer finds the tool");
			return null;
		});
		assertThat(openIssues(project)).containsOnlyOnce(
				"The Links " + ts + " domain's version 1 has different steps for this scenario.");
	}

	// ---- a later version ----

	/** The file without the links that its second version has: each item is in an answer of the first. */
	private String withoutLinks() throws Exception {
		return file().replace("<goalRef>G2</goalRef>", "").replace("<actorRef>A2</actorRef>", "")
				.replace("<storyRef>S2</storyRef>", "").replace("<scenarioRef>SC4</scenarioRef>", "")
				.replace("<additionalScenarios><scenarioRef>SC2</scenarioRef><scenarioRef>SC3</scenarioRef></additionalScenarios>", "")
				.replace(RELATION, "");
	}

	@Test
	void aLaterVersionLinksWhatTheProjectHasAndCopiesNoAnswerAgain() throws Exception {
		load(withoutLinks());
		Project project = createProject("update");
		addDomain("admin", project);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		assertThat(links(project)).doesNotContainKey("Lend a tool: other scenarios")
				.containsEntry("Library Board: goals", List.of(SAFE));

		load(secondVersion(file()).replace("<goal id=\"G2\"", "<goal id=\"G3\" revision=\"1\"><name>Tools are clean</name></goal><goal id=\"G2\"")
				.replace("<ref id=\"G2\"/>", "<ref id=\"G2\"/><ref id=\"G3\"/>"));
		AddDomainResultDto result = addDomain("admin", project);

		assertThat(result.outcome()).isEqualTo("UPDATED");
		assertThat(result.created()).isZero();
		assertThat(links(project)).isEqualTo(ALL_LINKS);
		assertThat(jdbcTemplate.queryForList("SELECT name FROM goals WHERE projectordomain_id = ? ORDER BY name",
				String.class, project.getId())).containsExactly(SAFE, ON_TIME);
	}

	/** The base set adds a goal only, so that is all the update needs Edit on. */
	@Test
	void aLaterVersionLeavesOutTheLinksThePersonMayNotMake() throws Exception {
		load(withoutLinks());
		Project project = createProject("update-goals-only");
		addDomain("admin", project);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		Map<String, List<String>> before = links(project);
		String username = userWith(project, Annotation.class, Goal.class);

		load(secondVersion(file()));
		assertThat(addDomain(username, project).outcome()).isEqualTo("UPDATED");

		Map<String, List<String>> expected = new TreeMap<>(before);
		ALL_LINKS.forEach((owner, items) -> {
			if (owner.endsWith(": goals") || owner.endsWith(": Supports")) {
				expected.put(owner, items);
			}
		});
		assertThat(links(project)).isEqualTo(expected);

		assertThat(addDomain("admin", project).outcome()).isEqualTo("UNCHANGED");
		assertThat(links(project)).isEqualTo(expected);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		assertThat(links(project)).as("the answers, chosen again by someone who may").isEqualTo(ALL_LINKS);
	}

	/** Nothing records that a link was taken out, so the file decides. */
	@Test
	void aLaterVersionPutsBackALinkThatWasTakenOut() throws Exception {
		load(file());
		Project project = createProject("update-taken-out");
		addDomain("admin", project);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		takeOffStory(project, "Librarian");
		assertThat(links(project)).containsEntry("Member borrows a drill: actors", List.of("Member"));

		load(secondVersion(file()));
		addDomain("admin", project);

		assertThat(links(project)).isEqualTo(ALL_LINKS);
	}

	// ---- a relation the project has in its own way ----

	/** A pair of goals holds one relation in each direction, so the domain's would refuse the whole update. */
	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void aLaterVersionKeepsARelationThatSomebodyRetyped(boolean inBaseSet) throws Exception {
		String file = withGoals(inBaseSet, "Supports");
		Project project = withDomain("retyped-" + inBaseSet, file);
		relate(project, SAFE, ON_TIME, "Refines");

		load(secondVersion(file));
		assertThat(addDomain("admin", project).outcome()).isEqualTo("UPDATED");
		assertThat(relations(project)).containsExactly(SAFE + " Refines " + ON_TIME);

		choose("admin", project, ITEMS, ADD_ITEMS);
		assertThat(relations(project)).containsExactly(SAFE + " Refines " + ON_TIME);
	}

	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void aLaterVersionThatRetypesARelationLeavesTheProjectsAsItIs(boolean inBaseSet) throws Exception {
		Project project = withDomain("next-type-" + inBaseSet, withGoals(inBaseSet, "Supports"));

		load(secondVersion(withGoals(inBaseSet, "DependsOn")));
		assertThat(addDomain("admin", project).outcome()).isEqualTo("UPDATED");

		assertThat(relations(project)).containsExactly(SAFE + " Supports " + ON_TIME);
	}

	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void aLaterVersionTakesASymmetricRelationEnteredTheOtherWayRoundAsItsOwn(boolean inBaseSet) throws Exception {
		Project project = withDomain("other-way-" + inBaseSet, withGoals(inBaseSet, "Supports").replace(RELATION, ""));
		relate(project, ON_TIME, SAFE, "Conflicts");

		load(secondVersion(withGoals(inBaseSet, "Conflicts")));
		assertThat(addDomain("admin", project).outcome()).isEqualTo("UPDATED");

		assertThat(relations(project)).containsExactly(ON_TIME + " Conflicts " + SAFE);
	}

	/** A directed one the other way round says something else, so the domain's is added. */
	@Test
	void aLaterVersionAddsADirectedRelationBesideOneTheOtherWayRound() throws Exception {
		Project project = withDomain("directed", withoutLinks());
		relate(project, ON_TIME, SAFE, "Supports");

		load(secondVersion(file()));
		addDomain("admin", project);

		assertThat(relations(project)).containsExactlyInAnyOrder(ON_TIME + " Supports " + SAFE,
				SAFE + " Supports " + ON_TIME);
	}

	/** A mistake in the file, which the checker lets through. */
	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void aGoalThatTheFileRelatesToItselfGetsNoRelation(boolean inBaseSet) throws Exception {
		Project project = withDomain("itself-" + inBaseSet, withGoals(inBaseSet, "Supports").replace(RELATION, ""));

		load(secondVersion(withGoals(inBaseSet, "Supports").replace(RELATION, RELATION.replace("G2", "G1"))));
		assertThat(addDomain("admin", project).outcome()).isEqualTo("UPDATED");
		choose("admin", project, ITEMS, ADD_ITEMS);

		assertThat(relations(project)).isEmpty();
	}

	/** The file with both goals in the base set, or both in an answer, and a relation of this type. */
	private String withGoals(boolean inBaseSet, String type) throws Exception {
		return file().replace("relationType=\"Supports\"", "relationType=\"" + type + "\"")
				.replace("<adds><ref id=\"G2\"/>", inBaseSet ? "<adds>" : "<adds><ref id=\"G1\"/><ref id=\"G2\"/>");
	}

	/** A project that has the domain and both answers. */
	private Project withDomain(String label, String file) throws Exception {
		load(file);
		Project project = createProject(label);
		addDomain("admin", project);
		choose("admin", project, OWNERS, ADD_OWNERS);
		choose("admin", project, ITEMS, ADD_ITEMS);
		return project;
	}

	// ---- helpers ----

	private String file() throws Exception {
		return new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.LINKS_FIXTURE), key, "Links " + ts), StandardCharsets.UTF_8);
	}

	private static String secondVersion(String file) {
		return file.replace("version=\"1\">", "version=\"2\">");
	}

	private void load(String file) throws Exception {
		loader.load(file.getBytes(StandardCharsets.UTF_8), getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME));
	}

	/** What each owner in the project has, by name; one with none of a kind isn't there. */
	private Map<String, List<String>> links(Project project) {
		return inTransaction(() -> {
			Project p = reload(project);
			Map<String, List<String>> links = new TreeMap<>();
			for (Stakeholder stakeholder : p.getStakeholders()) {
				if (!stakeholder.isUserStakeholder()) {
					put(links, stakeholder.getName(), "goals", stakeholder.getGoals());
				}
			}
			for (Actor actor : p.getActors()) {
				put(links, actor.getName(), "goals", actor.getGoals());
			}
			for (Goal goal : p.getGoals()) {
				for (GoalRelation relation : goal.getRelationsFromThisGoal()) {
					put(links, goal.getName(), relation.getRelationType().name(), List.of(relation.getToGoal()));
				}
			}
			for (Story story : p.getStories()) {
				put(links, story.getName(), "goals", story.getGoals());
				put(links, story.getName(), "actors", story.getActors());
				put(links, story.getName(), "scenarios", story.getScenarios());
			}
			for (UseCase useCase : p.getUseCases()) {
				put(links, useCase.getName(), "goals", useCase.getGoals());
				put(links, useCase.getName(), "actors", useCase.getActors());
				put(links, useCase.getName(), "stories", useCase.getStories());
				put(links, useCase.getName(), "main scenario", List.of(useCase.getScenario()));
				put(links, useCase.getName(), "other scenarios", useCase.getAdditionalScenarios());
			}
			return links;
		});
	}

	private static void put(Map<String, List<String>> links, String owner, String kind,
			Collection<? extends ProjectOrDomainEntity> items) {
		if (!items.isEmpty()) {
			links.put(owner + ": " + kind, names(items));
		}
	}

	private static List<String> names(Collection<? extends ProjectOrDomainEntity> items) {
		return items.stream().map(ProjectOrDomainEntity::getName).sorted().toList();
	}

	/** The rows of the project's items and of every table that links them, both sides of a link. */
	private Map<String, Integer> rows(Project project) {
		Map<String, Integer> rows = new TreeMap<>();
		for (String table : List.of("goals", "actors", "stories", "scenarios", "usecases", "stakeholders")) {
			rows.put(table, count("SELECT COUNT(*) FROM " + table + " WHERE projectordomain_id = ?", project));
		}
		Map.of("stakeholders_goals", "goals_id:goals", "actor_goals", "goal_id:goals", "story_goals", "goal_id:goals",
				"usecase_goals", "goal_id:goals", "goals_goalcontainers", "goal_id:goals", "story_actors", "actor_id:actors",
				"usecase_actors", "actor_id:actors", "actor_actorcontainers", "actor_id:actors", "usecase_stories",
				"story_id:stories", "story_storycontainers", "story_id:stories").forEach((table, item) -> {
					String[] columnAndItems = item.split(":");
					rows.put(table, count("SELECT COUNT(*) FROM " + table + " l JOIN " + columnAndItems[1]
							+ " i ON i.id = l." + columnAndItems[0] + " WHERE i.projectordomain_id = ?", project));
				});
		rows.put("goal_relations", count("SELECT COUNT(*) FROM goal_relations r JOIN goals g ON g.id = r.from_goal_internal_id"
				+ " WHERE g.projectordomain_id = ?", project));
		for (String table : List.of("usecase_scenarios", "story_scenarios")) {
			rows.put(table, count("SELECT COUNT(*) FROM " + table + " l JOIN scenarios i ON i.id = l.scenario_id"
					+ " WHERE i.projectordomain_id = ?", project));
		}
		return rows;
	}

	private int count(String sql, Project project) {
		return jdbcTemplate.queryForObject(sql, Integer.class, project.getId());
	}

	private List<String> relations(Project project) {
		return jdbcTemplate.queryForList("SELECT CONCAT(f.name, ' ', r.relation_type, ' ', t.name) FROM goal_relations r"
				+ " JOIN goals f ON f.id = r.from_goal_internal_id JOIN goals t ON t.id = r.to_goal_internal_id"
				+ " WHERE f.projectordomain_id = ?", String.class, project.getId());
	}

	private Goal goal(Project project, String name) throws Exception {
		return getProjectRepository().findGoalByProjectOrDomainAndName(reload(project), name);
	}

	/** Gives the relation from one goal to the other this type, or adds one. */
	private void relate(Project project, String from, String to, String type) {
		inTransaction(() -> {
			EditGoalRelationCommand cmd = getProjectCommandFactory().newEditGoalRelationCommand();
			cmd.setEditedBy(admin);
			cmd.setProjectOrDomain(reload(project));
			cmd.setGoalRelation(goal(project, from).getRelationsFromThisGoal().stream()
					.filter(relation -> relation.getToGoal().getName().equals(to)).findFirst().orElse(null));
			cmd.setFromGoal(from);
			cmd.setToGoal(to);
			cmd.setRelationType(type);
			return getCommandHandler().execute(cmd);
		});
	}

	private void takeOffStory(Project project, String actor) {
		inTransaction(() -> {
			RemoveActorFromActorContainerCommand cmd = getProjectCommandFactory().newRemoveActorFromActorContainerCommand();
			cmd.setEditedBy(admin);
			cmd.setActor(getProjectRepository().findActorByProjectOrDomainAndName(reload(project), actor));
			cmd.setActorContainer(getProjectRepository().findStoryByProjectOrDomainAndName(reload(project),
					"Member borrows a drill"));
			return getCommandHandler().execute(cmd);
		});
	}

	private void takeOffActor(Project project, String goal) {
		inTransaction(() -> {
			RemoveGoalFromGoalContainerCommand cmd = getProjectCommandFactory().newRemoveGoalFromGoalContainerCommand();
			cmd.setEditedBy(admin);
			cmd.setGoal(goal(project, goal));
			cmd.setGoalContainer(getProjectRepository().findActorByProjectOrDomainAndName(reload(project), "Librarian"));
			return getCommandHandler().execute(cmd);
		});
	}

	private UseCase useCase(Project project) throws Exception {
		return getProjectRepository().findUseCaseByProjectOrDomainAndName(reload(project), "Lend a tool");
	}

	/** A scenario's steps as they read. */
	private List<String> steps(Project project, String scenario) throws Exception {
		List<String> steps = new ArrayList<>();
		for (Step step : getProjectRepository().findScenarioByProjectOrDomainAndName(reload(project), scenario).getSteps()) {
			steps.add(StepNames.display(step));
		}
		return steps;
	}

	private AddDomainResultDto addDomain(String username, Project project) throws GatewayException {
		return (AddDomainResultDto) send(username, "AddDomain",
				Map.of("projectName", project.getName(), "domainKey", key));
	}

	private void choose(String username, Project project, String question, String answer) throws GatewayException {
		Map<String, Object> ids = jdbcTemplate.queryForMap("SELECT a.id AS issue_id, p.id AS position_id FROM annotations a"
				+ " JOIN position_issue pi ON pi.issue_id = a.id JOIN positions p ON p.id = pi.position_id"
				+ " WHERE a.grouping_object_id = ? AND a.text = ? AND p.text = ?", project.getId(), question, answer);
		send(username, "ResolveIssue", Map.of("projectName", project.getName(), "issueId", ids.get("issue_id"),
				"positionId", ids.get("position_id")));
	}

	private Object send(String username, String command, Map<String, Object> input) throws GatewayException {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken(username, "x", List.of()));
		try {
			return commandGateway.execute(new GatewayRequest(command, input, "domain-links-it")).result();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	private List<String> openIssues(Project project) {
		return jdbcTemplate.queryForList("SELECT a.text FROM annotations a WHERE a.grouping_object_id = ?"
				+ " AND a.annotation_type LIKE '%Issue%' AND a.resolved_by_position_id IS NULL", String.class, project.getId());
	}

	private interface Work<T> {
		T run() throws Exception;
	}

	private <T> T inTransaction(Work<T> work) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			try {
				return work.run();
			} catch (RuntimeException | Error e) {
				throw e;
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});
	}

	private Project reload(Project project) throws Exception {
		return EntityProxyInterceptor.unwrap(getProjectRepository().findProjectByName(project.getName()));
	}

	private Project createProject(String label) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(label + "-" + ts);
		cmd.setText("domain links test project");
		cmd.setOrganizationName("DomainLinksOrg-" + ts);
		return getCommandHandler().execute(cmd).getProject();
	}

	private void createUseCase(Project project, String name, String primaryActor) throws Exception {
		EditActorCommand actor = getProjectCommandFactory().newEditActorCommand();
		actor.setEditedBy(admin);
		actor.setActorContainer(project);
		actor.setName(primaryActor);
		getCommandHandler().execute(actor);
		EditUseCaseCommand cmd = getProjectCommandFactory().newEditUseCaseCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText("Ours.");
		cmd.setPrimaryActorName(primaryActor);
		getCommandHandler().execute(cmd);
	}

	private Scenario createScenario(Project project, String name, String step) throws Exception {
		EditScenarioStepCommand stepCommand = getProjectCommandFactory().newEditScenarioStepCommand();
		stepCommand.setEditedBy(admin);
		stepCommand.setProjectOrDomain(project);
		stepCommand.setName(step);
		stepCommand.setScenarioTypeName("Primary");
		EditScenarioCommand cmd = getProjectCommandFactory().newEditScenarioCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setScenarioTypeName("Primary");
		cmd.setStepCommands(List.of(stepCommand));
		return getCommandHandler().execute(cmd).getScenario();
	}

	/** Gives the project's use case another scenario. */
	private void addScenario(Project project, Scenario scenario) throws Exception {
		AddScenarioToUseCaseCommand cmd = getProjectCommandFactory().newAddScenarioToUseCaseCommand();
		cmd.setEditedBy(admin);
		cmd.setUseCase(useCase(project));
		cmd.setScenario(scenario);
		getCommandHandler().execute(cmd);
	}

	/** A user on the project who may edit these types and nothing else. */
	private String userWith(Project project, Class<?>... types) throws Exception {
		String username = "links-" + ts;
		EditUserCommand user = getUserCommandFactory().newEditUserCommand();
		user.setEditedBy((com.rreganjr.requel.user.User) admin);
		user.setUsername(username);
		user.setPassword("links-test");
		user.setRepassword("links-test");
		user.setName(username);
		user.setEmailAddress(username + "@example.com");
		user.setPhoneNumber("");
		user.setOrganizationName("DomainLinksOrg");
		user.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(user);
		Set<String> permissions = new HashSet<>();
		for (Class<?> type : types) {
			permissions.add(StakeholderPermissionImpl.generatePermissionKey(type, StakeholderPermissionType.Edit));
		}
		EditUserStakeholderCommand stakeholder = getProjectCommandFactory().newEditUserStakeholderCommand();
		stakeholder.setEditedBy(admin);
		stakeholder.setProjectOrDomain(project);
		stakeholder.setUsername(username);
		stakeholder.setStakeholderPermissions(permissions);
		getCommandHandler().execute(stakeholder);
		return username;
	}
}
