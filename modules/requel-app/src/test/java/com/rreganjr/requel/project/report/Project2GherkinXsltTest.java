/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

package com.rreganjr.requel.project.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import javax.xml.XMLConstants;
import javax.xml.transform.ErrorListener;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerException;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.stream.StreamResult;
import javax.xml.transform.stream.StreamSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

import io.cucumber.gherkin.GherkinParser;
import io.cucumber.messages.types.Envelope;
import io.cucumber.messages.types.Feature;
import io.cucumber.messages.types.FeatureChild;
import io.cucumber.messages.types.GherkinDocument;
import io.cucumber.messages.types.Rule;
import io.cucumber.messages.types.RuleChild;
import io.cucumber.messages.types.Scenario;
import io.cucumber.messages.types.Tag;

/**
 * Issue #496: the bundled Gherkin generator over an export-shaped fixture, with the JDK's XSLTC as
 * GenerateReportCommandImpl uses it, and every output read back with the official Cucumber
 * parser, so a file Requel writes is one Cucumber reads.
 */
public class Project2GherkinXsltTest {

	private static final String FIXTURE = "emit/gherkin-fixture.xml";
	private static final String GOLDEN = "emit/gherkin-fixture.golden.feature";

	@Test
	void theFeatureMatchesTheGoldenFile() throws Exception {
		assertEquals(resource(GOLDEN), render(resource(FIXTURE)));
	}

	@Test
	void cucumberReadsTheFeature() throws Exception {
		Feature feature = parse(render(resource(FIXTURE)));
		assertEquals("Fixture Room", feature.getName());
		List<Rule> rules = rules(feature);
		assertEquals(List.of("End a room", "Rehearse a room"),
				rules.stream().map(Rule::getName).toList());
		assertTrue(rules.stream().allMatch(r -> r.getTags().isEmpty()), "no tags on a Rule");
		assertEquals(render(resource(FIXTURE)), render(resource(FIXTURE)), "the same bytes twice");
		assertEquals(List.of("End a room", "End from the room list", "The room already ended"),
				scenarios(rules.get(0)).stream().map(Scenario::getName).toList());

		Scenario primary = scenarios(rules.get(0)).get(0);
		assertEquals(List.of("Given a room is live", "And an operator is signed in",
				"When Operator opens the admin console", "And Operator presses End",
				"Then the system ends the room", "And the viewers are told the room ended"),
				steps(primary));
		assertEquals(List.of("@UC-000005", "@SC-000006", "@release:2.2", "@smoke-test"),
				tags(primary.getTags()));
	}

	/** A step with no role takes the keyword before it, or When when it is first. */
	@Test
	void aStepWithNoRoleTakesTheKeywordBeforeIt() throws Exception {
		Scenario alternative = scenarios(rules(parse(render(resource(FIXTURE)))).get(0)).get(1);
		assertEquals(List.of("When the room list is open", "And Viewer confirms in the dialog",
				"Then the system ends the room"), steps(alternative));
	}

	/** A shared step reads with the primary actor of each use case it is shown in (#468). */
	@Test
	void aSharedStepReadsRightInEachUseCase() throws Exception {
		List<Rule> rules = rules(parse(render(resource(FIXTURE))));
		assertEquals("When Operator opens the admin console", steps(scenarios(rules.get(0)).get(0)).get(2));
		assertEquals(List.of("When the primary actor opens the admin console"),
				steps(scenarios(rules.get(1)).get(0)));
	}

	@Test
	void aScenarioTagTheUseCaseAlreadyHasIsNotRepeated() throws Exception {
		Scenario alternative = scenarios(rules(parse(render(resource(FIXTURE)))).get(0)).get(1);
		assertEquals(List.of("@UC-000005", "@SC-000008",
				"@release:2.2", "@smoke-test", "@ui"), tags(alternative.getTags()));
	}

	@Test
	void aScenarioInNoUseCaseIsLeftOut() throws Exception {
		String feature = render(resource(FIXTURE));
		assertTrue(!feature.contains("Archive a room"), feature);
		assertTrue(!feature.contains("SC-000014"), feature);
	}

