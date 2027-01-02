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

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.Test;

/**
 * #517: the checks a domain file must pass beyond the schema, each reported once at its line. The
 * guide's example (doc/samples/web-shop-domain.xml) is the file the cases change.
 */
class DomainFileCheckerTest {

	@Test
	void theGuidesExampleHasNoProblems() throws IOException {
		DomainCheck check = DomainFileChecker.check(example().getBytes(StandardCharsets.UTF_8));
		assertThat(check.problems()).isEmpty();
		assertThat(check.valid()).isTrue();
		assertThat(check.key()).isEqualTo("web-shop");
		assertThat(check.version()).isEqualTo(1);
	}

	@Test
	void aDanglingRefIsReportedOnceAtTheRef() throws IOException {
		String xml = example().replace("<ref id=\"a-provider\"/>", "<ref id=\"a-nobody\"/>");
		List<DomainProblem> problems = problems(xml);
		assertThat(problems).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<ref id=\"a-nobody\"/>"));
			assertThat(problem.message()).contains("the option \"A payment provider\"")
					.contains("'a-nobody'");
		});
	}

	@Test
	void aRefToAStepIsReportedAtTheRef() throws IOException {
		String xml = example().replace("<ref id=\"sc-sign-in\"/>", "<ref id=\"p-open\"/>");
		List<DomainProblem> problems = problems(xml);
		assertThat(problems).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<ref id=\"p-open\"/>"));
			assertThat(problem.message()).contains("the step 'p-open'").contains("its scenario");
		});
	}

	@Test
	void aUseCaseWithNoPrimaryActorIsReportedAtTheUseCase() throws IOException {
		String xml = example().replace("<primaryActorRef>a-customer</primaryActorRef>", "");
		assertThat(problems(xml)).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<usecase id=\"uc-sign-in\""));
			assertThat(problem.message()).contains("'uc-sign-in'").contains("primaryActorRef");
		});
	}

	/** #720: the schema says so too, at the end of the file and without the use case. */
	@Test
	void aUseCasesScenarioThatTheFileLacksIsReportedOnceAtTheRef() throws IOException {
		String main = example().replace("<scenarioRef>sc-sign-in</scenarioRef>", "<scenarioRef>sc-none</scenarioRef>");
		assertThat(problems(main)).containsExactly(new DomainProblem(lineOf(main, "<scenarioRef>sc-none</scenarioRef>"),
				"the use case 'uc-sign-in' lists the scenario 'sc-none', which no scenario in the file has"));
		String other = withOtherScenarios("sc-sign-in", "sc-none");
		assertThat(problems(other)).containsExactly(new DomainProblem(lineOf(other, "<scenarioRef>sc-none</scenarioRef>"),
				"the use case 'uc-sign-in' lists the scenario 'sc-none', which no scenario in the file has"));
	}

	/** #720: the schema lets these pass, since the file has the id. */
	@Test
	void aUseCasesScenarioThatIsSomethingElseIsReportedAtTheRef() throws IOException {
		String xml = withOtherScenarios("p-open", "a-customer");
		assertThat(problems(xml)).containsExactly(
				new DomainProblem(lineOf(xml, "<scenarioRef>p-open</scenarioRef>"),
						"the use case 'uc-sign-in' lists the step 'p-open' as a scenario"),
				new DomainProblem(lineOf(xml, "<scenarioRef>a-customer</scenarioRef>"),
						"the use case 'uc-sign-in' lists the actor 'a-customer' as a scenario"));
	}

	/** The sign-in use case with these as its other scenarios. */
	private static String withOtherScenarios(String... ids) throws IOException {
		String refs = java.util.Arrays.stream(ids).map(id -> "<scenarioRef>" + id + "</scenarioRef>\n")
				.collect(java.util.stream.Collectors.joining("", "<additionalScenarios>\n", "</additionalScenarios>\n"));
		return example().replace("            <name>Sign in</name>\n", refs + "            <name>Sign in</name>\n");
	}

	/** #646: what the server's tables can't hold, which failed the load with the database's own error. */
	@Test
	void anEntityWithNoNameOrTheNameOfAnotherIsReportedAtIt() throws IOException {
		String xml = example().replace("<name>Card data never touches the shop</name>", "<name>meet pci dss</name>")
				.replace("<name>Sign in with a password</name>", "<name>The customer opens the sign-in page</name>")
				.replace("<name>Quick checkout</name>", "");
		assertThat(problems(xml)).satisfiesExactlyInAnyOrder(goal -> {
			assertThat(goal.line()).isEqualTo(lineOf(xml, "<goal id=\"g-pci\""));
			assertThat(goal.message()).contains("already a goal named \"Meet PCI DSS\"");
		}, scenario -> {
			assertThat(scenario.line()).isEqualTo(lineOf(xml, "<scenario id=\"sc-sign-in\""));
			assertThat(scenario.message()).contains("already a step named \"The customer opens the sign-in page\"");
		}, story -> {
			assertThat(story.line()).isEqualTo(lineOf(xml, "<story id=\"s-checkout\""));
			assertThat(story.message()).isEqualTo("the story 's-checkout' has no name");
		});
	}

	@Test
	void aQuestionAndAnOptionNeedTextAndIdsThatFit() throws IOException {
		String longId = "o-" + "x".repeat(100);
		String xml = example().replace("<text>Do customers need accounts?</text>", "<text> </text>")
				.replace("<text>The shop itself</text>", "<text/>").replace("id=\"o-guest\"", "id=\"" + longId + "\"");
		assertThat(messages(xml)).containsExactlyInAnyOrder("a question has no text",
				"an option of the question \"Who takes the card payments: a payment provider, or the shop itself?\" has no text",
				"an option has an id longer than 100 characters");
	}

	/** #645: the example with a stakeholder, a small solution tree and relationships before its tags. */
	private static String withModel(String relationships, String... answerRefs) throws IOException {
		StringBuilder refs = new StringBuilder("<ref id=\"g-no-card-data\"/>");
		for (String ref : answerRefs) {
			refs.append("<ref id=\"").append(ref).append("\"/>");
		}
		return example().replace("    <tags>", """
				    <stakeholders>
				        <nonuser-stakeholder id="st-finance" revision="1">
				            <name>Finance Team</name>
				        </nonuser-stakeholder>
				    </stakeholders>
				    <solutionElements>
				        <solutionElement id="e-shop" kind="SYSTEM" revision="1">
				            <name>Shop</name>
				            <solutionElement id="e-web" kind="CONTAINER" revision="1">
				                <name>Web App</name>
				            </solutionElement>
				            <solutionElement id="e-db" kind="CONTAINER" revision="1">
				                <name>Database</name>
				            </solutionElement>
				        </solutionElement>
				    </solutionElements>
				    <relationships>
				""" + relationships + """
				    </relationships>
				    <tags>""").replace("<ref id=\"g-no-card-data\"/>", refs);
	}

	private static String relationship(String id, String from, String to) {
		return "<relationship id=\"" + id + "\" from=\"" + from + "\" to=\"" + to + "\" revision=\"1\"/>\n";
	}

	@Test
	void stakeholdersElementsAndRelationshipsAreFineInTheBaseSetAndInAnAnswer() throws IOException {
		assertThat(problems(withModel(relationship("r1", "a-customer", "e-web")
				+ relationship("r2", "e-web", "e-db"), "r2", "e-db", "st-finance"))).isEmpty();
	}

	@Test
	void aRelationshipsDanglingEndIsReportedOnceAtTheRelationship() throws IOException {
		String xml = withModel(relationship("r1", "a-customer", "e-nothing"));
		assertThat(problems(xml)).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<relationship id=\"r1\""));
			assertThat(problem.message()).contains("'r1'").contains("'e-nothing'");
		});
	}

	@Test
	void aBaseSetRelationshipNeedsItsEndsInTheBaseSet() throws IOException {
		String xml = withModel(relationship("r1", "a-customer", "e-web"), "e-web");
		assertThat(problems(xml)).singleElement().satisfies(problem -> assertThat(problem.message())
				.contains("'r1' is in the base set").contains("an answer adds its end 'e-web'"));
	}

	@Test
	void relationshipsKeepTheProjectsRulesForEnds() throws IOException {
		assertThat(messages(withModel(relationship("r1", "g-sell", "e-web")))).singleElement().asString()
				.contains("'g-sell', a goal");
		assertThat(messages(withModel(relationship("r1", "e-shop", "e-web")))).singleElement().asString()
				.contains("inside the other");
		assertThat(messages(withModel(relationship("r1", "e-web", "e-web")))).singleElement().asString()
				.contains("to itself");
		assertThat(messages(withModel(relationship("r1", "a-customer", "a-provider"), "r1"))).singleElement()
				.asString().contains("two actors");
		assertThat(messages(withModel(relationship("r1", "e-web", "e-db") + relationship("r2", "e-web", "e-db"))))
				.singleElement().asString().contains("one per direction");
		assertThat(messages(withModel(relationship("r1", "e-web", "e-db").replace("/>",
				"><useCases><useCaseRef>g-sell</useCaseRef></useCases></relationship>")))).singleElement().asString()
				.contains("not a use case");
	}

	@Test
	void elementsKeepTheProjectsRulesForPlaceNameAndExternal() throws IOException {
		String xml = withModel("");
		assertThat(messages(xml.replace("id=\"e-web\" kind=\"CONTAINER\"", "id=\"e-web\" kind=\"MODULE\"")))
				.singleElement().asString().contains("\"Web App\" is a MODULE").contains("sits in a COMPONENT or a MODULE");
		assertThat(messages(xml.replace("id=\"e-shop\" kind=\"SYSTEM\"", "id=\"e-shop\" kind=\"CONTAINER\"")))
				.hasSize(3).first().asString().contains("\"Shop\" is a CONTAINER").contains("sits in a SYSTEM");
		assertThat(messages(xml.replace("<name>Database</name>", "<name>web app</name>"))).singleElement().asString()
				.contains("already a solution element named \"web app\" in Shop");
		assertThat(messages(xml.replace("id=\"e-db\"", "id=\"e-db\" external=\"true\""))).singleElement().asString()
				.contains("only a SYSTEM can be external");
	}

	@Test
	void aStakeholderAndAnElementNeedNames() throws IOException {
		assertThat(messages(withModel("").replace("<name>Finance Team</name>", ""))).singleElement().asString()
				.contains("the stakeholder 'st-finance' has no name");
		assertThat(messages(withModel("").replace("<name>Database</name>", ""))).singleElement().asString()
				.contains("the solution element 'e-db' has no name");
	}

	@Test
	void anElementWithNoKindIsReportedByTheSchemaAndTheRestIsStillChecked() throws IOException {
		assertThat(messages(withModel("").replace("id=\"e-shop\" kind=\"SYSTEM\"", "id=\"e-shop\"")
				.replace("<name>Database</name>", ""))).hasSize(2)
				.anySatisfy(message -> assertThat(message).contains("kind"))
				.anySatisfy(message -> assertThat(message).contains("'e-db' has no name"));
	}

	@Test
	void twoStakeholdersCantShareAName() throws IOException {
		String xml = withModel("").replace("    </stakeholders>", """
				        <nonuser-stakeholder id="st-other" revision="1">
				            <name>finance team</name>
				        </nonuser-stakeholder>
				    </stakeholders>""");
		assertThat(problems(xml)).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "id=\"st-other\""));
			assertThat(problem.message()).contains("already a stakeholder named \"finance team\"");
		});
	}

	@Test
	void aTechnologyLongerThanTheColumnIsReported() throws IOException {
		String technology = "<technology>" + "x".repeat(256) + "</technology>";
		assertThat(messages(withModel("").replace("<name>Database</name>", "<name>Database</name>" + technology)))
				.singleElement().asString().contains("\"Database\"").contains("technology is longer than 255");
		assertThat(messages(withModel(relationship("r1", "e-web", "e-db").replace("/>", ">" + technology
				+ "</relationship>")))).singleElement().asString().contains("'r1'")
				.contains("technology is longer than 255");
	}

	private static List<String> messages(String xml) {
		return problems(xml).stream().map(DomainProblem::message).toList();
	}

	/** #609: the sign-in step made the Payment Provider's, which the use case doesn't list. */
	private static String withNamedStep() throws IOException {
		return example().replace("""
				        <step id="p-sign-in" scenarioType="Primary" revision="1">
				""", """
				        <step id="p-sign-in" actorRole="NAMED" scenarioType="Primary" revision="1">
				            <actorRef>a-provider</actorRef>
				""");
	}

	@Test
	void aNamedStepWhoseActorTheUseCaseDoesNotListIsReportedAtTheStep() throws IOException {
		String xml = withNamedStep();
		assertThat(problems(xml)).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<actorRef>a-provider</actorRef>"));
			assertThat(problem.message()).contains("'p-sign-in'").contains("'a-provider'")
					.contains("'uc-sign-in'").contains("actors");
		});
	}

	@Test
	void aNamedStepIsFineWhenTheUseCaseListsTheActorOrItIsThePrimaryActor() throws IOException {
		String listed = withNamedStep().replace("""
				            <name>Sign in</name>
				""", """
				            <actors>
				                <actorRef>a-provider</actorRef>
				            </actors>
				            <name>Sign in</name>
				""");
		assertThat(problems(listed)).isEmpty();
		String primary = withNamedStep().replace("<primaryActorRef>a-customer</primaryActorRef>",
				"<primaryActorRef>a-provider</primaryActorRef>");
		assertThat(problems(primary)).isEmpty();
	}

	/** #611 */
	@Test
	void anActorsKindIsPersonOrSystem() throws IOException {
		String actor = "<actor id=\"a-provider\" revision=\"1\" kind=\"SYSTEM\">";
		assertThat(example()).contains(actor);
		assertThat(problems(example().replace(actor, actor.replace("SYSTEM", "PERSON")))).isEmpty();
		String robot = actor.replace("SYSTEM", "ROBOT");
		String xml = example().replace(actor, robot);
		assertThat(problems(xml)).isNotEmpty().allSatisfy(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, robot));
			assertThat(problem.message()).isNotBlank();
		});
	}

	@Test
	void anEmptyQuestionIsReportedAtTheQuestion() throws IOException {
		String xml = example().replace("""
				            <option id="o-guest">
				                <text>No, guest checkout only</text>
				            </option>
				            <option id="o-accounts">
				                <text>Yes</text>
				                <adds>
				                    <ref id="uc-sign-in"/>
				                    <ref id="sc-sign-in"/>
				                </adds>
				            </option>
				""", "");
		List<DomainProblem> problems = problems(xml);
		int line = lineOf(xml, "<text>Do customers need accounts?</text>") - 1;
		assertThat(problems).anySatisfy(problem -> {
			assertThat(problem.line()).isEqualTo(line);
			assertThat(problem.message()).contains("has no options");
		});
		assertThat(problems).allMatch(problem -> problem.line() > 0);
	}

	/** #647: answered in writing instead. Projects know it by its id, so it needs one. */
	@Test
	void anOpenTextQuestionNeedsAnIdAndNoOptions() throws IOException {
		String last = "        <question severity=\"MEDIUM\">\n            <text>Do customers need accounts?</text>";
		String asked = "        <question%s severity=\"MEDIUM\">\n            <text>Who approves refunds?</text>\n            %s\n"
				+ "        </question>\n";
		assertThat(problems(example().replace(last, asked.formatted(" id=\"q-refunds\"", "<openText fills=\"STAKEHOLDER_NAME\"/>")
				+ last))).isEmpty();
		assertThat(problems(example().replace(last, asked.formatted(" id=\"q-why\"", "<openText/>") + last))).isEmpty();

		String noId = example().replace(last, asked.formatted("", "<openText/>") + last);
		assertThat(problems(noId)).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(noId, "<text>Who approves refunds?</text>") - 1);
			assertThat(problem.message()).contains("the open-text question \"Who approves refunds?\" has no id");
		});
		assertThat(problems(example().replace(last, asked.formatted(" id=\"q-refunds\"", "<openText fills=\"GOAL_NAME\"/>") + last)))
				.anySatisfy(problem -> assertThat(problem.message()).contains("GOAL_NAME"));
		assertThat(problems(example().replace(last, asked.formatted(" id=\"q-refunds\"",
				"<openText/>\n            <option><text>Yes</text></option>") + last))).as("one or the other").isNotEmpty();
	}

	@Test
	void aRefToAnOptionIsReportedAtTheRef() throws IOException {
		String xml = example().replace("<ref id=\"sc-sign-in\"/>", "<ref id=\"o-guest\"/>");
		List<DomainProblem> problems = problems(xml);
		assertThat(problems).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<ref id=\"o-guest\"/>"));
			assertThat(problem.message()).contains("the option 'o-guest'");
		});
	}

	@Test
	void aDuplicateOptionIdIsReported() throws IOException {
		String xml = example().replace("<option id=\"o-guest\">", "<option id=\"o-shop\">");
		assertThat(problems(xml)).anySatisfy(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<text>No, guest checkout only</text>") - 1);
			assertThat(problem.message()).contains("o-shop");
		});
	}

	@Test
	void anOptionIdThatIsAlsoAnEntityIdIsReported() throws IOException {
		String xml = example().replace("<option id=\"o-guest\">", "<option id=\"g-pci\">");
		assertThat(problems(xml)).anySatisfy(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<option id=\"g-pci\">"));
			assertThat(problem.message()).contains("g-pci");
		});
	}

	@Test
	void anOptionNeedsNoId() throws IOException {
		String xml = example().replace("<option id=\"o-guest\">", "<option>");
		assertThat(problems(xml)).isEmpty();
	}

	@Test
	void aQuestionRaisedAgainDownItsOwnBranchIsAFollowOnCycle() throws IOException {
		String hosted = "<text>Yes, the provider's hosted page</text>\n";
		String xml = example().replace(hosted, hosted
				+ "                        <question severity=\"LOW\">\n"
				+ "                            <text>Who takes the card  payments: a payment provider,"
				+ " or the shop itself?</text>\n"
				+ "                            <option>\n"
				+ "                                <text>Still the provider</text>\n"
				+ "                            </option>\n"
				+ "                        </question>\n");
		assertThat(xml).contains("severity=\"LOW\"");
		List<DomainProblem> problems = problems(xml);
		assertThat(problems).singleElement().satisfies(problem -> {
			assertThat(problem.line()).isEqualTo(lineOf(xml, "<question severity=\"LOW\">"));
			assertThat(problem.message()).contains("follow-on cycle")
					.contains("first asked on line " + lineOf(xml, "<question severity=\"HIGH\">"));
		});
	}

	@Test
	void theSameQuestionOnAnotherBranchIsFine() throws IOException {
		// after the shop's own option's adds (its refs are the ones indented 20 spaces)
		String shop = "                    <ref id=\"g-pci\"/>\n                </adds>\n";
		String xml = example().replace(shop, shop
				+ "                <question severity=\"LOW\">\n"
				+ "                    <text>Do customers need accounts?</text>\n"
				+ "                    <option>\n"
				+ "                        <text>No</text>\n"
				+ "                    </option>\n"
				+ "                </question>\n");
		assertThat(xml).contains("severity=\"LOW\"");
		assertThat(problems(xml)).isEmpty();
	}

	@Test
	void schemaErrorsKeepTheirLinesAndComeInLineOrder() throws IOException {
		String xml = example().replace("severity=\"MEDIUM\"", "severity=\"URGENT\"")
				.replace("key=\"web-shop\"", "key=\"Web Shop\"");
		List<DomainProblem> problems = problems(xml);
		assertThat(problems).hasSizeGreaterThanOrEqualTo(3).allMatch(problem -> problem.line() > 0);
		assertThat(problems).extracting(DomainProblem::line).isSorted();
		assertThat(problems.get(0).line()).isEqualTo(lineOf(xml, "<domain "));
		assertThat(problems.get(0).toString()).startsWith("line " + problems.get(0).line() + ": ");
	}

	@Test
	void malformedXmlAndAnEmptyFileAreProblemsNotExceptions() {
		assertThat(DomainFileChecker.check("<domain".getBytes(StandardCharsets.UTF_8)).valid())
				.isFalse();
		assertThat(DomainFileChecker.check(new byte[0]).problems()).singleElement()
				.satisfies(problem -> assertThat(problem.toString()).isEqualTo("the domain file is empty"));
		assertThat(DomainFileChecker.check(null).valid()).isFalse();
	}

	private static List<DomainProblem> problems(String xml) {
		return DomainFileChecker.check(xml.getBytes(StandardCharsets.UTF_8)).problems();
	}

	/** The 1-based line of the first line containing the text. */
	static int lineOf(String xml, String text) {
		String[] lines = xml.split("\n", -1);
		for (int i = 0; i < lines.length; i++) {
			if (lines[i].contains(text)) {
				return i + 1;
			}
		}
		throw new AssertionError(text + " is not in the file");
	}

	static String example() throws IOException {
		try (InputStream in = DomainFileCheckerTest.class.getClassLoader()
				.getResourceAsStream("doc/samples/web-shop-domain.xml")) {
			if (in == null) {
				throw new IOException("doc/samples/web-shop-domain.xml is not on the test classpath");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}
}
