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
package com.rreganjr.requel.service.query.diagram;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.GoalRelationType;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.service.api.dto.DiagramDto;
import com.rreganjr.requel.tagging.Tag;
import com.rreganjr.requel.tagging.TagRepository;

import net.sourceforge.plantuml.SourceStringReader;
import net.sourceforge.plantuml.core.DiagramDescription;

/**
 * #575: the drawing rules, the escaping, and the golden files the Angular suite parses with
 * Mermaid (requel-angular/src/app/shared/diagram-golden.spec.ts).
 * <p>
 * The fixture is a small web shop: Check out (primary actor Visitor) whose steps carry roles and
 * call the Payment Provider; Sign up (Visitor) whose steps have no roles; Cancel a subscription
 * (Registered User), whose second scenario is used to draw one that isn't primary.
 * <p>
 * #577 adds goals: Secure and trustworthy, refined by two constraints; Fast pages, measured by a
 * constraint and in conflict with Rich media (stored both ways); Easy to update, supported by Use
 * a site builder, which depends on Builder hosting; and a goal with an awkward name that
 * duplicates Fast pages.
 * <p>
 * To refresh the golden files after a deliberate change, run with
 * {@code -Ddiagrams.golden.write=true}, then check the diff.
 */
class UmlDiagramServiceTest {

	static final Path GOLDEN = Path.of("src/test/resources/diagrams");

	private final UmlDiagramService service = new UmlDiagramService();
	private long ids = 100;

	private Project project;
	private Actor visitor;
	private Actor provider;
	private Actor registered;
	private UseCase checkOut;
	private UseCase signUp;
	private UseCase cancel;
	private Scenario cancelByEmail;
	private UseCase odd;

	private Goal secure;
	private Goal https;
	private Goal hashes;
	private Goal fast;
	private Goal pageLoad;
	private Goal richMedia;
	private Goal easy;
	private Goal builder;
	private Goal hosting;
	private Goal awkward;
	private TagRepository tags;

	@BeforeEach
	void setUp() {
		visitor = actor("Visitor");
		provider = actor("Payment Provider");
		registered = actor("Registered User");
		checkOut = useCase("Check out", visitor, scenario("Pay for an order",
				step("reviews what they chose", ActorRole.PRIMARY_ACTOR, null),
				step("sends the order total to the payment provider", ActorRole.SYSTEM, null),
				step("takes the payment", ActorRole.NAMED, provider),
				step("records the order", ActorRole.SYSTEM, null),
				step("shows a confirmation and emails it", ActorRole.SYSTEM, null)));
		signUp = useCase("Sign up", visitor, scenario("Sign up with an email and a password",
				step("The visitor opens the sign-up page", null, null),
				step("The visitor enters an email and a password", null, null),
				step("The visitor confirms the email from a link sent to it", null, null)));
		cancelByEmail = scenario("Cancel by email",
				step("asks to cancel by email", ActorRole.PRIMARY_ACTOR, null),
				step("ends the subscription", ActorRole.SYSTEM, null));
		cancel = useCase("Cancel a subscription", registered, scenario("Cancel from the subscription page",
				step("opens their subscription", ActorRole.PRIMARY_ACTOR, null),
				scenario("Confirm the cancellation",
						step("confirms", ActorRole.PRIMARY_ACTOR, null)),
				step("ends the subscription", ActorRole.SYSTEM, null)));
		when(cancel.getAdditionalScenarios()).thenReturn(Set.of(cancelByEmail));
		odd = useCase("Say \"hi\"; <b>now</b>", visitor, scenario("A #1: \"quoted\"",
				step("types **bold**, a\\b and \"quotes\";\nthen // more", ActorRole.PRIMARY_ACTOR, null),
				step("answers <ok> & -- done", ActorRole.SYSTEM, null)));
		project = mock(Project.class);
		when(project.getName()).thenReturn("Web Shop");
		when(project.getUseCases()).thenReturn(new LinkedHashSet<>(List.of(signUp, checkOut, cancel)));

		secure = goal("Secure and trustworthy");
		https = goal("Serve every page over HTTPS");
		hashes = goal("Store only password hashes");
		fast = goal("Fast pages");
		pageLoad = goal("Pages load in under two seconds");
		richMedia = goal("Rich media on every page");
		easy = goal("Easy to update");
		builder = goal("Use a site builder");
		hosting = goal("Builder hosting");
		awkward = goal("Say \"hi\"; <b>#1</b> -- now");
		relate(https, GoalRelationType.Refines, secure);
		relate(hashes, GoalRelationType.Refines, secure);
		relate(pageLoad, GoalRelationType.Measures, fast);
		relate(richMedia, GoalRelationType.Conflicts, fast);
		relate(fast, GoalRelationType.Conflicts, richMedia);
		relate(builder, GoalRelationType.Supports, easy);
		relate(builder, GoalRelationType.DependsOn, hosting);
		relate(awkward, GoalRelationType.Duplicates, fast);
		when(project.getId()).thenReturn(1L);
		when(project.getGoals()).thenReturn(new LinkedHashSet<>(List.of(easy, awkward, fast, hashes,
				richMedia, builder, secure, pageLoad, hosting, https)));
		tags = mock(TagRepository.class);
		Tag constraint = mock(Tag.class);
		when(constraint.getId()).thenReturn(900L);
		when(tags.findTag(1L, null, "constraint")).thenReturn(constraint);
		List<Long> constraintIds = List.of(https.getId(), hashes.getId(), pageLoad.getId());
		when(tags.findTaggedIds(900L, "Goal")).thenReturn(constraintIds);
		service.setTagRepository(tags);
	}