	@Test
	void theOutputDoesNotDependOnExportOrder() throws Exception {
		String fixture = resource(FIXTURE);
		String first = between(fixture, "<usecase id=\"UC_15\"", "</usecase>");
		String second = between(fixture, "<usecase id=\"UC_5\"", "</usecase>");
		String reordered = fixture.replace(first, "@@FIRST@@").replace(second, first)
				.replace("@@FIRST@@", second)
				.replace("<scenarioRef>SCN_9</scenarioRef>\n                <scenarioRef>SCN_8</scenarioRef>",
						"<scenarioRef>SCN_8</scenarioRef>\n                <scenarioRef>SCN_9</scenarioRef>");
		assertTrue(!reordered.equals(fixture), "the fixture was actually reordered");
		assertEquals(render(fixture), render(reordered));
	}

	/** #542 keys are tags; an export from before keys has none, and still parses. */
	@Test
	void anExportWithoutKeysRendersWithoutKeyTags() throws Exception {
		String feature = render(resource(FIXTURE).replaceAll(" key=\"[A-Z]{2}-[0-9A-Z]{6}\"", ""));
		assertTrue(!feature.contains("@UC-") && !feature.contains("@SC-"), feature);
		Scenario rehearse = scenarios(rules(parse(feature)).get(1)).get(0);
		assertEquals(List.of("@release:2.3"), tags(rehearse.getTags()));
	}

	@Test
	void theTagParameterKeepsOnlyTheUseCasesWithThatTag() throws Exception {
		Feature smoke = parse(render(resource(FIXTURE), Map.of("tag", "Smoke Test")));
		assertEquals(List.of("@smoke-test"), tags(smoke.getTags()));
		assertEquals(List.of("End a room"), rules(smoke).stream().map(Rule::getName).toList());
		assertEquals(3, scenarios(rules(smoke).get(0)).size());
	}

	@Test
	void theTagParameterMatchesWithOrWithoutTheCategory() throws Exception {
		Feature withCategory = parse(render(resource(FIXTURE), Map.of("tag", "release:2.3")));
		Feature withoutCategory = parse(render(resource(FIXTURE), Map.of("tag", "2.3")));
		assertEquals(List.of("Rehearse a room"), rules(withCategory).stream().map(Rule::getName).toList());
		assertEquals(List.of("Rehearse a room"), rules(withoutCategory).stream().map(Rule::getName).toList());
	}

	@Test
	void aTagNoUseCaseHasGivesAnEmptyFeature() throws Exception {
		Feature none = parse(render(resource(FIXTURE), Map.of("tag", "nothing-has-this")));
		assertEquals("Fixture Room", none.getName());
		assertEquals(0, none.getChildren().size());
	}

	/** A description that would read as Gherkin is escaped, so the file still parses. */
	@ParameterizedTest
	@ValueSource(strings = { "Feature: again", "Rule: again", "Background: again", "Scenario: again",
			"Scenario Outline: again", "Example: again", "Examples: again", "@not-a-tag",
			"# not a comment", "| not | a table |", "\"\"\" not a doc string", "``` not a doc string" })
	void aDescriptionThatReadsAsGherkinStaysADescription(String text) throws Exception {
		String xml = resource(FIXTURE)
				.replace("<text>An operator ends a room.</text>", "<text>" + escapeXml(text) + "</text>")
				.replace("<text>Scenario: the operator double-clicks End.</text>",
						"<text>" + escapeXml(text) + "</text>");
		Feature feature = parse(render(xml));
		Rule rule = rules(feature).get(0);
		assertEquals("End a room", rule.getName());
		assertTrue(rule.getDescription().contains(text), rule.getDescription());
		assertEquals(3, scenarios(rule).size());
		Scenario exception = scenarios(rule).get(2);
		assertTrue(exception.getDescription().contains(text), exception.getDescription());
		assertEquals(List.of("Then the system reports the room already ended"), steps(exception));
	}

