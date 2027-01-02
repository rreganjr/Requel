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

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.assistant.legacynlp.StepSequenceAssistant;
import com.rreganjr.requel.assistant.legacynlp.StepStructureAssistant;
import com.rreganjr.requel.domain.format.DomainCheck;
import com.rreganjr.requel.domain.format.DomainContent;
import com.rreganjr.requel.domain.format.DomainDocument;
import com.rreganjr.requel.domain.format.DomainFileChecker;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.service.api.dto.AddDomainResultDto;
import com.rreganjr.requel.service.api.dto.TraceGapDto;
import com.rreganjr.requel.service.domain.DomainQueryService;

/**
 * #724: the bundled starter domain "Gated Content Site" (domains/gated-content-site.xml) is valid and
 * loads at startup. Whatever a project answers, the step checks find nothing, each goal has an owner
 * and nothing is left unused. Beside Web Application it gives one of each item that both name.
 */
public class GatedContentSiteDomainIT extends AbstractIntegrationTestCase {

	private static final String GATED = "gated-content-site";
	private static final String WEB = "web-application";

	private static final String HOW_MUCH = "How much can a visitor see without signing in?";
	private static final String RESTRICTED = "Is any content only for people who qualify, such as members, students or staff?";
	private static final String QUALIFY = "How does the site know that a user qualifies?";
	private static final String SOLD = "Is any gated content sold?";
	private static final String SEARCH = "What does the site let a search engine read?";
	private static final String SHARED_LINK = "What does a shared link to a gated item open?";
	/** In the order of the file. The third is asked once the second has the answer Yes. */
	private static final List<String> QUESTIONS = List.of(HOW_MUCH, RESTRICTED, QUALIFY, SOLD, SEARCH, SHARED_LINK);

	private static final String TEASERS = "A teaser of every item, and nothing in full";
	private static final String SOME_IN_FULL = "Some items in full; the rest are gated";
	private static final String REVIEWED = "A person reviews each request";
	private static final String SAME_AS_VISITOR = "What an anonymous visitor sees, and no more";
	private static final String SEARCH_GATED_TOO = "Gated content too, so that it can be found";
	private static final String NO_SEARCH = "Nothing; the site is not meant to be found through search";
	private static final String LINK_SAME = "Only what any other visitor sees";
	private static final String LINK_GIFT = "The whole item, as a gift from the user who shares it";

	private static final String FOUND = "Found through search engines";
	private static final String KEPT_OUT = "Kept out of search engines";
	private static final String STAYS_GATED = "Gated content stays gated";
	private static final String ALL_GATED = "No item opens in full without an account";
	private static final String QUALIFIED_ONLY = "Restricted content reaches only people who qualify";
	private static final String PAID_ONLY = "Paid content is for paying users";
	private static final String GIFT = "A registered user can give an item away";
	private static final String SEARCH_IN_FULL = "Gated content can be found through search";

	/** The goals that can't both be met as they read. A project that has both shows that they conflict. */
	private static final List<String> CONTRADICTIONS = List.of(
			STAYS_GATED + " Conflicts Visitors can judge the content before signing up",
			GIFT + " Conflicts " + STAYS_GATED, GIFT + " Conflicts " + ALL_GATED,
			GIFT + " Conflicts " + QUALIFIED_ONLY, GIFT + " Conflicts " + PAID_ONLY,
			SEARCH_IN_FULL + " Conflicts " + STAYS_GATED, SEARCH_IN_FULL + " Conflicts " + ALL_GATED,
			SEARCH_IN_FULL + " Conflicts " + QUALIFIED_ONLY, SEARCH_IN_FULL + " Conflicts " + PAID_ONLY);