	// ── golden files: the text, PlantUML's parser, and (in the Angular suite) Mermaid's ───────

	@ParameterizedTest
	@ValueSource(strings = { "mermaid", "plantuml" })
	void theGoldenFilesMatch(String format) throws IOException {
		String ext = format.equals("mermaid") ? ".mmd" : ".puml";
		golden("usecases" + ext, service.useCaseDiagram(project, format).text());
		golden("checkout-activity" + ext, service.scenarioDiagram(checkOut, null, "activity", format).text());
		golden("checkout-sequence" + ext, service.scenarioDiagram(checkOut, null, "sequence", format).text());
		golden("signup-activity" + ext, service.scenarioDiagram(signUp, null, "activity", format).text());
		golden("signup-sequence" + ext, service.scenarioDiagram(signUp, null, "sequence", format).text());
		golden("cancel-sequence" + ext, service.scenarioDiagram(cancel, null, "sequence", format).text());
		golden("escaped-sequence" + ext, service.scenarioDiagram(odd, null, "sequence", format).text());
		golden("escaped-activity" + ext, service.scenarioDiagram(odd, null, "activity", format).text());
		golden("goals" + ext, service.goalGraph(project, null, null, format).text());
		golden("goals-around" + ext, service.goalGraph(project, builder, 1, format).text());
	}

	@Test
	void everyPlantUmlGoldenFileParses() throws IOException {
		try (var files = Files.list(GOLDEN)) {
			List<Path> pumls = files.filter(p -> p.toString().endsWith(".puml")).sorted().toList();
			assertThat(pumls).hasSizeGreaterThanOrEqualTo(6);
			for (Path puml : pumls) {
				assertPlantUmlParses(Files.readString(puml));
			}
		}
	}

	// ── the drawing rules ────────────────────────────────────────────────────────────────────

	@Test
	void stepsWithRolesGiveRepliesAndCallsToNamedActors() {
		String text = service.scenarioDiagram(checkOut, null, "sequence", "plantuml").text();

		assertThat(text).contains("P -> System : reviews what they chose")
				.contains("System -> N" + provider.getId() + " : sends the order total")
				.contains("N" + provider.getId() + " --> System : takes the payment")
				.contains("System -> System : records the order")
				.contains("System --> P : shows a confirmation and emails it")
				.contains("actor \"Payment Provider\" as N" + provider.getId());
	}

	@Test
	void stepsWithoutRolesGiveActorToSystemArrowsOnly() {
		String text = service.scenarioDiagram(signUp, null, "sequence", "mermaid").text();

		assertThat(text.lines().filter(l -> l.contains("->>") || l.contains("-->>")))
				.hasSize(3).allMatch(l -> l.startsWith("  P->>System: "));
	}

