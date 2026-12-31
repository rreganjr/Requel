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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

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
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.EntitySourceLink;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProvenanceStore;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.project.impl.domain.DomainBundleCopier;
import com.rreganjr.requel.project.impl.domain.DomainQuestionRaiser;
import com.rreganjr.requel.service.api.dto.BulkIssueOutcomeDto;
import com.rreganjr.requel.service.api.dto.BulkResolveIssuesResultDto;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #515: a domain question raised on a project, answered with an option: the option's bundle is
 * copied, same-named entities are linked and their gaps filled, the copies record the domain as
 * their source, and the option's follow-on questions are raised. The fixture domain
 * (domains/fixture-domain.xml) is loaded at startup.
 */
public class DomainOptionApplyIT extends AbstractIntegrationTestCase {

	private static final String SELF_HOSTED = "Self-hosted";
	private static final String SITE_BUILDER = "A site builder";

	@Autowired
	private DomainRepository domainRepository;

	@Autowired
	private DomainQuestionRaiser raiser;

	@Autowired
	private com.rreganjr.requel.project.impl.domain.DomainBundleCopier copier;

	@Autowired
	private DomainLoader loader;

	@Autowired
	private ProvenanceStore provenance;

	@Autowired
	private CommandGateway commandGateway;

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
	void optionAAddsItsEntitiesAndRaisesItsFollowOn() throws Exception {
		Project project = createProject("apply-a");
		Long issueId = raiseFirstQuestion(project, "fixture-domain");
		assertThat(positionTexts(issueId)).containsExactly(SELF_HOSTED, SITE_BUILDER,
				DomainQuestionRaiser.IGNORE_TEXT);

		resolve("admin", project, issueId, SELF_HOSTED);

		assertThat(goalNames(project)).containsExactly("Keep the server patched");
		assertThat(actorNames(project)).containsExactly("Server Administrator");
		assertThat(resolved(issueId)).isTrue();
		Long followOn = openIssue(project, "Who patches the server?");
		assertThat(positionTexts(followOn)).containsExactly("Our team", "A managed host",
				DomainQuestionRaiser.IGNORE_TEXT);

		EntitySourceLink link = sourceOf(project, "Goal", "Keep the server patched");
		assertThat(link.getSource().getSystem()).isEqualTo(DomainBundleCopier.SOURCE_SYSTEM);
		assertThat(link.getSource().getExternalId()).isEqualTo("fixture-domain");
		assertThat(link.getFragment()).isEqualTo("1/O-SELF");
	}

	@Test
	void optionBOnAFreshProjectAddsItsEntitiesInstead() throws Exception {
		Project project = createProject("apply-b");
		Long issueId = raiseFirstQuestion(project, "fixture-domain");

		resolve("admin", project, issueId, SITE_BUILDER);

		assertThat(goalNames(project)).containsExactly("Live within the site builder plan");
		assertThat(actorNames(project)).containsExactly("Site Editor");
		assertThat(tagsOn("Goal", goalId(project, "Live within the site builder plan")))
				.containsExactly("constraint");
		inTransaction(() -> {
			Project p = reload(project);
			UseCase useCase = single(p.getUseCases());
			assertThat(useCase.getName()).isEqualTo("Publish a page");
			assertThat(useCase.getPrimaryActor().getName()).isEqualTo("Site Editor");
			assertThat(useCase.getScenario().getName()).isEqualTo("Publish a page in the site builder");
			assertThat(stepNames(useCase.getScenario())).containsExactly(
					"The editor opens the page in the site builder", "The editor publishes the page");
			return null;
		});
		assertThat(openIssueTexts(project)).isEmpty();
		// named by its place in the file: the option has no id
		assertThat(sourceOf(project, "UseCase", "Publish a page").getFragment()).isEqualTo("1/q1/o2");
	}

	/** #581: the issue raised on a project scenario whose steps differ from the domain's. */
	private static final String DIFFERING_STEPS =
			"The Fixture Domain domain's version 1 has different steps for this scenario.";

