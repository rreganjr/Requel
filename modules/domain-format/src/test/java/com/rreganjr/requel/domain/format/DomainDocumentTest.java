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
package com.rreganjr.requel.domain.format;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.function.UnaryOperator;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.domain.format.DomainChanges.Action;
import com.rreganjr.requel.domain.format.DomainChanges.Place;
import com.rreganjr.requel.domain.format.DomainContent.Item;
import com.rreganjr.requel.domain.format.DomainContent.OpenText;
import com.rreganjr.requel.domain.format.DomainContent.Option;
import com.rreganjr.requel.domain.format.DomainContent.Question;
import com.rreganjr.requel.domain.format.DomainContent.Relation;
import com.rreganjr.requel.domain.format.DomainContent.Step;

/**
 * #646: reading a domain file for the editor and writing the editor's changes back into it. The
 * guide's example, with a stakeholder, a solution tree and a relationship added, is the file.
 */
class DomainDocumentTest {

	private static final String MODEL = """
			<stakeholders>
			    <nonuser-stakeholder id="st-finance" revision="1">
			        <goals><goalRef>g-sell</goalRef></goals>
			        <name>Finance Team</name>
			        <text>Reconciles the payments.</text>
			    </nonuser-stakeholder>
			</stakeholders>
			<solutionElements>
			    <solutionElement id="e-shop" kind="SYSTEM" revision="1">
			        <name>Shop</name>
			        <solutionElement id="e-web" kind="CONTAINER" revision="1">
			            <text>What customers use.</text>
			            <name>Web App</name>
			            <technology>Angular</technology>
			        </solutionElement>
			    </solutionElement>
			</solutionElements>
			<relationships>
			    <relationship id="r-buys" from="a-customer" to="e-web" revision="1">
			        <text>Buys with</text>
			        <useCases><useCaseRef>uc-sign-in</useCaseRef></useCases>
			    </relationship>
			</relationships>
			<tags>""";

	@Test
	void writingBackWhatWasReadChangesNothingAndStaysValid() {
		DomainDocument document = example();
		DomainContent content = document.content();
		document.apply(content);
		assertThat(document.content()).isEqualTo(content);
		assertThat(DomainFileChecker.check(document.toXml()).problems()).isEmpty();
		assertThat(DomainDocument.parse(document.toXml()).content()).isEqualTo(content);
		byte[] once = document.toXml();
		assertThat(DomainDocument.parse(once).toXml()).as("no blank lines pile up").isEqualTo(once);
	}

	@Test
	void itReadsEveryType() {
		DomainContent content = example().content();
		assertThat(content.name()).isEqualTo("Web Shop");
		assertThat(content.items()).extracting(Item::type).containsOnly("GOAL", "ACTOR", "STORY", "USE_CASE", "SCENARIO",
				"GLOSSARY_TERM", "STAKEHOLDER", "SOLUTION_ELEMENT", "MODEL_RELATIONSHIP");
		assertThat(item(content, "g-pci").tags()).containsExactly("constraint");
		assertThat(item(content, "a-provider").kind()).isEqualTo("SYSTEM");
		assertThat(item(content, "uc-sign-in")).satisfies(useCase -> {
			assertThat(useCase.primaryActor()).isEqualTo("a-customer");
			assertThat(useCase.scenarios()).containsExactly("sc-sign-in");
		});
		assertThat(item(content, "sc-sign-in").steps()).extracting(Step::id).containsExactly("p-open", "p-sign-in");
		assertThat(item(content, "e-web").parent()).isEqualTo("e-shop");
		assertThat(item(content, "r-buys")).satisfies(buys -> {
			assertThat(buys.from()).isEqualTo("a-customer");
			assertThat(buys.to()).isEqualTo("e-web");
			assertThat(buys.useCases()).containsExactly("uc-sign-in");
		});
		assertThat(content.answerItems()).contains("g-pci", "a-provider").doesNotContain("g-sell");
	}

	@Test
	void whatTheEditorDoesNotShowIsKept() {
		DomainDocument document = parse(xml().replace("<goal id=\"g-sell\" revision=\"1\">",
				"<goal id=\"g-sell\" revision=\"1\"><glossaryTerms><glossaryTermRef>t-customer</glossaryTermRef>"
						+ "</glossaryTerms>")
				.replace("id=\"p-open\" scenarioType=\"Primary\"", "id=\"p-open\" scenarioType=\"PreCondition\""));
		document.apply(edit(document.content(), "g-sell", goal -> named(goal, "Sell online")));
		String written = text(document);
		assertThat(written).contains("<glossaryTermRef>t-customer</glossaryTermRef>", "scenarioType=\"PreCondition\"");
		assertThat(DomainFileChecker.check(document.toXml()).problems()).isEmpty();
	}