	@Test
	void theActivityHasLanesOnlyWhenStepsHaveRoles() {
		String roles = service.scenarioDiagram(checkOut, null, "activity", "plantuml").text();
		String none = service.scenarioDiagram(signUp, null, "activity", "plantuml").text();

		assertThat(roles).contains("|Visitor|\nstart\n:reviews what they chose;")
				.contains("|Payment Provider|\n:takes the payment;");
		assertThat(none).doesNotContain("|").contains(":The visitor opens the sign-up page;");
	}

	@Test
	void theMermaidActivityReadsAsSentencesWithTheActorFirst() {
		String text = service.scenarioDiagram(checkOut, null, "activity", "mermaid").text();

		assertThat(text).contains("s1[\"Visitor reviews what they chose\"]")
				.contains("s4[\"The system records the order\"]")
				.contains("s3[\"Payment Provider takes the payment\"]");
	}

	@Test
	void theUseCaseDiagramShowsPrimaryAndSecondaryActors() {
		String text = service.useCaseDiagram(project, "plantuml").text();

		assertThat(text).contains("A" + visitor.getId() + " --> UC" + checkOut.getId())
				.contains("UC" + checkOut.getId() + " -- A" + provider.getId())
				.contains("rectangle \"Web Shop\" {");
		// one actor line each, in name order
		assertThat(text.lines().filter(l -> l.startsWith("actor ")).toList()).containsExactly(
				"actor \"Payment Provider\" as A" + provider.getId(),
				"actor \"Registered User\" as A" + registered.getId(),
				"actor \"Visitor\" as A" + visitor.getId());
	}

	@Test
	void aStepThatIsAScenarioIsDrawnAsAReference() {
		assertThat(service.scenarioDiagram(cancel, null, "sequence", "plantuml").text())
				.contains("ref over P, System : Confirm the cancellation");
		assertThat(service.scenarioDiagram(cancel, null, "activity", "mermaid").text())
				.contains("s2[[\"ref: Confirm the cancellation\"]]");
	}

	@Test
	void anotherScenarioOfTheUseCaseCanBeDrawn() {
		DiagramDto d = service.scenarioDiagram(cancel, cancelByEmail, "sequence", "mermaid");

		assertThat(d.title()).isEqualTo("Cancel a subscription: Cancel by email");
		assertThat(d.text()).contains("P->>System: asks to cancel by email");
	}

	@Test
	void unknownTypesFormatsAndScenariosAreRefused() {
		assertThatThrownBy(() -> service.useCaseDiagram(project, "svg"))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("svg");
		assertThatThrownBy(() -> service.scenarioDiagram(checkOut, null, "class", "mermaid"))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("class");
		assertThatThrownBy(() -> service.scenarioDiagram(checkOut, cancelByEmail, "activity", null))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Cancel by email");
		assertThat(service.useCaseDiagram(project, null).format()).isEqualTo("mermaid");
	}

	@Test
	void labelsAreEscapedForEachLanguage() {
		String puml = service.scenarioDiagram(odd, null, "sequence", "plantuml").text();
		String mmd = service.scenarioDiagram(odd, null, "sequence", "mermaid").text();

		assertThat(puml).contains("title Say <U+0022>hi<U+0022>; ~<b>now~</b>: A #1: <U+0022>quoted<U+0022>")
				.contains("types ~*~*bold~*~*, a<U+005C>b and <U+0022>quotes<U+0022>;\\nthen ~/~/ more");
		assertPlantUmlParses(puml);
		assertThat(mmd).contains("title: \"Say \\\"hi\\\"; <b>now</b>: A #1: \\\"quoted\\\"\"")
				.contains("P->>System: types **bold**, a\\b and #quot;quotes#quot;#59;<br/>then // more");
	}

	@Test
	void anEmptyProjectHasAnEmptyUseCaseDiagram() {
		Project empty = mock(Project.class);
		when(empty.getName()).thenReturn("Empty");
		when(empty.getUseCases()).thenReturn(Set.of());

		assertPlantUmlParses(service.useCaseDiagram(empty, "plantuml").text());
	}

	// ── #577: the goal graph ──────────────────────────────────────────────────────────────────

	@Test
	void aRefiningGoalIsDrawnBeneathTheGoalItRefines() {
		String puml = service.goalGraph(project, null, null, "plantuml").text();
		String mmd = service.goalGraph(project, null, null, "mermaid").text();

		assertThat(puml).contains(id(https) + " -up-> " + id(secure) + " : refines")
				.contains(id(hashes) + " -up-> " + id(secure) + " : refines")
				.contains(id(builder) + " -up-> " + id(hosting) + " : depends on");
		assertThat(mmd).contains("flowchart BT\n")
				.contains(id(https) + " -->|refines| " + id(secure))
				.contains(id(pageLoad) + " -->|measures| " + id(fast));
	}

