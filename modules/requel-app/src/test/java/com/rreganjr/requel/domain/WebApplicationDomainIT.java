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

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.domain.format.DomainCheck;
import com.rreganjr.requel.domain.format.DomainFileChecker;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.assistant.legacynlp.StepSequenceAssistant;
import com.rreganjr.requel.assistant.legacynlp.StepStructureAssistant;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.service.api.dto.AddDomainResultDto;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;
import com.rreganjr.requel.service.domain.DomainQueryService;

/**
 * #518: the bundled starter domain "Web application" (domains/web-application.xml) is valid, loads
 * at startup, gives a project its base set and nine questions, and adds exactly the entities of the
 * answers chosen, with their goal relations.
 */
public class WebApplicationDomainIT extends AbstractIntegrationTestCase {

	private static final String KEY = "web-application";
	private static final String FILE = "domains/web-application.xml";

	private static final String TEAM = "Who will build and look after the site?";
	private static final String HOSTING = "Where will the site run?";
	private static final String BUILDER_FOLLOW_ON = "Does the site need something the builder doesn't offer?";
	private static final String SERVERS_FOLLOW_ON = "Who runs the servers?";
	private static final String ACCOUNTS = "Do people sign in?";
	private static final String PAYMENTS = "Does the site take payments?";
	private static final String RECURRING = "Are there subscriptions or other recurring payments?";
	private static final String CONTENT = "Where does the site's content come from?";
	private static final String PERSONAL_DATA = "Does the site collect personal data (names, emails, addresses, analytics)?";

	private static final List<String> BASE_GOALS = List.of("Easy to run and keep current",
			"Easy to use", "Fast and reliable", "Pages load quickly", "Secure and trustworthy",
			"Served over HTTPS with a valid TLS certificate", "Visitors find what they came for",
			"Works on phones and desktops");

	@Autowired
	private CommandGateway commandGateway;

	@Autowired
	private DomainQueryService domainQueries;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private QueryGateway queryGateway;

	@Autowired
	private StepSequenceAssistant stepSequenceAssistant;

	@Autowired
	private StepStructureAssistant stepStructureAssistant;

	@Autowired
	private PlatformTransactionManager transactionManager;