	/** #720: the first of a use case's scenarios is its main one. */
	@Test
	void aUseCasesOtherScenariosAreReadAndWrittenAfterItsMainOne() {
		DomainDocument document = parse(xml().replace("            <name>Sign in</name>\n",
				"            <additionalScenarios><scenarioRef>sc-key</scenarioRef></additionalScenarios>\n"
						+ "            <name>Sign in</name>\n")
				.replace("        <scenario id=\"sc-sign-in\"", "        <scenario id=\"sc-key\" scenarioType=\"Alternative\""
						+ " revision=\"1\"><name>Sign in with a key</name></scenario>\n        <scenario id=\"sc-sign-in\""));
		DomainContent content = document.content();
		assertThat(item(content, "uc-sign-in").scenarios()).containsExactly("sc-sign-in", "sc-key");

		document.apply(edit(content, "uc-sign-in", useCase -> named(useCase, "Sign in to the shop")));
		assertThat(item(document.content(), "uc-sign-in").scenarios()).containsExactly("sc-sign-in", "sc-key");
		assertThat(DomainFileChecker.check(document.toXml()).problems()).isEmpty();
	}

	@Test
	void newThingsGoInTheirPlaceAndTheFileIsValid() {
		DomainDocument document = DomainDocument.create("small", 1, "Small");
		document.apply(new DomainContent("Small", "Two\r\nlines\u0001", List.of(
				goal("g1", "Fast", List.of("constraint", "area:speed"), List.of(new Relation("Refines", "g2"))),
				goal("g2", "Good", List.of(), List.of()),
				new Item("a1", "ACTOR", "Clerk", null, null, "PERSON", null, false, null, null, null, null, null,
						List.of("g1"), null, null, null, null, null, null, null),
				new Item("s1", "STORY", "Fast lane", "A clerk is quick.", null, null, null, false, null, null, null, "a1",
						List.of("a1"), List.of("g1"), null, List.of("sc1"), null, null, null, null, null),
				new Item("u1", "USE_CASE", "Serve", null, null, null, null, false, null, null, null, "a1", null,
						List.of("g2"), List.of("s1"), List.of("sc1", "sc2"), null, null, null, null, null),
				scenario("sc1", "Serve someone", new Step("p1", "greets the customer", null, "NAMED", "a1", false),
						new Step("sc2", null, null, null, null, true)),
				scenario("sc2", "Take the money", new Step("p2", "The till opens", "It rings.", null, null, false)),
				new Item("t1", "GLOSSARY_TERM", "Till", "Where the money is.", null, null, null, false, null, null, null, null,
						null, null, null, null, null, null, null, null, null),
				new Item("t2", "GLOSSARY_TERM", "Register", null, null, null, null, false, null, null, "t1", null, null, null,
						null, null, null, null, null, null, null),
				new Item("k1", "STAKEHOLDER", "Owner", "Pays.", null, null, null, false, null, null, null, null, null,
						List.of("g1"), null, null, null, null, null, null, null),
				element("e2", "CONTAINER", "App", "e1"), element("e1", "SYSTEM", "Shop", null),
				new Item("r1", "MODEL_RELATIONSHIP", null, "Uses", null, null, "HTTPS", false, null, null, null, null, null, null,
						null, null, null, "a1", "e2", List.of("u1"), null)),
				List.of(new Question("q1", "Is it big?", "LOW", List.of(new Option("o1", null, "Yes", List.of("t2"),
						List.of(new Question("q2", "How big?", "HIGH", List.of(new Option("o3", null, "Very", null, null))))),
						new Option("o2", null, "No", null, null))))));

		assertThat(DomainFileChecker.check(document.toXml()).problems()).isEmpty();
		DomainContent read = DomainDocument.parse(document.toXml()).content();
		assertThat(read.description()).isEqualTo("Two\nlines");
		assertThat(item(read, "g1").relations()).containsExactly(new Relation("Refines", "g2"));
		assertThat(item(read, "g1").tags()).containsExactly("constraint", "area:speed");
		assertThat(item(read, "u1").scenarios()).containsExactly("sc1", "sc2");
		assertThat(item(read, "sc1").steps()).extracting(Step::id, Step::scenario).containsExactly(
				tuple("p1", false), tuple("sc2", true));
		assertThat(item(read, "e2").parent()).isEqualTo("e1");
		assertThat(read.allQuestions()).extracting(Question::id).containsExactly("q1", "q2");
	}