	@Test
	void aConflictIsDashedRedAndDrawnOnceEvenWhenStoredBothWays() {
		String puml = service.goalGraph(project, null, null, "plantuml").text();
		String mmd = service.goalGraph(project, null, null, "mermaid").text();

		assertThat(puml).containsOnlyOnce(": conflicts")
				.contains(id(fast) + " -[#D32F2F,dashed]- " + id(richMedia) + " : conflicts");
		assertThat(mmd).containsOnlyOnce("|conflicts|")
				.contains(id(fast) + " -.-|conflicts| " + id(richMedia));
		// linkStyle counts edges in the order they're written; the conflict's index must match.
		List<String> edges = mmd.lines().filter(l -> l.matches("\\s+G\\d+ -[-.].*")).toList();
		int index = 0;
		while (!edges.get(index).contains("|conflicts|")) {
			index++;
		}
		assertThat(mmd).contains("linkStyle " + index + " stroke:#d32f2f");
		// A symmetric relation other than a conflict is undirected and plain.
		assertThat(mmd).contains(id(awkward) + " ---|duplicates| " + id(fast));
		assertThat(puml).contains(id(awkward) + " -- " + id(fast) + " : duplicates");
	}

	@Test
	void aConstraintIsMarkedByShapeAndByText() {
		String puml = service.goalGraph(project, null, null, "plantuml").text();
		String mmd = service.goalGraph(project, null, null, "mermaid").text();

		assertThat(puml).contains("rectangle \"Serve every page over HTTPS\" as " + id(https) + " <<constraint>>")
				.contains("rectangle \"Secure and trustworthy\" as " + id(secure) + "\n");
		assertThat(mmd).contains(id(https) + "{{\"«constraint»<br/>Serve every page over HTTPS\"}}")
				.contains(id(secure) + "[\"Secure and trustworthy\"]");
	}

	@Test
	void aGlobalConstraintTagCountsToo() {
		when(tags.findTag(1L, null, "constraint")).thenReturn(null);
		Tag global = mock(Tag.class);
		when(global.getId()).thenReturn(901L);
		when(tags.findTag(null, null, "constraint")).thenReturn(global);
		List<Long> secureId = List.of(secure.getId());
		when(tags.findTaggedIds(901L, "Goal")).thenReturn(secureId);

		String puml = service.goalGraph(project, null, null, "plantuml").text();

		assertThat(puml).contains(id(secure) + " <<constraint>>").doesNotContain(id(https) + " <<constraint>>");
	}

	@Test
	void withoutTheTagRepositoryNoGoalIsAConstraint() {
		UmlDiagramService bare = new UmlDiagramService();
		assertThat(bare.goalGraph(project, null, null, "plantuml").text()).doesNotContain("<<constraint>>");
	}

	@Test
	void aFocusGoalShowsItsNeighboursToTheDepthAsked() {
		String one = service.goalGraph(project, builder, 1, "plantuml").text();
		String two = service.goalGraph(project, https, 2, "plantuml").text();
		String oneFromHttps = service.goalGraph(project, https, null, "plantuml").text();

		assertThat(one).contains(id(builder) + " #line.bold").contains(id(easy)).contains(id(hosting))
				.doesNotContain(id(fast)).doesNotContain(id(secure));
		assertThat(oneFromHttps).contains(id(secure)).doesNotContain("as " + id(hashes));
		// Two hops from HTTPS: up to Secure, then down to the other goal that refines it.
		assertThat(two).contains("as " + id(hashes)).doesNotContain("as " + id(fast));
		assertThat(service.goalGraph(project, builder, 1, "mermaid").text())
				.contains("class " + id(builder) + " focus")
				.startsWith("---\ntitle: \"Web Shop: goals around Use a site builder\"\n---\n");
	}