	/** #581: Use gives the scenario the domain's steps; the issue is raised once. */
	@Test
	void aScenarioWithOtherStepsIsAskedAboutAndUseGivesItTheDomainsSteps() throws Exception {
		Project project = createProject("apply-use-steps");
		createScenario(project, "Publish a page in the site builder", "The editor publishes the page");
		resolve("admin", project, raiseFirstQuestion(project, "fixture-domain"), SITE_BUILDER);
		Long issueId = openIssue(project, DIFFERING_STEPS);
		assertThat(positionTexts(issueId)).containsExactly("Use version 1's steps.",
				"Keep this scenario's steps.");
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM annotation_annotatable aa"
				+ " JOIN scenarios s ON s.id = aa.annotatable_id WHERE aa.annotation_id = ?"
				+ " AND s.name = 'Publish a page in the site builder'", Integer.class, issueId)).isEqualTo(1);

		// asked once per scenario and version
		assertThat(inTransaction(() -> {
			Project p = reload(project);
			Domain domain = domainRepository.findDomainByKey("fixture-domain").orElseThrow();
			return copier.differingScenarios(p, domain).stream()
					.map(d -> raiserRaisesAgain(p, domain, d)).toList();
		})).containsOnly(false);

		resolve("admin", project, issueId, "Use version 1's steps.");

		assertThat(resolved(issueId)).isTrue();
		inTransaction(() -> {
			Scenario scenario = getProjectRepository().findScenarioByProjectOrDomainAndName(reload(project),
					"Publish a page in the site builder");
			assertThat(stepNames(scenario)).containsExactly(
					"The editor opens the page in the site builder", "The editor publishes the page");
			return null;
		});
		assertThat(openIssueTexts(project)).isEmpty();
	}

	/** #581: Keep resolves the issue and leaves the scenario's steps as they were. */
	@Test
	void keepLeavesTheScenariosSteps() throws Exception {
		Project project = createProject("apply-keep-steps");
		createScenario(project, "Publish a page in the site builder", "The editor publishes the page");
		resolve("admin", project, raiseFirstQuestion(project, "fixture-domain"), SITE_BUILDER);
		Long issueId = openIssue(project, DIFFERING_STEPS);

		resolve("admin", project, issueId, "Keep this scenario's steps.");

		assertThat(resolved(issueId)).isTrue();
		inTransaction(() -> {
			Scenario scenario = getProjectRepository().findScenarioByProjectOrDomainAndName(reload(project),
					"Publish a page in the site builder");
			assertThat(stepNames(scenario)).containsExactly("The editor publishes the page");
			return null;
		});
	}

	private boolean raiserRaisesAgain(Project project, Domain domain,
			com.rreganjr.requel.project.impl.domain.DomainBundleCopier.DifferingSteps differing) {
		try {
			return raiser.raiseDifferingSteps(project, domain, differing, admin) != null;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void sameNamedEntitiesAreLinkedAndTheirGapsFilled() throws Exception {
		Project project = createProject("apply-link");
		createGoal(project, "Live within the site builder plan", "");
		createActor(project, "Site Editor", "Our own words for the editor.");
		createScenario(project, "Publish a page in the site builder", "The editor publishes the page");
		Long issueId = raiseFirstQuestion(project, "fixture-domain");

		resolve("admin", project, issueId, SITE_BUILDER);

		assertThat(goalNames(project)).containsExactly("Live within the site builder plan");
		assertThat(actorNames(project)).containsExactly("Site Editor");
		inTransaction(() -> {
			Project p = reload(project);
			Goal goal = getProjectRepository().findGoalByProjectOrDomainAndName(p,
					"Live within the site builder plan");
			assertThat(goal.getText()).isEqualTo(
					"The site builder's plan limits storage, plugins and traffic.");
			Actor actor = getProjectRepository().findActorByProjectOrDomainAndName(p, "Site Editor");
			assertThat(actor.getText()).isEqualTo("Our own words for the editor.");
			Scenario scenario = getProjectRepository().findScenarioByProjectOrDomainAndName(p,
					"Publish a page in the site builder");
			// #581: a scenario with other steps keeps them; the project is asked instead
			assertThat(stepNames(scenario)).containsExactly("The editor publishes the page");
			assertThat(single(p.getUseCases()).getScenario().getName())
					.isEqualTo("Publish a page in the site builder");
			return null;
		});
		assertThat(openIssueTexts(project)).containsExactly(DIFFERING_STEPS);
		assertThat(tagsOn("Goal", goalId(project, "Live within the site builder plan")))
				.containsExactly("constraint");
		// the linked goal was the project's, so it has no source; the new use case has
		assertThat(sources("Goal", goalId(project, "Live within the site builder plan"))).isEmpty();
		assertThat(sourceOf(project, "UseCase", "Publish a page").getFragment()).isEqualTo("1/q1/o2");
	}

	/**
	 * #565: the links between what an option copies, and to what the project already has. A goal
	 * relation both ways (to a goal the project had, from one it had), an actor's goals, a story's
	 * actors, goals and scenarios, and a use case's goals, actors and stories; a same-named use
	 * case with no description gets the domain's. Applying it again adds no second link.
	 */
	@Test
	void anOptionLinksWhatItCopiesToEachOtherAndToTheProjectsEntities() throws Exception {
		String key = "links-" + ts;
		String domain = """
				<?xml version="1.0" encoding="UTF-8"?>
				<domain xmlns="http://www.rreganjr.com/requel" key="%s" version="1">
				    <name>Links %s</name>
				    <description>Links between copied entities.</description>
				    <goals>
				        <goal id="G1" revision="1">
				            <text>Every order placed by noon ships the same day.</text>
				            <name>Orders ship the same day</name>
				            <goalRelations>
				                <goalRelation relationType="Refines" toGoal="G2"/>
				            </goalRelations>
				        </goal>
				        <goal id="G2" revision="1">
				            <text>Customers trust the shop with their orders.</text>
				            <name>Customers trust the shop</name>
				        </goal>
				        <goal id="G3" revision="1">
				            <text>Stock is counted every day.</text>
				            <name>Stock is counted daily</name>
				            <goalRelations>
				                <goalRelation relationType="Supports" toGoal="G1"/>
				            </goalRelations>
				        </goal>
				    </goals>
				    <actors>
				        <actor id="A1" revision="1">
				            <text>Someone who packs and ships orders.</text>
				            <goals><goalRef>G1</goalRef></goals>
				            <name>Clerk</name>
				        </actor>
				    </actors>
				    <stories>
				        <story id="S1" storyType="Success" revision="1">
				            <text>A clerk ships an order placed this morning.</text>
				            <actors><actorRef>A1</actorRef></actors>
				            <goals><goalRef>G1</goalRef></goals>
				            <name>Clerk ships a morning order</name>
				            <scenarios><scenarioRef>SC1</scenarioRef></scenarios>
				        </story>
				    </stories>
				    <scenarios>
				        <step id="P1" scenarioType="Primary" revision="1">
				            <name>The clerk packs the order</name>
				        </step>
				        <step id="P2" scenarioType="Primary" revision="1">
				            <name>The clerk hands the parcel to the carrier</name>
				        </step>
				        <scenario id="SC1" scenarioType="Primary" revision="1">
				            <name>Pack and hand over an order</name>
				            <steps>
				                <stepRef>P1</stepRef>
				                <stepRef>P2</stepRef>
				            </steps>
				        </scenario>
				    </scenarios>
				    <usecases>
				        <usecase id="UC1" revision="1">
				            <text>A clerk ships an order.</text>
				            <actors><actorRef>A1</actorRef></actors>
				            <goals><goalRef>G1</goalRef></goals>
				            <name>Ship an order</name>
				            <primaryActorRef>A1</primaryActorRef>
				            <stories><storyRef>S1</storyRef></stories>
				        </usecase>
				        <usecase id="UC2" revision="1">
				            <text>A clerk refunds a returned order.</text>
				            <name>Refund an order</name>
				            <primaryActorRef>A1</primaryActorRef>
				        </usecase>
				    </usecases>
				    <questions>
				        <question severity="HIGH">
				            <text>Does the shop ship physical goods?</text>
				            <option id="O-SHIP">
				                <text>Yes</text>
				                <adds>
				                    <ref id="G1"/>
				                    <ref id="G2"/>
				                    <ref id="A1"/>
				                    <ref id="S1"/>
				                    <ref id="SC1"/>
				                    <ref id="UC1"/>
				                    <ref id="UC2"/>
				                </adds>
				            </option>
				        </question>
				    </questions>
				</domain>
				""".formatted(key, ts);
		asUser("admin", () -> commandGateway.execute(new GatewayRequest("LoadDomain",
				Map.of("content", domain), "apply-it")));
		Project project = createProject("apply-links");
		createGoal(project, "Customers trust the shop", "");
		createGoal(project, "Stock is counted daily", "We count stock daily.");
		createActor(project, "Clerk", "Our clerk.");
		createUseCase(project, "Refund an order", "Clerk");

		Long issueId = raiseFirstQuestion(project, key);
		resolve("admin", project, issueId, "Yes");

		inTransaction(() -> {
			Project p = reload(project);
			Goal ship = getProjectRepository().findGoalByProjectOrDomainAndName(p, "Orders ship the same day");
			Goal trust = getProjectRepository().findGoalByProjectOrDomainAndName(p, "Customers trust the shop");
			Goal stock = getProjectRepository().findGoalByProjectOrDomainAndName(p, "Stock is counted daily");
			assertThat(relations(ship)).containsExactly("Refines Customers trust the shop");
			assertThat(relations(stock)).containsExactly("Supports Orders ship the same day");
			assertThat(trust.getText()).isEqualTo("Customers trust the shop with their orders.");

			Actor clerk = getProjectRepository().findActorByProjectOrDomainAndName(p, "Clerk");
			assertThat(clerk.getText()).isEqualTo("Our clerk.");
			assertThat(names(clerk.getGoals())).containsExactly("Orders ship the same day");

			com.rreganjr.requel.project.Story story = single(p.getStories());
			assertThat(names(story.getActors())).containsExactly("Clerk");
			assertThat(names(story.getGoals())).containsExactly("Orders ship the same day");
			assertThat(story.getScenarios()).extracting(Scenario::getName)
					.containsExactly("Pack and hand over an order");

			UseCase shipIt = getProjectRepository().findUseCaseByProjectOrDomainAndName(p, "Ship an order");
			assertThat(shipIt.getPrimaryActor().getName()).isEqualTo("Clerk");
			assertThat(names(shipIt.getActors())).containsExactly("Clerk");
			assertThat(names(shipIt.getGoals())).containsExactly("Orders ship the same day");
			assertThat(names(shipIt.getStories())).containsExactly("Clerk ships a morning order");

			UseCase refund = getProjectRepository().findUseCaseByProjectOrDomainAndName(p, "Refund an order");
			assertThat(refund.getText()).isEqualTo("A clerk refunds a returned order.");
			return null;
		});
		Map<String, Integer> before = counts(project);
		int relationsBefore = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM goal_relations",
				Integer.class);

		resolve("admin", project, issueId, "Yes");

		assertThat(counts(project)).isEqualTo(before);
		assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM goal_relations", Integer.class))
				.isEqualTo(relationsBefore);
	}

	private static List<String> relations(Goal goal) {
		return goal.getRelationsFromThisGoal().stream()
				.map(r -> r.getRelationType().name() + " " + r.getToGoal().getName()).sorted().toList();
	}

	private static List<String> names(java.util.Collection<? extends com.rreganjr.requel.project.ProjectOrDomainEntity> entities) {
		return entities.stream().map(com.rreganjr.requel.project.ProjectOrDomainEntity::getName).sorted().toList();
	}

	private void createUseCase(Project project, String name, String primaryActor) throws Exception {
		com.rreganjr.requel.project.command.EditUseCaseCommand cmd = getProjectCommandFactory()
				.newEditUseCaseCommand();
		cmd.setEditedBy(admin);
		cmd.setProjectOrDomain(project);
		cmd.setName(name);
		cmd.setText("");
		cmd.setPrimaryActorName(primaryActor);
		getCommandHandler().execute(cmd);
	}

	@Test
	void resolvingAgainOrTheFollowOnNeverDuplicates() throws Exception {
		Project project = createProject("apply-again");
		Long issueId = raiseFirstQuestion(project, "fixture-domain");
		resolve("admin", project, issueId, SELF_HOSTED);
		Long followOn = openIssue(project, "Who patches the server?");
		Map<String, Integer> before = counts(project);

		resolve("admin", project, followOn, "Our team");
		resolve("admin", project, issueId, SELF_HOSTED);
		inTransaction(() -> {
			Domain domain = domainRepository.findDomainByKey("fixture-domain").orElseThrow();
			assertThat(raiser.raise(reload(project), domain, domain.getTopLevelQuestions().get(0),
					admin)).isNull();
			return null;
		});

		assertThat(counts(project)).isEqualTo(before);
		assertThat(goalNames(project)).containsExactly("Keep the server patched");
		assertThat(openIssueTexts(project)).isEmpty();
	}

	@Test
	void withoutGoalEditAnOptionThatAddsGoalsIsRefused() throws Exception {
		Project project = createProject("apply-refused");
		Long issueId = raiseFirstQuestion(project, "fixture-domain");
		String username = "apply-noedit-" + ts;
		createProjectUser(username);
		Set<String> permissions = new java.util.HashSet<>();
		for (Class<?> type : List.of(Annotation.class, Actor.class, UseCase.class, Scenario.class,
				com.rreganjr.requel.project.Story.class, com.rreganjr.requel.project.GlossaryTerm.class)) {
			permissions.add(StakeholderPermissionImpl.generatePermissionKey(type,
					StakeholderPermissionType.Edit));
		}
		addStakeholder(project, username, permissions);

		assertThatThrownBy(() -> resolve(username, project, issueId, SITE_BUILDER))
				.isInstanceOf(GatewayException.class);

		assertThat(goalNames(project)).isEmpty();
		assertThat(actorNames(project)).isEmpty();
		assertThat(resolved(issueId)).isFalse();
	}

	@Test
	void aLaterVersionIsUsedWhenTheOptionStillMatches() throws Exception {
		String key = "fixture-apply-" + ts;
		String v1 = new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.FIXTURE), key,
				"Fixture Apply " + ts), StandardCharsets.UTF_8);
		loader.load(v1.getBytes(StandardCharsets.UTF_8), assistant());
		Project project = createProject("apply-v2");
		Long issueId = raiseFirstQuestion(project, key);

		String v2 = v1.replace("version=\"1\"", "version=\"2\"")
				.replace("<text>Self-hosted</text>", "<text>On our own server</text>")
				.replace("<text>A site builder</text>", "<text>A hosted site builder</text>");
		loader.load(v2.getBytes(StandardCharsets.UTF_8), assistant());

		// named by its place, and its text changed: refused, with what changed
		assertThatThrownBy(() -> resolve("admin", project, issueId, SITE_BUILDER))
				.isInstanceOf(GatewayException.class)
				.hasMessageContaining("A hosted site builder");
		assertThat(goalNames(project)).isEmpty();

		// named by its id: still the same option
		resolve("admin", project, issueId, SELF_HOSTED);
		assertThat(goalNames(project)).containsExactly("Keep the server patched");
		assertThat(sourceOf(project, "Goal", "Keep the server patched").getFragment())
				.isEqualTo("2/O-SELF");
	}

	@Test
	void bulkIgnoreClearsAQuestionAndApplyFixSkipsItAsAmbiguous() throws Exception {
		Project project = createProject("apply-bulk");
		Long issueId = raiseFirstQuestion(project, "fixture-domain");

		BulkResolveIssuesResultDto fix = bulk(project, List.of(issueId), "APPLY_FIX");
		assertThat(fix.outcomes()).singleElement().extracting(BulkIssueOutcomeDto::outcome)
				.isEqualTo(BulkIssueOutcomeDto.SKIPPED_AMBIGUOUS);

		BulkResolveIssuesResultDto ignore = bulk(project, List.of(issueId), "IGNORE");
		assertThat(ignore.outcomes()).singleElement().extracting(BulkIssueOutcomeDto::outcome)
				.isEqualTo(BulkIssueOutcomeDto.DONE);
		assertThat(resolved(issueId)).isTrue();
		assertThat(goalNames(project)).isEmpty();
	}

	/** #645: listed relationship first and child before parent, and every one arrives. */
	@Test
	void anAnswerAddsElementsRelationshipsAndStakeholdersWhateverTheirOrder() throws Exception {
		String key = loadModel();
		Project project = createProject("model");
		addDomain(project, key);
		Long question = openIssue(project, "Who takes the card payments?");

		resolve("admin", project, question, "The shop itself");

		assertThat(jdbcTemplate.queryForList("SELECT CONCAT(p.name, '/', e.name) FROM solution_elements e"
				+ " JOIN solution_elements p ON p.id = e.parent_id WHERE e.projectordomain_id = ? ORDER BY e.name",
				String.class, project.getId()))
				.containsExactly("Shop/Card Vault", "Card Vault/Token Service", "Shop/Web App");
		assertThat(elementRelationships(project)).containsExactly("Web App > Token Service");
		assertThat(jdbcTemplate.queryForList("SELECT name FROM stakeholders WHERE projectordomain_id = ?"
				+ " AND user_id IS NULL ORDER BY name", String.class, project.getId()))
				.containsExactly("Card Auditor", "Finance Team");
		assertThat(resolved(question)).isTrue();
		Long web = jdbcTemplate.queryForObject("SELECT id FROM solution_elements WHERE projectordomain_id = ?"
				+ " AND name = 'Web App'", Long.class, project.getId());
		assertThat(tagsOn("SolutionElement", web)).containsExactly("frontend");
		Long tokens = jdbcTemplate.queryForObject("SELECT id FROM solution_elements WHERE projectordomain_id = ?"
				+ " AND name = 'Token Service'", Long.class, project.getId());
		assertThat(sources("SolutionElement", tokens)).singleElement()
				.satisfies(link -> assertThat(link.getFragment()).isEqualTo("1/o-self"));
	}

	/** #645: an end that comes with another answer: refused whole until that answer is chosen. */
	@Test
	void aRelationshipWhoseEndTheProjectLacksRefusesTheWholeAnswerUntilItHasIt() throws Exception {
		String key = loadModel();
		Project project = createProject("model-end");
		addDomain(project, key);
		Long refunds = openIssue(project, "Are refunds automatic?");

		assertThatThrownBy(() -> resolve("admin", project, refunds, "Yes")).isInstanceOf(GatewayException.class)
				.hasMessageContaining("Payment Provider → Web App").hasMessageContaining("needs Payment Provider")
				.satisfies(e -> assertThat(((GatewayException) e).getKind())
						.isEqualTo(GatewayException.Kind.INVALID_INPUT));
		assertThat(actorNames(project)).containsExactly("Customer"); // not the Carrier, copied before it
		assertThat(resolved(refunds)).isFalse();

		resolve("admin", project, openIssue(project, "Who takes the card payments?"), "A payment provider");
		resolve("admin", project, refunds, "Yes");
		assertThat(actorNames(project)).containsExactly("Carrier", "Customer");
		assertThat(elementRelationships(project)).containsExactly("Payment Provider > Web App",
				"Web App > Payment Provider");
		assertThat(jdbcTemplate.queryForObject("SELECT is_external FROM solution_elements WHERE projectordomain_id = ?"
				+ " AND name = 'Payment Provider'", Boolean.class, project.getId())).isTrue();
	}

	// ---- helpers --------------------------------------------------------------------------------

	/** #645: each type an answer adds needs its own Edit; a stakeholder's is Stakeholder. */
	@Test
	void anAnswerNeedsEditOnEachModelTypeItAdds() throws Exception {
		String key = "fixture-model-edit-" + ts;
		// the refund answer adds a relationship and nothing else
		loader.load(new String(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.MODEL_FIXTURE), key,
				"Fixture Model Edit " + ts), java.nio.charset.StandardCharsets.UTF_8)
				.replace("<ref id=\"a-carrier\"/>", "").getBytes(java.nio.charset.StandardCharsets.UTF_8), assistant());
		Project project = createProject("model-edit");
		addDomain(project, key);
		Long payments = openIssue(project, "Who takes the card payments?");
		Long refunds = openIssue(project, "Are refunds automatic?");
		Class<?> stakeholder = com.rreganjr.requel.project.Stakeholder.class;
		Class<?> element = com.rreganjr.requel.project.SolutionElement.class; // brings ModelRelationship

		assertUnauthorized(userWith(project, "stake", stakeholder), project, payments, "The shop itself");
		assertUnauthorized(userWith(project, "element", element), project, payments, "The shop itself");
		assertUnauthorized(userWith(project, "stake2", stakeholder), project, refunds, "Yes");
		assertThat(elementRelationships(project)).isEmpty();

		resolve(userWith(project, "both", stakeholder, element), project, payments, "The shop itself");
		assertThat(elementRelationships(project)).containsExactly("Web App > Token Service");
	}

	/**
	 * #703: several questions of a domain have a "Yes", and each adds its own requirements. A "Yes"
	 * that someone writes under an issue of their own was the first of those, and it merged them, so
	 * choosing it on one question added what another one adds.
	 */
	@Test
	void anAnswerSomeoneWritesIsNotTheOptionOfAQuestion() throws Exception {
		String key = "two-questions-" + ts;
		loader.load(("""
				<domain xmlns="http://www.rreganjr.com/requel" key="%s" version="1">
				  <name>Two questions %s</name>
				  <goals>
				    <goal id="g-online" revision="1"><name>Sell online</name></goal>
				    <goal id="g-sunday" revision="1"><name>Open on Sunday</name></goal>
				  </goals>
				  <questions>
				    <question severity="LOW"><text>Is it sold online?</text>
				      <option id="o-online"><text>Yes</text><adds><ref id="g-online"/></adds></option>
				      <option id="o-shop"><text>No</text></option>
				    </question>
				    <question severity="LOW"><text>Is it open on Sunday?</text>
				      <option id="o-sunday"><text>Yes</text><adds><ref id="g-sunday"/></adds></option>
				      <option id="o-week"><text>No</text></option>
				    </question>
				  </questions>
				</domain>
				""").formatted(key, ts).getBytes(java.nio.charset.StandardCharsets.UTF_8), assistant());
		Project project = createProject("own-answer");
		addDomain(project, key);
		Long online = openIssue(project, "Is it sold online?");
		Long sunday = openIssue(project, "Is it open on Sunday?");
		Long yesOnline = positionId(online, "Yes");
		Long yesSunday = positionId(sunday, "Yes");
		createGoal(project, "Be worth it", "Each change pays for itself.");
		Long own = writeIssue(project, "Is this worth it?");
		Long other = writeIssue(project, "Is that worth it?");

		Long mine = writeAnswer(project, own, null, "Yes");

		assertThat(mine).isNotIn(yesOnline, yesSunday);
		assertThat(jdbcTemplate.queryForObject("SELECT position_type FROM positions WHERE id = ?",
				String.class, mine)).endsWith(".PositionImpl");
		assertThat(positionId(online, "Yes")).isEqualTo(yesOnline);
		assertThat(positionId(sunday, "Yes")).isEqualTo(yesSunday);
		assertThat(writeAnswer(project, other, null, "Yes")).as("a written one is still shared")
				.isEqualTo(mine);
		assertThat(writeAnswer(project, sunday, null, "Yes")).as("the question has it already")
				.isEqualTo(yesSunday);
		Long maybe = writeAnswer(project, sunday, null, "Maybe");
		assertThatThrownBy(() -> writeAnswer(project, sunday, maybe, "Yes"))
				.as("two answers of one question can't read the same")
				.hasStackTraceContaining("position " + yesSunday);

		resolve("admin", project, sunday, "Yes");

		assertThat(goalNames(project)).containsExactly("Be worth it", "Open on Sunday");
	}

	private Long writeIssue(Project project, String text) throws Exception {
		return asUser("admin", () -> ((com.rreganjr.requel.service.api.dto.IssueDto) commandGateway
				.execute(new GatewayRequest("EditIssue", Map.of("projectName", project.getName(),
						"entityType", "Goal", "entityId", goalId(project, "Be worth it"), "text", text),
						"apply-it")).result()).id());
	}

	private Long writeAnswer(Project project, Long issueId, Long positionId, String text)
			throws GatewayException {
		Map<String, Object> input = new HashMap<>(Map.of("projectName", project.getName(), "issueId",
				issueId, "text", text));
		if (positionId != null) {
			input.put("positionId", positionId);
		}
		return asUser("admin", () -> ((com.rreganjr.requel.service.api.dto.PositionDto) commandGateway
				.execute(new GatewayRequest("EditPosition", input, "apply-it")).result()).id());
	}

	private String userWith(Project project, String label, Class<?>... types) throws Exception {
		String username = "model-" + label + "-" + ts;
		createProjectUser(username);
		Set<String> permissions = new java.util.HashSet<>();
		permissions.add(StakeholderPermissionImpl.generatePermissionKey(Annotation.class,
				StakeholderPermissionType.Edit));
		for (Class<?> type : types) {
			permissions.add(StakeholderPermissionImpl.generatePermissionKey(type, StakeholderPermissionType.Edit));
		}
		addStakeholder(project, username, permissions);
		return username;
	}

	private void assertUnauthorized(String username, Project project, Long issueId, String answer) {
		assertThatThrownBy(() -> resolve(username, project, issueId, answer)).as(username)
				.isInstanceOf(GatewayException.class).satisfies(e -> assertThat(((GatewayException) e).getKind())
						.isEqualTo(GatewayException.Kind.UNAUTHORIZED));
		assertThat(resolved(issueId)).isFalse();
	}

	private String loadModel() throws Exception {
		String key = "fixture-model-apply-" + ts;
		loader.load(DomainLoaderIT.rekey(DomainLoaderIT.read(DomainLoaderIT.MODEL_FIXTURE), key,
				"Fixture Model Apply " + ts), assistant());
		return key;
	}

	private void addDomain(Project project, String key) throws GatewayException {
		asUser("admin", () -> commandGateway.execute(new GatewayRequest("AddDomain",
				Map.of("projectName", project.getName(), "domainKey", key), "apply-it")));
	}

	private List<String> elementRelationships(Project project) {
		return jdbcTemplate.queryForList("SELECT CONCAT(f.name, ' > ', t.name) FROM model_relationships r"
				+ " JOIN solution_elements f ON f.id = r.from_element_id JOIN solution_elements t"
				+ " ON t.id = r.to_element_id WHERE r.projectordomain_id = ? ORDER BY f.name", String.class,
				project.getId());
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

	private Long raiseFirstQuestion(Project project, String key) {
		return inTransaction(() -> {
			Domain domain = domainRepository.findDomainByKey(key).orElseThrow();
			DomainQuestion question = domain.getTopLevelQuestions().get(0);
			return raiser.raise(reload(project), domain, question, admin).getId();
		});
	}

	private List<String> positionTexts(Long issueId) {
		return jdbcTemplate.queryForList("SELECT p.text FROM positions p JOIN position_issue pi"
				+ " ON pi.position_id = p.id WHERE pi.issue_id = ? ORDER BY p.id", String.class, issueId);
	}

	private Long positionId(Long issueId, String text) {
		return jdbcTemplate.queryForObject("SELECT p.id FROM positions p JOIN position_issue pi"
				+ " ON pi.position_id = p.id WHERE pi.issue_id = ? AND p.text = ?", Long.class, issueId, text);
	}

	private boolean resolved(Long issueId) {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM annotations WHERE id = ?"
				+ " AND resolved_by_position_id IS NOT NULL", Integer.class, issueId) == 1;
	}

	private void resolve(String username, Project project, Long issueId, String optionText)
			throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("issueId", issueId);
		input.put("positionId", positionId(issueId, optionText));
		asUser(username, () -> commandGateway.execute(new GatewayRequest("ResolveIssue", input, "apply-it")));
	}

	private BulkResolveIssuesResultDto bulk(Project project, List<Long> ids, String action)
			throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("issueIds", ids);
		input.put("action", action);
		return asUser("admin", () -> (BulkResolveIssuesResultDto) commandGateway
				.execute(new GatewayRequest("BulkResolveIssues", input, "apply-it")).result());
	}

	private Long openIssue(Project project, String text) {
		return jdbcTemplate.queryForObject("SELECT a.id FROM annotations a WHERE a.grouping_object_id = ?"
				+ " AND a.text = ? AND a.resolved_by_position_id IS NULL", Long.class, project.getId(), text);
	}

	private List<String> openIssueTexts(Project project) {
		return jdbcTemplate.queryForList("SELECT a.text FROM annotations a WHERE a.grouping_object_id = ?"
				+ " AND a.annotation_type LIKE '%Issue%' AND a.resolved_by_position_id IS NULL",
				String.class, project.getId());
	}

	private List<String> goalNames(Project project) {
		return jdbcTemplate.queryForList("SELECT name FROM goals WHERE projectordomain_id = ? ORDER BY name",
				String.class, project.getId());
	}

	private List<String> actorNames(Project project) {
		return jdbcTemplate.queryForList("SELECT name FROM actors WHERE projectordomain_id = ? ORDER BY name",
				String.class, project.getId());
	}

	private Long goalId(Project project, String name) {
		return jdbcTemplate.queryForObject("SELECT id FROM goals WHERE projectordomain_id = ? AND name = ?",
				Long.class, project.getId(), name);
	}

	private Map<String, Integer> counts(Project project) {
		Map<String, Integer> counts = new TreeMap<>();
		for (String table : List.of("goals", "actors", "stories", "usecases", "terms")) {
			counts.put(table, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM " + table
					+ " WHERE projectordomain_id = ?", Integer.class, project.getId()));
		}
		counts.put("issues", jdbcTemplate.queryForObject("SELECT COUNT(*) FROM annotations"
				+ " WHERE grouping_object_id = ? AND annotation_type LIKE '%Issue%'", Integer.class,
				project.getId()));
		return counts;
	}

	private List<String> tagsOn(String type, Long id) {
		return jdbcTemplate.queryForList("SELECT t.`value` FROM tag t JOIN tag_taggable tt"
				+ " ON tt.tag_id = t.id WHERE tt.taggable_type = ? AND tt.taggable_id = ?", String.class,
				type, id);
	}

	private List<EntitySourceLink> sources(String type, Long id) {
		return inTransaction(() -> new ArrayList<>(provenance.linksForTarget(type, id)));
	}

	private EntitySourceLink sourceOf(Project project, String type, String name) {
		String table = Map.of("Goal", "goals", "UseCase", "usecases").get(type);
		Long id = jdbcTemplate.queryForObject("SELECT id FROM " + table
				+ " WHERE projectordomain_id = ? AND name = ?", Long.class, project.getId(), name);
		return inTransaction(() -> {
			List<EntitySourceLink> links = provenance.linksForTarget(type, id);
			assertThat(links).hasSize(1);
			EntitySourceLink link = links.get(0);
			link.getSource().getSystem(); // initialize while the session is open
			return link;
		});
	}

	private static List<String> stepNames(Scenario scenario) {
		List<String> names = new ArrayList<>();
		for (Step step : scenario.getSteps()) {
			names.add(step.getName());
		}
		return names;
	}

	private static <T> T single(java.util.Collection<T> items) {
		assertThat(items).hasSize(1);
		return items.iterator().next();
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

	private User assistant() {
		return getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME);
	}

	private Project createProject(String label) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(label + "-" + ts);
		cmd.setText("domain option test project");
		cmd.setOrganizationName("DomainApplyOrg-" + label + ts);
		return getCommandHandler().execute(cmd).getProject();
	}

	private void createGoal(Project project, String name, String text) throws Exception {
		EditGoalCommand cmd = getProjectCommandFactory().newEditGoalCommand();
		cmd.setEditedBy(admin);
		cmd.setGoalContainer(project);
		cmd.setName(name);
		cmd.setText(text);
		getCommandHandler().execute(cmd);
	}

	private void createActor(Project project, String name, String text) throws Exception {
		EditActorCommand cmd = getProjectCommandFactory().newEditActorCommand();
		cmd.setEditedBy(admin);
		cmd.setActorContainer(project);
		cmd.setName(name);
		cmd.setText(text);
		getCommandHandler().execute(cmd);
	}

	private void createScenario(Project project, String name, String step) throws Exception {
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
		getCommandHandler().execute(cmd);
	}

	private void createProjectUser(String username) throws Exception {
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy((com.rreganjr.requel.user.User) admin);
		cmd.setUsername(username);
		cmd.setPassword("apply-test");
		cmd.setRepassword("apply-test");
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("DomainApplyOrg");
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
}