	@Test
	void removingAnItemRemovesWhatNamesIt() {
		DomainDocument document = example();
		DomainContent content = document.content();
		document.apply(new DomainContent(content.name(), content.description(), content.items().stream()
				.filter(item -> !List.of("g-pci", "g-sell", "sc-sign-in").contains(item.id())).toList(), content.questions()));
		String written = text(document);
		assertThat(written).doesNotContain("g-pci").doesNotContain("g-sell").doesNotContain("sc-sign-in");
		assertThat(written).as("a step no scenario has").doesNotContain("p-open");
		assertThat(DomainFileChecker.check(document.toXml()).problems()).isEmpty();
	}

	@Test
	void anElementMovesWithWhatIsInIt() {
		DomainDocument document = example();
		DomainContent content = with(document.content(), element("e-other", "SYSTEM", "Other", null));
		document.apply(edit(content, "e-web", web -> element("e-web", "CONTAINER", "Web App", "e-other")));
		assertThat(item(document.content(), "e-web").parent()).isEqualTo("e-other");
		DomainContent looped = edit(document.content(), "e-other", other -> element("e-other", "SYSTEM", "Other", "e-web"));
		assertThatThrownBy(() -> document.apply(looped)).isInstanceOf(IllegalArgumentException.class)
				.hasMessageContaining("inside itself");
	}

	@Test
	void anEditToASharedStepIsNotUndoneByTheOtherScenariosCopy() {
		DomainDocument document = example();
		Step shared = item(document.content(), "sc-sign-in").steps().get(0);
		document.apply(with(document.content(), scenario("sc-two", "Sign in with a key", shared)));
		document.apply(edit(document.content(), "sc-sign-in", scenario -> scenario("sc-sign-in", scenario.name(),
				new Step("p-open", "The customer opens the page", null, null, null, false), scenario.steps().get(1))));
		DomainContent read = document.content();
		assertThat(item(read, "sc-sign-in").steps().get(0).name()).isEqualTo("The customer opens the page");
		assertThat(item(read, "sc-two").steps().get(0).name()).isEqualTo("The customer opens the page");
	}

	/** Names are unique among a domain's steps, so writing one again means that step. */
	@Test
	void aNewStepWithTheWordsOfAnotherIsThatStep() {
		DomainDocument document = example();
		document.apply(with(document.content(), scenario("sc-two", "Sign in with a key",
				new Step("p-new", "the customer opens the sign-in page ", null, null, null, false),
				new Step("p-key", "The customer touches the key", null, null, null, false))));
		assertThat(item(document.content(), "sc-two").steps()).extracting(Step::id).containsExactly("p-open", "p-key");
		assertThat(DomainFileChecker.check(document.toXml()).problems()).isEmpty();
	}

	@Test
	void anAnswerWithNoIdIsNamedByItsPlace() {
		DomainContent content = parse(xml().replace("<option id=\"o-guest\">", "<option>")
				.replace("<option id=\"o-provider-fields\">", "<option>")).content();
		assertThat(content.allQuestions()).flatExtracting(Question::options).extracting(Option::ref)
				.containsExactly("o-provider", "o-shop", "o-provider-hosted", "q1/o1/q1/o2", "q2/o1", "o-accounts");
	}

	@Test
	void idsAFileCannotHaveAreRefused() {
		for (String id : new String[] { null, "", "1a", "a b", "a:b", "q1/o1" }) {
			assertThatThrownBy(() -> example().apply(with(example().content(), goal(id, "New", List.of(), List.of()))))
					.as("id %s", id).isInstanceOf(IllegalArgumentException.class);
		}
		assertThatThrownBy(() -> example().apply(with(example().content(), goal("o-shop", "New", List.of(), List.of()))))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Two things");
		assertThatThrownBy(() -> example().apply(edit(example().content(), "g-pci", goal -> element("g-pci", "SYSTEM", "X", null))))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("type");
	}