	@Test
	void theGoalGraphRefusesABadDepthAndAGoalFromElsewhere() {
		Goal stranger = goal("Elsewhere");
		assertThatThrownBy(() -> service.goalGraph(project, builder, 0, null))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("depth must be 1 to 3");
		assertThatThrownBy(() -> service.goalGraph(project, builder, 4, null))
				.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> service.goalGraph(project, stranger, 1, null))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Elsewhere");
		assertThatThrownBy(() -> service.goalGraph(project, null, null, "svg"))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("svg");
	}

	@Test
	void goalNamesAreEscaped() {
		String puml = service.goalGraph(project, null, null, "plantuml").text();
		String mmd = service.goalGraph(project, null, null, "mermaid").text();
		assertThat(puml).contains("Say <U+0022>hi<U+0022>; ~<b>#1~</b> ~-~- now");
		assertThat(mmd).contains("Say #quot;hi#quot;#59; #lt;b#gt;#35;1#lt;/b#gt; -- now");
		assertPlantUmlParses(puml);
	}

	@Test
	void aProjectWithoutGoalsHasAnEmptyGoalGraph() {
		Project empty = mock(Project.class);
		when(empty.getName()).thenReturn("Empty");
		when(empty.getGoals()).thenReturn(Set.of());
		assertThat(service.goalGraph(empty, null, null, "mermaid").text())
				.isEqualTo("---\ntitle: \"Empty: goals\"\n---\nflowchart BT\n");
		assertPlantUmlParses(service.goalGraph(empty, null, null, "plantuml").text());
	}

	// ── helpers ──────────────────────────────────────────────────────────────────────────────

	private static void golden(String name, String actual) throws IOException {
		Path file = GOLDEN.resolve(name);
		if (Boolean.getBoolean("diagrams.golden.write")) {
			Files.writeString(file, actual, StandardCharsets.UTF_8);
		}
		assertThat(file).as("golden file %s", name).exists();
		assertThat(actual).as(name).isEqualTo(Files.readString(file, StandardCharsets.UTF_8));
	}

	static void assertPlantUmlParses(String source) {
		DiagramDescription description = new SourceStringReader(source).getBlocks().get(0)
				.getDiagram().getDescription();
		assertThat(description.getDescription()).as(source).doesNotContainIgnoringCase("error");
	}

	private Actor actor(String name) {
		Actor actor = mock(Actor.class);
		long id = ++ids;
		when(actor.getId()).thenReturn(id);
		when(actor.getName()).thenReturn(name);
		return actor;
	}

	private Goal goal(String name) {
		Goal goal = mock(Goal.class);
		when(goal.getId()).thenReturn(++ids);
		when(goal.getName()).thenReturn(name);
		when(goal.getRelationsFromThisGoal()).thenReturn(new LinkedHashSet<>());
		when(goal.getRelationsToThisGoal()).thenReturn(new LinkedHashSet<>());
		return goal;
	}

	private void relate(Goal from, GoalRelationType type, Goal to) {
		GoalRelation relation = mock(GoalRelation.class);
		when(relation.getId()).thenReturn(++ids);
		when(relation.getFromGoal()).thenReturn(from);
		when(relation.getToGoal()).thenReturn(to);
		when(relation.getRelationType()).thenReturn(type);
		from.getRelationsFromThisGoal().add(relation);
		to.getRelationsToThisGoal().add(relation);
	}

	private static String id(Goal goal) {
		return "G" + goal.getId();
	}

	private Step step(String name, ActorRole role, Actor named) {
		Step step = mock(Step.class);
		when(step.getId()).thenReturn(++ids);
		when(step.getName()).thenReturn(name);
		when(step.getActorRole()).thenReturn(role);
		when(step.getActor()).thenReturn(named);
		return step;
	}

	private Scenario scenario(String name, Step... steps) {
		Scenario scenario = mock(Scenario.class);
		when(scenario.getId()).thenReturn(++ids);
		when(scenario.getName()).thenReturn(name);
		when(scenario.getSteps()).thenReturn(new ArrayList<>(List.of(steps)));
		return scenario;
	}

	private UseCase useCase(String name, Actor primary, Scenario scenario) {
		UseCase useCase = mock(UseCase.class);
		when(useCase.getId()).thenReturn(++ids);
		when(useCase.getName()).thenReturn(name);
		when(useCase.getPrimaryActor()).thenReturn(primary);
		when(useCase.getScenario()).thenReturn(scenario);
		when(useCase.getAdditionalScenarios()).thenReturn(Set.of());
		return useCase;
	}
}