	/** Ways through the questions that choose every answer between them, and what each way gives. */
	enum Path {
		TEASERS_ONLY(answers(TEASERS, "Yes", "The user says so", "Yes", SAME_AS_VISITOR, LINK_SAME),
				List.of("A shared link gives no special access", STAYS_GATED, ALL_GATED, PAID_ONLY, QUALIFIED_ONLY,
						"Search engines see what an anonymous visitor sees"),
				List.of("Ask for access to restricted content", "Buy a gated item", "Look at what the site offers",
						"Open a gated item", "Read the site's pages for a search index"),
				List.of()),
		SOME_OPEN(answers(SOME_IN_FULL, "Yes", "The site checks proof, such as a membership number", "No",
				SEARCH_GATED_TOO, LINK_GIFT),
				List.of("A visitor from a search engine gets no special access", STAYS_GATED, QUALIFIED_ONLY),
				List.of("Ask for access to restricted content", "Give a gated item away", "Look at what the site offers",
						"Open a gated item", "Read gated items for a search index", "Set which content is open"),
				List.of()),
		METERED(answers("A set number of gated items in full, then the gate", "Yes", REVIEWED, "Yes", NO_SEARCH,
				LINK_SAME),
				List.of("A shared link gives no special access", STAYS_GATED, PAID_ONLY, QUALIFIED_ONLY),
				List.of("Ask for access to restricted content", "Buy a gated item", "Look at what the site offers",
						"Open a free gated item", "Open a gated item", "Review a request for access"),
				List.of("GOAL_NOT_REALIZED " + KEPT_OUT)),
		NOTHING_SPECIAL(answers(SOME_IN_FULL, "No", null, "No", NO_SEARCH, LINK_GIFT),
				List.of(STAYS_GATED),
				List.of("Give a gated item away", "Look at what the site offers", "Open a gated item",
						"Set which content is open"),
				List.of("GOAL_NOT_REALIZED " + KEPT_OUT)),
		/** Every goal that another one contradicts. */
		AT_ODDS(answers(TEASERS, "Yes", REVIEWED, "Yes", SEARCH_GATED_TOO, LINK_GIFT),
				List.of("A visitor from a search engine gets no special access", STAYS_GATED, ALL_GATED, PAID_ONLY,
						QUALIFIED_ONLY),
				List.of("Ask for access to restricted content", "Buy a gated item", "Give a gated item away",
						"Look at what the site offers", "Open a gated item", "Read gated items for a search index",
						"Review a request for access"),
				List.of());

		final Map<String, String> answers;
		final List<String> constraints;
		final List<String> useCases;
		/** A rule that no one acts on, as in Web Application. */
		final List<String> gaps;

		Path(Map<String, String> answers, List<String> constraints, List<String> useCases, List<String> gaps) {
			this.answers = answers;
			this.constraints = constraints;
			this.useCases = useCases;
			this.gaps = gaps;
		}

		private static Map<String, String> answers(String howMuch, String restricted, String qualify, String sold,
				String search, String sharedLink) {
			Map<String, String> answers = new TreeMap<>(Map.of(HOW_MUCH, howMuch, RESTRICTED, restricted, SOLD, sold,
					SEARCH, search, SHARED_LINK, sharedLink));
			if (qualify != null) {
				answers.put(QUALIFY, qualify);
			}
			return answers;
		}
	}

	@Autowired
	private CommandGateway commandGateway;

	@Autowired
	private QueryGateway queryGateway;

	@Autowired
	private DomainQueryService domainQueries;