	@Test
	void aFileThatIsNotADomainIsRefused() {
		assertThatThrownBy(() -> parse("<project/>")).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> parse("<!DOCTYPE d [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><domain>&x;</domain>"))
				.isInstanceOf(IllegalArgumentException.class);
	}

	// ---- problems ----

	@Test
	void problemsNameThingsAndSayWhatTheyAreAbout() {
		DomainDocument document = example();
		DomainContent content = document.content();
		content = edit(content, "uc-sign-in", useCase -> new Item("uc-sign-in", "USE_CASE", "Sign in", null, null, null, null,
				false, null, null, null, null, null, null, null, useCase.scenarios(), null, null, null, null, null));
		content = edit(content, "g-sell", goal -> named(goal, " "));
		content = edit(content, "sc-sign-in", scenario -> scenario("sc-sign-in", scenario.name(), scenario.steps().get(0),
				new Step("p-sign-in", "", null, null, null, false)));
		content = with(content, goal("g-again", "MEET PCI DSS", List.of(), List.of()));
		content = new DomainContent(content.name(), null, content.items(), List.of(content.questions().get(0),
				new Question("q-none", "Anything?", "LOW", List.of()),
				new Question("q-blank", "", "LOW", List.of(new Option("o-blank", null, "", null, null)))));
		document.apply(content);

		assertThat(DomainContentCheck.check(document)).containsExactlyInAnyOrder(
				new DomainContentProblem("The goal 'g-sell' has no name.", "g-sell", null),
				new DomainContentProblem("The step 'p-sign-in' has no name.", "sc-sign-in", null),
				new DomainContentProblem("The use case \"Sign in\" has no primary actor.", "uc-sign-in", null),
				new DomainContentProblem("There is already a goal named \"MEET PCI DSS\" in the domain.", "g-again", null),
				new DomainContentProblem("The question \"Anything?\" has no answers.", null, "q-none"),
				new DomainContentProblem("A question has no text.", null, "q-blank"),
				new DomainContentProblem("An answer to the question \"\" has no text.", null, "q-blank"));
	}

	@Test
	void aRelationshipWithoutItsEndIsReportedOnIt() {
		DomainDocument document = example();
		DomainContent content = document.content();
		document.apply(new DomainContent(content.name(), null,
				content.items().stream().filter(item -> !item.id().equals("e-web")).toList(), content.questions()));
		assertThat(DomainContentCheck.check(document)).singleElement().satisfies(problem -> {
			assertThat(problem.itemId()).isEqualTo("r-buys");
			assertThat(problem.message()).startsWith("The relationship \"Customer → ?\" has the end 'e-web'");
		});
	}

	@Test
	void aStepWhoseActorIsGoneIsReportedOnItsScenario() {
		DomainDocument document = example();
		document.apply(with(document.content(), scenario("sc-two", "Refund an order",
				new Step("p-refund", "refunds the order", null, "NAMED", "a-nobody", false))));
		assertThat(DomainContentCheck.check(document)).containsExactly(new DomainContentProblem(
				"The step \"refunds the order\" doesn't say which actor does it.", "sc-two", null));
	}

	// ---- changes ----

	@Test
	void changesSayWhatADraftDoes() {
		DomainContent before = example().content();
		assertThat(DomainChanges.between(before, before).none()).isTrue();

		DomainContent after = edit(before, "g-sell", goal -> named(goal, "Sell online"));
		after = with(after, goal("g-new", "New goal", List.of(), List.of()));
		after = new DomainContent("Web Store", before.description(),
				after.items().stream().filter(item -> !item.id().equals("t-customer")).toList(),
				List.of(new Question(before.questions().get(0).id(), before.questions().get(0).text(), "LOW",
						List.of(new Option("o-provider", null, "A provider", List.of("g-no-card-data", "g-new"), List.of()),
								before.questions().get(0).options().get(1)))));
		DomainChanges changes = DomainChanges.between(before, after);

		assertThat(changes.details()).containsExactly("name");
		assertThat(changes.items()).extracting(DomainChanges.ItemChange::action, DomainChanges.ItemChange::name,
				DomainChanges.ItemChange::previousName, DomainChanges.ItemChange::fields, DomainChanges.ItemChange::place)
				.contains(tuple(Action.CHANGED, "Sell online", "Sell products online",
						List.of("name"), null),
						tuple(Action.ADDED, "New goal", null, List.of(), Place.ANSWER),
						tuple(Action.CHANGED, "Payment Provider", null, List.of(), Place.STARTER),
						tuple(Action.REMOVED, "Customer", null, List.of(), null));
	}

	@Test
	void questionChangesListTheirAnswers() {
		DomainContent before = example().content();
		Question pays = before.questions().get(0);
		DomainContent after = new DomainContent(before.name(), before.description(), before.items(), List.of(
				new Question(pays.id(), pays.text(), "LOW", List.of(
						new Option("o-provider", null, "A provider", List.of("g-no-card-data", "g-sell"), pays.options().get(0).questions()),
						new Option("o-new", null, "Nobody", List.of(), List.of())))));
		assertThat(DomainChanges.between(before, after).questions()).satisfiesExactly(changed -> {
			assertThat(changed.action()).isEqualTo(Action.CHANGED);
			assertThat(changed.fields()).containsExactly("severity");
			assertThat(changed.answers()).containsExactly(
					new DomainChanges.AnswerChange(Action.CHANGED, "A provider", "A payment provider",
							List.of("Sell products online"), List.of("Payment Provider")),
					new DomainChanges.AnswerChange(Action.ADDED, "Nobody", null, List.of(), List.of()),
					new DomainChanges.AnswerChange(Action.REMOVED, "The shop itself", null, List.of(), List.of()));
		}, removed -> {
			assertThat(removed.action()).isEqualTo(Action.REMOVED);
			assertThat(removed.text()).isEqualTo("Do customers need accounts?");
		});
	}

	/** #647. */
	@Test
	void aQuestionAnsweredInWritingIsReadWrittenAndCompared() {
		DomainContent before = example().content();
		assertThat(before.questions().get(0).openText()).isNull();
		Question refunds = new Question("q-refunds", "Who approves refunds?", "MEDIUM", List.of(),
				new OpenText(DomainContent.STAKEHOLDER_NAME));
		Question why = new Question("q-why", "What is it for?", "LOW", List.of(), new OpenText(null));
		DomainDocument document = example();
		document.apply(new DomainContent(before.name(), before.description(), before.items(),
				List.of(before.questions().get(0), refunds, why)));
		DomainDocument written = parse(text(document));
		assertThat(DomainContentCheck.check(written)).isEmpty();
		assertThat(written.content().questions().subList(1, 3)).containsExactly(refunds, why);

		DomainContent after = new DomainContent(before.name(), before.description(), before.items(), List.of(
				new Question("q-pays", before.questions().get(0).text(), "HIGH", List.of(), new OpenText(null)),
				new Question("q-refunds", "Who approves refunds?", "MEDIUM", List.of(), new OpenText(null)), why));
		assertThat(DomainChanges.between(written.content(), after).questions())
				.filteredOn(change -> change.action() == Action.CHANGED)
				.extracting(DomainChanges.QuestionChange::id, DomainChanges.QuestionChange::fields)
				.containsExactly(tuple("q-pays", List.of("answer type")), tuple("q-refunds", List.of("use of the answer")));
	}

	// ---- the file ----

	private static String xml() {
		try {
			return DomainFileCheckerTest.example().replace("<tags>", MODEL)
					.replaceFirst("<question severity=\"HIGH\">", "<question id=\"q-pays\" severity=\"HIGH\">")
					.replaceFirst("<question severity=\"MEDIUM\">", "<question id=\"q-hosts\" severity=\"MEDIUM\">")
					.replaceFirst("<question severity=\"MEDIUM\">", "<question id=\"q-accounts\" severity=\"MEDIUM\">");
		} catch (java.io.IOException e) {
			throw new java.io.UncheckedIOException(e);
		}
	}

	private static DomainDocument example() {
		return parse(xml());
	}

	private static DomainDocument parse(String xml) {
		return DomainDocument.parse(xml.getBytes(StandardCharsets.UTF_8));
	}

	private static String text(DomainDocument document) {
		return new String(document.toXml(), StandardCharsets.UTF_8);
	}

	private static Item item(DomainContent content, String id) {
		return content.items().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow();
	}

	private static DomainContent edit(DomainContent content, String id, UnaryOperator<Item> change) {
		return new DomainContent(content.name(), content.description(),
				content.items().stream().map(item -> item.id().equals(id) ? change.apply(item) : item).toList(),
				content.questions());
	}

	private static DomainContent with(DomainContent content, Item item) {
		List<Item> items = new ArrayList<>(content.items());
		items.add(item);
		return new DomainContent(content.name(), content.description(), items, content.questions());
	}

	private static Item named(Item item, String name) {
		return new Item(item.id(), item.type(), name, item.text(), item.tags(), item.kind(), item.technology(),
				item.external(), item.parent(), item.storyType(), item.canonicalTerm(), item.primaryActor(), item.actors(),
				item.goals(), item.stories(), item.scenarios(), item.steps(), item.from(), item.to(), item.useCases(),
				item.relations());
	}

	private static Item goal(String id, String name, List<String> tags, List<Relation> relations) {
		return new Item(id, "GOAL", name, null, tags, null, null, false, null, null, null, null, null, null, null, null,
				null, null, null, null, relations);
	}

	private static Item scenario(String id, String name, Step... steps) {
		return new Item(id, "SCENARIO", name, null, null, null, null, false, null, null, null, null, null, null, null, null,
				List.of(steps), null, null, null, null);
	}

	private static Item element(String id, String kind, String name, String parent) {
		return new Item(id, "SOLUTION_ELEMENT", name, null, null, kind, null, false, parent, null, null, null, null, null,
				null, null, null, null, null, null, null);
	}
}