	private User admin;
	private String ts;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
	}

	@Test
	void theBundledFileIsValidAndLoadedAtStartup() throws Exception {
		byte[] xml;
		try (InputStream in = new ClassPathResource(FILE).getInputStream()) {
			xml = in.readAllBytes();
		}
		DomainCheck check = DomainFileChecker.check(xml);
		assertThat(check.problems()).isEmpty();
		assertThat(check.key()).isEqualTo(KEY);
		assertThat(check.version()).isEqualTo(4);

		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			assertThat(domainQueries.listDomains()).filteredOn(d -> d.key().equals(KEY))
					.singleElement().satisfies(d -> {
						assertThat(d.name()).isEqualTo("Web Application");
						assertThat(d.version()).isEqualTo(4);
						assertThat(d.hidden()).isFalse();
					});
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	@Test
	void aProjectGetsTheBaseSetAndNineQuestions() throws Exception {
		Project project = createProject("base");

		AddDomainResultDto result = addDomain(project);

		assertThat(result.outcome()).isEqualTo("ADDED");
		assertThat(result.questionsRaised()).isEqualTo(9);
		assertThat(names(project, "goals")).containsExactlyElementsOf(BASE_GOALS);
		assertThat(names(project, "actors")).containsExactly("Site Administrator", "Visitor");
		assertThat(names(project, "terms")).containsExactly("Domain Name", "Hosting", "Visitor");
		// #609: the Site Administrator's use case is in the base set (version 3)
		assertThat(names(project, "usecases")).containsExactly("Update the site's settings and pages");
		assertThat(jdbcTemplate.queryForList("SELECT name FROM scenarios WHERE projectordomain_id = ?"
				+ " AND type <> 'com.rreganjr.requel.project.Step'", String.class, project.getId()))
				.containsExactly("Change a setting or a page");
		assertThat(constraints(project)).containsExactly("Pages load quickly",
				"Served over HTTPS with a valid TLS certificate");
		assertThat(relations(project)).containsExactly(
				"Pages load quickly Refines Fast and reliable",
				"Served over HTTPS with a valid TLS certificate Refines Secure and trustworthy",
				"Visitors find what they came for Refines Easy to use",
				"Works on phones and desktops Refines Easy to use");
		assertThat(openIssues(project)).containsExactlyInAnyOrder(
				TEAM + " HIGH", HOSTING + " HIGH", ACCOUNTS + " HIGH", PAYMENTS + " HIGH",
				"How busy will the site be? MEDIUM",
				"Where does the site's content come from? MEDIUM",
				"Does the site collect personal data (names, emails, addresses, analytics)? MEDIUM",
				"What accessibility standard must the site meet? LOW",
				"Should people find the site through search engines? LOW");
	}

	@Test
	void walkingOnePathAddsThatPathsEntitiesAndNoOthers() throws Exception {
		Project project = createProject("walk");
		addDomain(project);

		answer(project, TEAM, "No one technical");
		answer(project, HOSTING, "A site builder (Wix, GoDaddy, Squarespace)");
		answer(project, BUILDER_FOLLOW_ON, "No");
		answer(project, ACCOUNTS, "No, everything is public");
		answer(project, PAYMENTS,
				"Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)");
		answer(project, RECURRING, "No, one-off payments only");

		List<String> goals = new ArrayList<>(BASE_GOALS);
		goals.addAll(List.of("Card data never touches the site", "Runs without technical staff",
				"Stays within the site builder's features", "Take payments online"));
		goals.sort(null);
		assertThat(names(project, "goals")).containsExactlyElementsOf(goals);
		assertThat(names(project, "actors")).containsExactly("Payment Provider", "Site Administrator",
				"Visitor");
		assertThat(names(project, "usecases")).containsExactly("Check out",
				"Update the site's settings and pages");
		assertThat(jdbcTemplate.queryForList("SELECT name FROM scenarios WHERE projectordomain_id = ?"
				+ " AND type <> 'com.rreganjr.requel.project.Step'", String.class, project.getId()))
				.containsExactlyInAnyOrder("Pay for an order", "Change a setting or a page");
		// #581: the steps carry roles, and the Payment Provider takes the payment; #609 (version 3):
		// the actor and the system take turns
		assertThat(stepRoles(project, "Pay for an order")).containsExactly(
				"reviews what they chose PRIMARY_ACTOR",
				"shows the payment form SYSTEM",
				"enters their payment details in the payment form PRIMARY_ACTOR",
				"sends the order total to the payment provider SYSTEM",
				"takes the payment NAMED Payment Provider",
				"records the order and emails a confirmation SYSTEM");
		assertThat(constraints(project)).contains("Card data never touches the site",
				"Runs without technical staff", "Stays within the site builder's features");
		assertThat(relations(project)).contains(
				"Card data never touches the site Refines Secure and trustworthy",
				"Runs without technical staff Refines Easy to run and keep current");
		assertThat(openIssues(project)).hasSize(5).noneMatch(i -> i.startsWith(TEAM)
				|| i.startsWith(HOSTING) || i.startsWith(ACCOUNTS) || i.startsWith(PAYMENTS)
				|| i.startsWith(BUILDER_FOLLOW_ON) || i.startsWith(RECURRING));
	}

	@Test
	void noOneTechnicalThenSelfHostedShowsTheConflict() throws Exception {
		Project project = createProject("conflict-a");
		addDomain(project);

		answer(project, TEAM, "No one technical");
		answer(project, HOSTING, "On servers or a cloud account we run");

		assertThat(conflicts(project)).containsExactly(
				"Runs without technical staff Conflicts Someone looks after the servers");
		assertThat(openIssues(project)).anyMatch(i -> i.startsWith(SERVERS_FOLLOW_ON));
	}

	@Test
	void selfHostedThenNoOneTechnicalShowsTheConflict() throws Exception {
		Project project = createProject("conflict-b");
		addDomain(project);

		answer(project, HOSTING, "On servers or a cloud account we run");
		answer(project, TEAM, "No one technical");

		assertThat(conflicts(project)).containsExactly(
				"Runs without technical staff Conflicts Someone looks after the servers");
	}

	/** #581: Check out's sequence diagram shows the Payment Provider taking the payment. */
	@Test
	void checkOutsSequenceDiagramShowsThePaymentProvider() throws Exception {
		Project project = createProject("sequence");
		addDomain(project);
		answer(project, PAYMENTS,
				"Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)");
		String key = jdbcTemplate.queryForObject("SELECT entity_key FROM usecases WHERE"
				+ " projectordomain_id = ? AND name = 'Check out'", String.class, project.getId());

		String puml = asAdmin(() -> queryGateway.getDiagram(project.getName(), "sequence", key, null,
				null, null, null, "plantuml")).text();

		assertThat(puml).containsPattern("participant \"Payment Provider\" as N\\d+|actor \"Payment Provider\" as N\\d+")
				.containsPattern("System -> N\\d+ : sends the order total to the payment provider")
				.containsPattern("N\\d+ --> System : takes the payment")
				.contains("P -> System : reviews what they chose");
	}

	/**
	 * #580: the #383 spike's "Web Shop Spike" rebuilt (the same four answers): the lean model is
	 * under half of getProjectContent, and every entity it relates to is one it names. (The spike
	 * measured a quarter against a database carrying the old NLP parse notes, which today's
	 * assistants no longer write; a fresh project's content is its text and structure.)
	 */
	@Test
	void theLeanModelOfTheSpikeProjectIsSmallAndNamesEveryRelatedEntity() throws Exception {
		Project project = createProject("spike");
		addDomain(project);
		answer(project, TEAM, "Our own developers");
		answer(project, HOSTING, "A managed platform (Netlify, Vercel, Heroku)");
		answer(project, ACCOUNTS, "Yes, with an email and a password");
		answer(project, PAYMENTS,
				"Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)");

		com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();
		String content = json.writeValueAsString(asAdmin(
				() -> queryGateway.getProjectContent(project.getName(), null)));
		com.rreganjr.requel.service.api.dto.ProjectModelDto model = asAdmin(
				() -> queryGateway.getProjectModel(project.getName(), null));
		String lean = json.writeValueAsString(model);

		assertThat(lean.length()).as("model %d vs content %d", lean.length(), content.length())
				.isLessThan(content.length() / 2);
		assertThat(model.useCases()).extracting(u -> u.name())
				.contains("Sign in", "Reset a forgotten password", "Sign up", "Check out");

		// Every relation names an entity the read has, by key and name.
		java.util.Set<String> named = new java.util.HashSet<>();
		model.goals().forEach(g -> named.add(g.key() + " " + g.name()));
		model.actors().forEach(a -> named.add(a.key() + " " + a.name()));
		model.stories().forEach(st -> named.add(st.key() + " " + st.name()));
		model.useCases().forEach(u -> named.add(u.key() + " " + u.name()));
		model.scenarios().forEach(sc -> named.add(sc.key() + " " + sc.name()));
		model.glossary().forEach(t -> named.add(t.key() + " " + t.name()));
		java.util.List<com.rreganjr.requel.service.api.dto.ProjectModelDto.Ref> refs = new java.util.ArrayList<>();
		model.goals().forEach(g -> g.relations().forEach(r -> refs.add(
				new com.rreganjr.requel.service.api.dto.ProjectModelDto.Ref(r.key(), r.name()))));
		model.actors().forEach(a -> refs.addAll(a.goals()));
		model.useCases().forEach(u -> {
			refs.add(u.primaryActor());
			refs.add(u.primaryScenario());
			refs.addAll(u.additionalScenarios());
			refs.addAll(u.goals());
			refs.addAll(u.actors());
		});
		model.scenarios().forEach(sc -> sc.steps().forEach(step -> {
			if (step.actor() != null) {
				refs.add(step.actor());
			}
			if (step.scenario() != null) {
				refs.add(step.scenario());
			}
		}));
		assertThat(refs).isNotEmpty().allSatisfy(r -> {
			assertThat(r.name()).isNotBlank();
			assertThat(named).contains(r.key() + " " + r.name());
		});
		assertThat(lean).doesNotContain("Phrase Structure", "\"version\"", "Id\"");
	}

	/** #579: the AGENTS file for a Web Application project has every section, each on one screen. */
	@Test
	void theAgentsFileFitsOneScreenPerSection() throws Exception {
		Project project = createProject("agents");
		addDomain(project);

		String md = asAdmin(() -> queryGateway.runReport(project.getName(), "agents-md", Map.of()))
				.content();

		assertThat(md).startsWith("# AGENTS.md: " + project.getName() + "\n")
				.contains("## Purpose\n", "## Actors\n", "## Rules\n", "## Glossary\n",
						"## Citing requirements\n")
				.containsPattern("- AC-\\w+ Visitor: Someone who uses the site")
				.containsPattern("- GO-\\w+ Served over HTTPS with a valid TLS certificate");
		for (String section : md.split("\n## ")) {
			assertThat(section.lines().count()).as(section.lines().findFirst().orElse(""))
					.isLessThanOrEqualTo(40);
		}
	}

	/** #578: Check out reads as EARS in the requirements report, each criterion citing its key. */
	@Test
	void checkOutsRequirementsReadAsEars() throws Exception {
		Project project = createProject("ears");
		addDomain(project);
		answer(project, PAYMENTS,
				"Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)");

		String md = asAdmin(() -> queryGateway.runReport(project.getName(), "requirements-ears",
				Map.of())).content();

		assertThat(md).startsWith("# Requirements: " + project.getName() + "\n")
				.containsPattern("### UC-\\w+ Check out\n")
				.containsPattern("From SC-\\w+ Pay for an order:\n")
				.contains("1. WHEN Visitor reviews what they chose, THE SYSTEM SHALL show the payment"
						+ " form.\n")
				.contains("2. WHEN Visitor enters their payment details in the payment form, THE SYSTEM"
						+ " SHALL send the order total to the payment provider.\n")
				.contains("3. WHEN Payment Provider takes the payment, THE SYSTEM SHALL record the order"
						+ " and email a confirmation.\n");
	}

	/**
	 * #581: a project on version 1, updated to version 2, keeps its scenarios' steps and is asked,
	 * on each scenario whose steps changed, whether to use version 2's; Use gives it the new steps.
	 */
	@Test
	void anUpdateFromVersion1AsksAboutEachChangedScenario() throws Exception {
		Project project = createProject("update");
		addDomain(project);
		// version 1's Check out, as a project on version 1 has it
		Map<String, Object> scenario = new HashMap<>();
		scenario.put("projectName", project.getName());
		scenario.put("name", "Pay for an order");
		scenario.put("steps", List.of(
				Map.of("name", "The visitor reviews what they chose", "isScenario", false),
				Map.of("name", "The visitor pays through the payment form", "isScenario", false),
				Map.of("name", "The visitor gets a confirmation on screen and by email", "isScenario", false)));
		asAdmin(() -> commandGateway.execute(new GatewayRequest("EditScenario", scenario, "web-app-it")));
		jdbcTemplate.update("UPDATE project_domains SET domain_version = 1 WHERE project_id = ?"
				+ " AND domain_key = ?", project.getId(), KEY);

		AddDomainResultDto result = addDomain(project);

		assertThat(result.outcome()).isEqualTo("UPDATED");
		String asked = "The Web Application domain's version 4 has different steps for this scenario.";
		assertThat(openIssues(project)).contains(asked + " LOW");
		assertThat(stepRoles(project, "Pay for an order")).containsExactly(
				"The visitor reviews what they chose", "The visitor pays through the payment form",
				"The visitor gets a confirmation on screen and by email");

		answer(project, asked, "Use version 4's steps.");

		assertThat(stepRoles(project, "Pay for an order")).hasSize(6)
				.contains("takes the payment NAMED Payment Provider");
		assertThat(openIssues(project)).noneMatch(i -> i.startsWith(asked));
	}

	/**
	 * #611 (AC): the Payment Provider a new project gets is a system. A project on version 3 gains the
	 * kind on update, though the option that brought the actor isn't copied again, and keeps a kind
	 * someone chose.
	 */
	@Test
	void theProvidersAreSystemsAndAnUpdateFillsOnlyAKindNobodyChose() throws Exception {
		Project project = createProject("kinds");
		addDomain(project);
		answer(project, PAYMENTS,
				"Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)");
		assertThat(kind(project, "Payment Provider")).isEqualTo("SYSTEM");
		assertThat(kind(project, "Visitor")).isNull();

		// as version 3 left it
		jdbcTemplate.update("UPDATE actors SET kind = NULL WHERE projectordomain_id = ?", project.getId());
		onVersion3(project);
		assertThat(addDomain(project).outcome()).isEqualTo("UPDATED");
		assertThat(kind(project, "Payment Provider")).isEqualTo("SYSTEM");
		assertThat(kind(project, "Visitor")).isNull();

		Map<String, Object> person = new HashMap<>();
		person.put("projectName", project.getName());
		person.put("actorId", jdbcTemplate.queryForObject("SELECT id FROM actors WHERE projectordomain_id = ?"
				+ " AND name = 'Payment Provider'", Long.class, project.getId()));
		person.put("kind", "PERSON");
		asAdmin(() -> commandGateway.execute(new GatewayRequest("EditActor", person, "web-app-it")));
		onVersion3(project);
		assertThat(addDomain(project).outcome()).isEqualTo("UPDATED");
		assertThat(kind(project, "Payment Provider")).isEqualTo("PERSON");
	}

	private void onVersion3(Project project) {
		jdbcTemplate.update("UPDATE project_domains SET domain_version = 3 WHERE project_id = ?"
				+ " AND domain_key = ?", project.getId(), KEY);
	}

	private String kind(Project project, String actor) {
		return jdbcTemplate.queryForObject("SELECT kind FROM actors WHERE projectordomain_id = ?"
				+ " AND name = ?", String.class, project.getId(), actor);
	}

	/** #577: the goal graph puts each quality goal above the goals that refine it. */
	@Test
	void theGoalGraphShowsRefiningGoalsBeneathTheQualityGoals() throws Exception {
		Project project = createProject("graph");
		addDomain(project);
		answer(project, TEAM, "No one technical");
		answer(project, HOSTING, "On servers or a cloud account we run");

		String puml = asAdmin(() -> queryGateway.getDiagram(project.getName(), "goals", null, null,
				null, null, null, "plantuml")).text();

		List<String> refines = relations(project).stream().filter(r -> r.contains(" Refines ")).toList();
		assertThat(refines).hasSizeGreaterThanOrEqualTo(3);
		for (String relation : refines) {
			String[] goals = relation.split(" Refines ");
			assertThat(puml).as(relation).contains(goalId(project, goals[0]) + " -up-> "
					+ goalId(project, goals[1]) + " : refines");
		}
		String noTech = goalId(project, "Runs without technical staff");
		String servers = goalId(project, "Someone looks after the servers");
		assertThat(puml).containsAnyOf(noTech + " -[#D32F2F,dashed]- " + servers + " : conflicts",
				servers + " -[#D32F2F,dashed]- " + noTech + " : conflicts");
		for (String constraint : constraints(project)) {
			assertThat(puml).contains(" as " + goalId(project, constraint) + " <<constraint>>");
		}

		// Around one quality goal: it and the goals that refine it, nothing two relations away.
		String secure = goalId(project, "Secure and trustworthy");
		String https = goalId(project, "Served over HTTPS with a valid TLS certificate");
		String around = asAdmin(() -> queryGateway.getDiagram(project.getName(), "goals", null, null,
				secure.substring(1), 1, null, "mermaid")).text();
		assertThat(around).contains(https + " -->|refines| " + secure)
				.contains("class " + secure + " focus").doesNotContainPattern("\\b" + noTech + "\\b");
	}

	/**
	 * #609: the domain's own content passes Requel's own checks. Two projects between them answer
	 * every option that adds a use case (and the questions it raises). On each, the step-sequence
	 * and step-structure assistants find nothing in the domain's scenarios and steps, and
	 * Traceability has no use case without a goal and no actor nothing uses.
	 */
	@Test
	void everyPathPassesRequelsOwnChecks() throws Exception {
		ensureDictionaryLoaded();
		Project first = createProject("checks-a");
		addDomain(first);
		answer(first, ACCOUNTS, "Yes, with an email and a password");
		answer(first, "Is a second sign-in step (two-factor) required?", "Yes");
		answer(first, PAYMENTS,
				"Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)");
		answer(first, RECURRING, "Yes, subscriptions or recurring payments");
		answer(first, CONTENT, "A content management system");
		answer(first, PERSONAL_DATA, "Yes");
		answer(first, "Will people in the EU or the UK use it?", "Yes");

		Project second = createProject("checks-b");
		addDomain(second);
		answer(second, ACCOUNTS,
				"Yes, with single sign-on (Google, Microsoft, a company's identity provider)");
		answer(second, PAYMENTS, "Yes, the site takes card details itself");
		answer(second, RECURRING, "Yes, subscriptions or recurring payments");
		answer(second, CONTENT, "Posts from the people who use the site");
		answer(second, PERSONAL_DATA, "Yes");
		answer(second, "Will people in US states with privacy laws, such as California, use it?", "Yes");

		java.util.Set<String> useCases = new java.util.TreeSet<>();
		for (Project project : List.of(first, second)) {
			useCases.addAll(names(project, "usecases"));
			assertThat(assistantFindings(project)).as(project.getName()).isEmpty();
			com.rreganjr.requel.service.api.dto.TraceabilityDto trace = asAdmin(
					() -> queryGateway.getTraceability(project.getName()));
			assertThat(trace.gaps()).as(project.getName())
					.filteredOn(g -> g.kind().equals("USE_CASE_WITHOUT_GOAL") || g.kind().equals("ACTOR_NOT_USED"))
					.extracting(g -> g.kind() + " " + g.entity().name()).isEmpty();
		}
		assertThat(useCases).containsExactly("Ask for my personal data or its deletion", "Cancel a subscription",
				"Check out", "Publish a page", "Report a post", "Reset a forgotten password", "Sign in",
				"Sign in with single sign-on", "Sign up", "Update the site's settings and pages");
	}

	/** #609: what the step-sequence and step-structure assistants raise on the project's scenarios and steps. */
	private List<String> assistantFindings(Project project) {
		AssistantContext context = new AssistantContext(java.util.UUID.randomUUID(), new UserRef(3L, "project"),
				new UserRef(11L, "assistant"), EntityRef.of("Project", project.getId()), java.util.Locale.US,
				java.time.Clock.systemUTC(), Map.of());
		return new TransactionTemplate(transactionManager).execute(status -> {
			List<String> findings = new ArrayList<>();
			Project loaded = getProjectRepository().findById(Project.class, project.getId());
			for (Scenario scenario : loaded.getScenarios()) {
				if (scenario.getSteps().isEmpty()) {
					continue;
				}
				for (AnnotationAction action : stepSequenceAssistant.analyze(context, scenario).annotationActions()) {
					if (action.actionType() == AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE) {
						findings.add(scenario.getName() + ": " + action.text());
					}
				}
				for (Step step : scenario.getSteps()) {
					for (AnnotationAction action : stepStructureAssistant.analyze(context, step).annotationActions()) {
						if (action.actionType() == AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE) {
							findings.add(step.getName() + ": " + action.text());
						}
					}
				}
			}
			return findings;
		});
	}

	/** The goal graph's id for the project's goal with this name. */
	private String goalId(Project project, String name) {
		return "G" + jdbcTemplate.queryForObject("SELECT id FROM goals WHERE projectordomain_id = ?"
				+ " AND name = ?", Long.class, project.getId(), name);
	}

	private Project createProject(String label) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName("web-app-" + label + "-" + ts);
		cmd.setText("web application domain test project");
		cmd.setOrganizationName("WebAppDomainOrg-" + label + ts);
		return getCommandHandler().execute(cmd).getProject();
	}

	private AddDomainResultDto addDomain(Project project) throws GatewayException {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("domainKey", KEY);
		return asAdmin(() -> (AddDomainResultDto) commandGateway
				.execute(new GatewayRequest("AddDomain", input, "web-app-it")).result());
	}

	/** Resolves the open question with this text by choosing the answer with this text. */
	private void answer(Project project, String question, String option) throws GatewayException {
		Long issueId = jdbcTemplate.queryForObject("SELECT a.id FROM annotations a"
				+ " WHERE a.grouping_object_id = ? AND a.text = ? AND a.resolved_by_position_id IS NULL",
				Long.class, project.getId(), question);
		Long positionId = jdbcTemplate.queryForObject("SELECT p.id FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id WHERE pi.issue_id = ? AND p.text = ?",
				Long.class, issueId, option);
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", project.getName());
		input.put("issueId", issueId);
		input.put("positionId", positionId);
		asAdmin(() -> commandGateway.execute(new GatewayRequest("ResolveIssue", input, "web-app-it")));
	}

	private List<String> names(Project project, String table) {
		return jdbcTemplate.queryForList("SELECT name FROM " + table
				+ " WHERE projectordomain_id = ? ORDER BY name", String.class, project.getId());
	}

	/** #581: each step of the scenario as "name role named-actor", in order. */
	private List<String> stepRoles(Project project, String scenario) {
		return jdbcTemplate.query("SELECT st.name, st.actor_role, a.name FROM scenarios sc"
				+ " JOIN scenario_steps ss ON ss.scenario_id = sc.id JOIN scenarios st ON st.id = ss.step_id"
				+ " LEFT JOIN actors a ON a.id = st.actor_id"
				+ " WHERE sc.projectordomain_id = ? AND sc.name = ? ORDER BY ss.step_index",
				(rs, row) -> String.join(" ", java.util.stream.Stream.of(rs.getString(1), rs.getString(2),
						rs.getString(3)).filter(v -> v != null && !v.isEmpty()).toList()),
				project.getId(), scenario);
	}

	private List<String> constraints(Project project) {
		return jdbcTemplate.queryForList("SELECT g.name FROM goals g JOIN tag_taggable tt"
				+ " ON tt.taggable_type = 'Goal' AND tt.taggable_id = g.id JOIN tag t ON t.id = tt.tag_id"
				+ " WHERE g.projectordomain_id = ? AND t.`value` = 'constraint' ORDER BY g.name", String.class,
				project.getId());
	}

	private List<String> relations(Project project) {
		return jdbcTemplate.queryForList("SELECT CONCAT(f.name, ' ', r.relation_type, ' ', t.name)"
				+ " FROM goal_relations r JOIN goals f ON f.id = r.from_goal_internal_id"
				+ " JOIN goals t ON t.id = r.to_goal_internal_id WHERE f.projectordomain_id = ?"
				+ " ORDER BY 1", String.class, project.getId());
	}

	private List<String> conflicts(Project project) {
		return relations(project).stream().filter(r -> r.contains(" Conflicts ")).toList();
	}

	private List<String> openIssues(Project project) {
		return jdbcTemplate.queryForList("SELECT CONCAT(a.text, ' ', a.severity) FROM annotations a"
				+ " WHERE a.grouping_object_id = ? AND a.annotation_type LIKE '%Issue%'"
				+ " AND a.resolved_by_position_id IS NULL", String.class, project.getId());
	}

	private interface GatewayCall<T> {
		T call() throws GatewayException;
	}

	private static <T> T asAdmin(GatewayCall<T> call) throws GatewayException {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			return call.call();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}
}