	@Autowired
	private JdbcTemplate jdbcTemplate;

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
		// without it the step checks skip every scenario's name and find nothing
		ensureDictionaryLoaded();
		admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
	}

	/** Version 2, so a server that has the draft (version 1) takes it. */
	@Test
	void theBundledFileIsValidAndLoadedAtStartup() throws Exception {
		DomainCheck check = DomainFileChecker.check(read(GATED));
		assertThat(check.problems()).isEmpty();
		assertThat(check.key()).isEqualTo(GATED);
		assertThat(check.version()).isEqualTo(2);

		assertThat(asAdmin(() -> domainQueries.listDomains())).filteredOn(d -> d.key().equals(GATED))
				.singleElement().satisfies(d -> {
					assertThat(d.name()).isEqualTo("Gated Content Site");
					assertThat(d.version()).isEqualTo(2);
					assertThat(d.hidden()).isFalse();
				});
	}

	@Test
	void aProjectGetsTheBaseSetAndFiveQuestions() throws Exception {
		Project project = createProject("base");

		AddDomainResultDto result = addDomain(project, GATED);

		assertThat(result.outcome()).isEqualTo("ADDED");
		assertThat(result.questionsRaised()).isEqualTo(5);
		assertThat(names(project, "goals")).containsExactly("A gated page is never a dead end",
				"Every gated item has a teaser", STAYS_GATED, "New visitors land on content they can see",
				"Signing in leads to what was asked for", "The gate says what signing up gives",
				"Visitors become registered users", "Visitors can judge the content before signing up");
		assertThat(names(project, "actors")).containsExactly("Anonymous Visitor", "Registered User");
		assertThat(names(project, "stories")).containsExactly("A visitor signs up after seeing enough",
				"Gated content gets out by a side door", "The first click hits a wall");
		assertThat(names(project, "usecases")).containsExactly("Look at what the site offers", "Open a gated item");
		assertThat(names(project, "terms")).containsExactly("Gate", "Gated Content", "Gated Item", "Teaser");
		assertThat(owners(project, STAYS_GATED)).containsExactly("Content Owner", "Product Owner");
		assertThat(openIssues(project)).containsExactly(HOW_MUCH + " HIGH", RESTRICTED + " HIGH", SOLD + " MEDIUM",
				SHARED_LINK + " LOW", SEARCH + " MEDIUM");
	}

	/** The anonymous visitor signs up, signs in or turns away at the gate. A signed-in user never meets it. */
	@Test
	void openAGatedItemHasItsScenarios() throws Exception {
		Project project = createProject("scenarios");
		addDomain(project, GATED);

		Map<String, List<String>> scenarios = new TransactionTemplate(transactionManager).execute(status -> {
			UseCase useCase = named(load(project).getUseCases(), "Open a gated item");
			assertThat(useCase.getPrimaryActor().getName()).isEqualTo("Anonymous Visitor");
			assertThat(useCase.getScenario().getName()).isEqualTo("Sign up at the gate and go on to the item");
			Map<String, List<String>> steps = new TreeMap<>();
			Stream.concat(Stream.of(useCase.getScenario()), useCase.getAdditionalScenarios().stream())
					.forEach(scenario -> steps.put(scenario.getName(), scenario.getSteps().stream()
							.map(step -> step.getActorRole() + " " + (step.getActor() == null ? "" : step.getActor().getName()
									+ " ") + step.getName()).toList()));
			return steps;
		});

		String asks = "PRIMARY_ACTOR asks to open a gated item";
		String gate = "SYSTEM shows the gate: the teaser, any price, what an account gives, and the choice to sign up or sign in";
		assertThat(scenarios).containsExactly(
				Map.entry("Open a gated item while signed in", List.of(
						"NAMED Registered User asks to open a gated item while signed in",
						"SYSTEM opens the item, or says what the user still needs")),
				Map.entry("Sign in at the gate and go on to the item", List.of(asks, gate,
						"PRIMARY_ACTOR signs in at the gate", "SYSTEM goes on to the item the user asked for")),
				Map.entry("Sign up at the gate and go on to the item", List.of(asks, gate,
						"PRIMARY_ACTOR signs up at the gate",
						"SYSTEM signs the new user in and goes on to the item they asked for")),
				Map.entry("Turn away at the gate", List.of(asks, gate, "PRIMARY_ACTOR chooses not to sign up",
						"SYSTEM keeps the item gated and leads on to other content")));
	}

	@ParameterizedTest
	@EnumSource(Path.class)
	void aProjectThatAnswersEveryQuestionHasNothingLeftToFix(Path path) throws Exception {
		Project project = createProject("path-" + path.ordinal());
		addDomain(project, GATED);

		answerAll(project, path, QUESTIONS);

		assertThat(openIssues(project)).isEmpty();
		assertThat(stepFindings(project)).isEmpty();
		assertThat(constraints(project)).containsExactlyElementsOf(path.constraints);
		assertThat(names(project, "goals")).allSatisfy(goal -> assertThat(owners(project, goal)).as(goal).isNotEmpty());
		assertThat(names(project, "usecases")).containsExactlyElementsOf(path.useCases);
		assertThat(gaps(project)).containsExactlyElementsOf(path.gaps);
		assertThat(conflicts(project)).containsExactlyInAnyOrderElementsOf(contradictionsIn(project));
	}

	/** Whichever is answered first: the last question, which adds the gift, or the first. */
	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void goalsThatContradictEachOtherConflict(boolean lastQuestionFirst) throws Exception {
		Project project = createProject("at-odds-" + lastQuestionFirst);
		addDomain(project, GATED);

		answerAll(project, Path.AT_ODDS, lastQuestionFirst
				? List.of(SHARED_LINK, SEARCH, SOLD, RESTRICTED, QUALIFY, HOW_MUCH) : QUESTIONS);

		assertThat(conflicts(project)).containsExactlyInAnyOrderElementsOf(CONTRADICTIONS);
	}

	/** A subject that is no actor is found, so "no findings" above means that the check ran. */
	@Test
	void theStepChecksFindAScenarioTheyShould() throws Exception {
		Project project = createProject("control");
		addDomain(project, GATED);
		send("EditScenario", Map.of("projectName", project.getName(), "name", "The courier opens the item",
				"steps", List.of(Map.of("name", "The system shows the item", "isScenario", false))));

		assertThat(stepFindings(project)).anySatisfy(finding -> assertThat(finding)
				.startsWith("The courier opens the item: ").contains("does not match a known actor"));
	}

	/** So the test above leaves none out. */
	@Test
	void thePathsChooseEveryAnswer() throws Exception {
		Set<String> chosen = new HashSet<>();
		for (Path path : Path.values()) {
			path.answers.forEach((question, answer) -> chosen.add(question + " " + answer));
		}
		Set<String> offered = new HashSet<>();
		for (DomainContent.Question question : content(GATED).allQuestions()) {
			question.options().forEach(option -> offered.add(question.text() + " " + option.text()));
		}
		assertThat(chosen).isEqualTo(offered);
	}

	// ---- beside Web Application ----

	/** A name that both files have, even in other capitals, is one on purpose, and is the same item. */
	@Test
	void whatBothDomainsNameIsTheSameInBoth() throws Exception {
		Map<String, DomainContent.Item> web = new HashMap<>();
		content(WEB).items().forEach(item -> web.put(item.type() + " " + lower(item.name()), item));
		List<String> both = new ArrayList<>();
		for (DomainContent.Item item : content(GATED).items()) {
			DomainContent.Item other = web.get(item.type() + " " + lower(item.name()));
			if (other != null) {
				both.add(item.type() + " " + item.name());
				assertThat(List.of(item.name(), item.text(), String.valueOf(item.kind()), item.tags())).as(item.name())
						.isEqualTo(List.of(other.name(), other.text(), String.valueOf(other.kind()), other.tags()));
			}
		}
		assertThat(both).containsExactlyInAnyOrder("ACTOR Registered User", "ACTOR Content Editor",
				"ACTOR Site Administrator", "GOAL " + FOUND, "GOAL " + KEPT_OUT);
	}

	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void aProjectWithBothDomainsHasOneOfEach(boolean webFirst) throws Exception {
		Project project = createProject("both-" + webFirst);
		for (String key : webFirst ? List.of(WEB, GATED) : List.of(GATED, WEB)) {
			addDomain(project, key);
			if (key.equals(WEB)) {
				answer(project, "Do people sign in?", "Yes, with an email and a password");
				answer(project, "Where does the site's content come from?", "A content management system");
				answer(project, "Should people find the site through search engines?", "Yes");
			} else {
				answer(project, HOW_MUCH, SOME_IN_FULL);
				answer(project, RESTRICTED, "Yes");
				answer(project, QUALIFY, REVIEWED);
				answer(project, SEARCH, SAME_AS_VISITOR);
			}
		}

		assertThat(names(project, "actors")).containsExactly("Anonymous Visitor", "Content Editor", "Registered User",
				"Search Engine", "Site Administrator", "Visitor");
		assertThat(names(project, "goals")).filteredOn(name -> name.toLowerCase(Locale.ROOT).contains("search engines"))
				.containsExactly(FOUND, "Search engines see what an anonymous visitor sees");
		for (String table : List.of("goals", "stories", "usecases", "terms", "stakeholders", "scenarios")) {
			assertThat(names(project, table).stream().map(GatedContentSiteDomainIT::lower)).as(table)
					.doesNotHaveDuplicates();
		}
		assertThat(owners(project, FOUND)).containsExactly("Marketing");
		assertThat(names(project, "usecases")).contains("Sign up", "Open a gated item");
		assertThat(stepFindings(project)).isEmpty();
	}

	// ---- helpers ----

	private static byte[] read(String key) throws IOException {
		try (InputStream in = new ClassPathResource("domains/" + key + ".xml").getInputStream()) {
			return in.readAllBytes();
		}
	}

	private static DomainContent content(String key) throws IOException {
		return DomainDocument.parse(read(key)).content();
	}

	private static String lower(String name) {
		return name == null ? "" : name.toLowerCase(Locale.ROOT);
	}

	private Project createProject(String label) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName("gated-" + label + "-" + ts);
		cmd.setText("gated content site domain test project");
		cmd.setOrganizationName("GatedDomainOrg-" + label + ts);
		return getCommandHandler().execute(cmd).getProject();
	}

	private AddDomainResultDto addDomain(Project project, String key) throws GatewayException {
		return (AddDomainResultDto) send("AddDomain", Map.of("projectName", project.getName(), "domainKey", key));
	}

	/** Answers each of the questions that the path has an answer to. */
	private void answerAll(Project project, Path path, List<String> questions) throws GatewayException {
		for (String question : questions) {
			if (path.answers.containsKey(question)) {
				answer(project, question, path.answers.get(question));
			}
		}
	}

	/** Resolves the open question with this text by choosing the answer with this text. */
	private void answer(Project project, String question, String option) throws GatewayException {
		Long issueId = jdbcTemplate.queryForObject("SELECT a.id FROM annotations a"
				+ " WHERE a.grouping_object_id = ? AND a.text = ? AND a.resolved_by_position_id IS NULL",
				Long.class, project.getId(), question);
		Long positionId = jdbcTemplate.queryForObject("SELECT p.id FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id WHERE pi.issue_id = ? AND p.text = ?",
				Long.class, issueId, option);
		send("ResolveIssue", Map.of("projectName", project.getName(), "issueId", issueId, "positionId", positionId));
	}

	private Object send(String command, Map<String, Object> input) throws GatewayException {
		return asAdmin(() -> commandGateway.execute(new GatewayRequest(command, input, "gated-it")).result());
	}

	private Project load(Project project) {
		return getProjectRepository().findById(Project.class, project.getId());
	}

	private static <T extends ProjectOrDomainEntity> T named(Collection<T> items, String name) {
		return items.stream().filter(item -> item.getName().equals(name)).findFirst().orElseThrow();
	}

	private List<String> names(Project project, String table) {
		return jdbcTemplate.queryForList("SELECT name FROM " + table + " WHERE projectordomain_id = ?"
				+ (table.equals("stakeholders") ? " AND name IS NOT NULL" : "") + " ORDER BY name", String.class,
				project.getId());
	}

	/** The open issues, each as "text severity", by text. */
	private List<String> openIssues(Project project) {
		return jdbcTemplate.queryForList("SELECT CONCAT(a.text, ' ', a.severity) FROM annotations a"
				+ " WHERE a.grouping_object_id = ? AND a.annotation_type LIKE '%Issue%'"
				+ " AND a.resolved_by_position_id IS NULL ORDER BY a.text", String.class, project.getId());
	}

	private List<String> constraints(Project project) {
		return jdbcTemplate.queryForList("SELECT g.name FROM goals g JOIN tag_taggable tt"
				+ " ON tt.taggable_type = 'Goal' AND tt.taggable_id = g.id JOIN tag t ON t.id = tt.tag_id"
				+ " WHERE g.projectordomain_id = ? AND t.`value` = 'constraint' ORDER BY g.name", String.class,
				project.getId());
	}

	/** The stakeholders who own the goal, by name. An actor that has it is no owner. */
	private List<String> owners(Project project, String goal) {
		return new TransactionTemplate(transactionManager).execute(status -> {
			Goal owned = named(load(project).getGoals(), goal);
			return load(project).getStakeholders().stream().filter(stakeholder -> stakeholder.getGoals().contains(owned))
					.map(Stakeholder::getDisplayName).sorted().toList();
		});
	}

	private List<String> conflicts(Project project) {
		return jdbcTemplate.queryForList("SELECT CONCAT(f.name, ' ', r.relation_type, ' ', t.name)"
				+ " FROM goal_relations r JOIN goals f ON f.id = r.from_goal_internal_id"
				+ " JOIN goals t ON t.id = r.to_goal_internal_id WHERE f.projectordomain_id = ?"
				+ " AND r.relation_type = 'Conflicts'", String.class, project.getId());
	}

	/** The contradictions between two goals that the project has. */
	private List<String> contradictionsIn(Project project) {
		List<String> goals = names(project, "goals");
		return CONTRADICTIONS.stream().filter(pair -> goals.containsAll(List.of(pair.split(" Conflicts ")))).toList();
	}

	/** What the traceability page lists, without the admin who made the project and has no goals. */
	private List<String> gaps(Project project) throws GatewayException {
		return asAdmin(() -> queryGateway.getTraceability(project.getName())).gaps().stream()
				.filter(gap -> !(gap.kind().equals(TraceGapDto.STAKEHOLDER_WITHOUT_GOAL)
						&& gap.entity().name().contains("admin")))
				.map(gap -> gap.kind() + " " + gap.entity().name()).sorted().toList();
	}

	/**
	 * What the two step checks raise on the scenarios and their steps, and what they log when they skip
	 * one: a skipped check returns no finding, as a clean one does.
	 */
	private List<String> stepFindings(Project project) {
		AssistantContext context = new AssistantContext(UUID.randomUUID(), new UserRef(3L, "project"),
				new UserRef(11L, "assistant"), EntityRef.of("Project", project.getId()), Locale.US, Clock.systemUTC(),
				Map.of());
		List<Logger> loggers = Stream.of(StepSequenceAssistant.class, StepStructureAssistant.class)
				.map(check -> (Logger) LoggerFactory.getLogger(check)).toList();
		ListAppender<ILoggingEvent> log = new ListAppender<>();
		log.start();
		loggers.forEach(logger -> logger.addAppender(log));
		try {
			List<String> findings = new TransactionTemplate(transactionManager).execute(status -> {
				List<String> found = new ArrayList<>();
				for (Scenario scenario : load(project).getScenarios()) {
					found.addAll(issues(scenario, stepSequenceAssistant.analyze(context, scenario)));
					found.addAll(issues(scenario, stepStructureAssistant.analyze(context, scenario)));
					for (Step step : scenario.getSteps()) {
						found.addAll(issues(step, stepStructureAssistant.analyze(context, step)));
					}
				}
				return found;
			});
			log.list.stream().filter(event -> event.getLevel().isGreaterOrEqual(Level.WARN))
					.forEach(event -> findings.add("check skipped: " + event.getFormattedMessage()));
			return findings;
		} finally {
			loggers.forEach(logger -> logger.detachAppender(log));
		}
	}

	private static List<String> issues(Step step, AssistantResult result) {
		return result.annotationActions().stream()
				.filter(action -> action.actionType() == AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE)
				.map(action -> step.getName() + ": " + action.text()).toList();
	}

	private interface Call<T> {
		T call() throws GatewayException;
	}

	private static <T> T asAdmin(Call<T> call) throws GatewayException {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			return call.call();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}
}