	@Test
	void aDanglingStepReferenceStopsTheTransformAndNamesIt() throws Exception {
		String dangling = resource(FIXTURE).replace("<stepRef>STP_3</stepRef>",
				"<stepRef>STP_99</stepRef>");
		List<String> messages = new ArrayList<>();
		assertThrows(TransformerException.class, () -> render(dangling, Map.of(), messages));
		assertTrue(messages.stream().anyMatch(m -> m.equals(
				"The report references step STP_99 of scenario SCN_7, which is not in the project.")),
				messages.toString());
	}

	@Test
	void theGeneratorDeclaresGherkin() throws Exception {
		Transformer transformer = factory(new ArrayList<>()).newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.GHERKIN.text())));
		assertEquals("text", transformer.getOutputProperty(OutputKeys.METHOD));
		assertEquals("text/x-gherkin", transformer.getOutputProperty(OutputKeys.MEDIA_TYPE));
	}

	private static Feature parse(String text) {
		List<Envelope> envelopes = GherkinParser.builder().includeSource(false).includePickles(false)
				.build().parse("requel.feature", text.getBytes(StandardCharsets.UTF_8)).toList();
		String errors = envelopes.stream().flatMap(e -> e.getParseError().stream())
				.map(e -> e.getMessage()).collect(Collectors.joining("\n"));
		assertTrue(errors.isEmpty(), errors + "\n---\n" + text);
		return envelopes.stream().flatMap(e -> e.getGherkinDocument().stream())
				.map(GherkinDocument::getFeature).flatMap(java.util.Optional::stream).findFirst()
				.orElseThrow(() -> new AssertionError("no feature in\n" + text));
	}

	private static List<Rule> rules(Feature feature) {
		return feature.getChildren().stream().map(FeatureChild::getRule)
				.flatMap(java.util.Optional::stream).toList();
	}

	private static List<Scenario> scenarios(Rule rule) {
		return rule.getChildren().stream().map(RuleChild::getScenario)
				.flatMap(java.util.Optional::stream).toList();
	}

	private static List<String> steps(Scenario scenario) {
		return scenario.getSteps().stream().map(s -> s.getKeyword().trim() + " " + s.getText()).toList();
	}

	private static List<String> tags(List<Tag> tags) {
		return tags.stream().map(Tag::getName).toList();
	}

	private static String escapeXml(String text) {
		return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
	}

	private static String render(String xml) throws Exception {
		return render(xml, Map.of(), new ArrayList<>());
	}

	private static String render(String xml, Map<String, String> params) throws Exception {
		return render(xml, params, new ArrayList<>());
	}

	private static String render(String xml, Map<String, String> params, List<String> messages)
			throws Exception {
		TransformerFactory factory = factory(messages);
		Transformer transformer = factory.newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.GHERKIN.text())));
		transformer.setErrorListener(factory.getErrorListener());
		transformer.setParameter("projectVersion", "abc123def456");
		params.forEach(transformer::setParameter);
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		transformer.transform(new StreamSource(new StringReader(xml)), new StreamResult(out));
		return out.toString(StandardCharsets.UTF_8);
	}

	private static TransformerFactory factory(List<String> messages) throws Exception {
		TransformerFactory factory = TransformerFactory.newDefaultInstance();
		factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
		factory.setErrorListener(new ErrorListener() {
			public void warning(TransformerException e) {
				messages.add(e.getMessage());
			}

			public void error(TransformerException e) throws TransformerException {
				messages.add(e.getMessage());
				throw e;
			}

			public void fatalError(TransformerException e) throws TransformerException {
				messages.add(e.getMessage());
				throw e;
			}
		});
		return factory;
	}

	private static String between(String text, String start, String end) {
		int from = text.indexOf(start);
		int to = text.indexOf(end, from) + end.length();
		return text.substring(from, to);
	}

	private static String resource(String path) throws IOException {
		try (InputStream in = Project2GherkinXsltTest.class.getClassLoader().getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException(path + " is not on the test classpath");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}
}
