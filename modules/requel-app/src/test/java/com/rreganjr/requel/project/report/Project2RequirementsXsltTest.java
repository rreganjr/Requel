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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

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
import org.junit.jupiter.params.provider.CsvSource;

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

/**
 * Issue #578: the bundled requirements (EARS) generator over an export-shaped fixture, with the
 * JDK's XSLTC as GenerateReportCommandImpl uses it. The format contract is
 * doc/guides/emit-requirements-format.md.
 */
public class Project2RequirementsXsltTest {

	private static final String FIXTURE = "emit/requirements-fixture.xml";
	private static final String GOLDEN = "emit/requirements-fixture.golden.md";

	@Test
	void theDocumentMatchesTheGoldenFile() throws Exception {
		assertEquals(resource(GOLDEN), render(resource(FIXTURE)));
		assertEquals(render(resource(FIXTURE)), render(resource(FIXTURE)), "the same bytes twice");
	}

	@Test
	void aStoryCitesItsKeyAndItsScenariosAreItsCriteriaInOrder() throws Exception {
		String md = render(resource(FIXTURE));
		assertTrue(md.indexOf("### ST-000001 Lose the cart") < md.indexOf("### ST-000002 Check out"),
				"stories in creation order");
		assertTrue(md.indexOf("From SC-000006 Pay for the cart:") < md.indexOf("From SC-000008 Card declined:"),
				"a story's scenarios in its order");
		assertTrue(md.contains("1. WHILE the cart has items AND Customer is signed in, WHEN Customer"
				+ " presses Pay AND Customer confirms the address, THE SYSTEM SHALL charge the card.\n"), md);
		assertTrue(md.contains("4. IF Customer enters an expired card THEN THE SYSTEM SHALL show the"
				+ " reason.\n"), md);
		assertTrue(md.contains("5. \"Customer gives up\"\n"), "a trailing actor step is quoted: " + md);
		assertTrue(md.contains("3. \"the order appears in the history\"\n"), "a step with no role is quoted");
	}

	@Test
	void aUseCaseAStoryCoversIsLeftOutAndOneNoStoryCoversIsARequirement() throws Exception {
		String md = render(resource(FIXTURE));
		assertFalse(md.contains("UC-000005"), md);
		assertTrue(md.contains("### UC-000015 Restock a shelf\n\n**Use case** (Clerk): Restock a shelf\n"), md);
		assertTrue(md.contains("1. WHEN Clerk scans the shelf, THE SYSTEM SHALL apply the restock.\n"), md);
	}

	@Test
	void aGoalTaggedConstraintIsAConstraint() throws Exception {
		String md = render(resource(FIXTURE));
		assertTrue(md.endsWith("## Constraints\n\n- GO-000010 Cards stay private: Card numbers are never"
				+ " stored.\n"), md);
		assertFalse(render(resource(FIXTURE).replace("Constraint[red]", "privacy"))
				.contains("## Constraints"), "no constraints, no section");
	}

	@ParameterizedTest
	@CsvSource({ "sends a receipt, send a receipt", "applies the fix, apply the fix",
			"pushes the job, push the job", "watches the queue, watch the queue",
			"fixes the order, fix the order", "passes it on, pass it on", "goes on, go on",
			"is told, be told", "has the card, have the card", "does it, do it",
			"buzzes, buzz", "process the order, process the order", "Logs it, Log it",
			"shows a confirmation and emails it, show a confirmation and email it",
			"shows prices and taxes, show prices and taxes",
			// #609: every " and ", not only the first, and past a noun after "and"
			"records the order and shows a confirmation and emails it, record the order and show a confirmation and email it",
			"checks the email and password and shows the account page, check the email and password and show the account page" })
	void afterShallAnActionIsInItsBaseForm(String written, String base) throws Exception {
		String md = render(resource(FIXTURE).replace("<name>charges the card</name>",
				"<name>" + written + "</name>"));
		assertTrue(md.contains("THE SYSTEM SHALL " + base + ".\n"), md);
	}

	@Test
	void aRequirementWithNoKeysStillReads() throws Exception {
		String md = render(resource(FIXTURE).replaceAll(" key=\"[A-Z]{2}-[0-9A-Z]{6}\"", ""));
		assertTrue(md.contains("### Check out\n"), md);
		assertTrue(md.contains("From Pay for the cart:\n"), md);
	}

	@Test
	void aDanglingScenarioReferenceStopsTheTransformAndNamesIt() throws Exception {
		String dangling = resource(FIXTURE).replace("<scenarioRef>SCN_8</scenarioRef>",
				"<scenarioRef>SCN_99</scenarioRef>");
		List<String> messages = new ArrayList<>();
		assertThrows(TransformerException.class, () -> render(dangling, messages));
		assertTrue(messages.stream().anyMatch(m -> m.equals(
				"The report references scenario SCN_99, which is not in the project.")),
				messages.toString());
	}

	@Test
	void theGeneratorDeclaresMarkdown() throws Exception {
		Transformer transformer = factory(new ArrayList<>()).newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.REQUIREMENTS_EARS.text())));
		assertEquals("text", transformer.getOutputProperty(OutputKeys.METHOD));
		assertEquals("text/markdown", transformer.getOutputProperty(OutputKeys.MEDIA_TYPE));
	}

	private static String render(String xml) throws Exception {
		return render(xml, new ArrayList<>());
	}

	private static String render(String xml, List<String> messages) throws Exception {
		TransformerFactory factory = factory(messages);
		Transformer transformer = factory.newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.REQUIREMENTS_EARS.text())));
		transformer.setErrorListener(factory.getErrorListener());
		transformer.setParameter("projectVersion", "abc123def456");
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

	private static String resource(String path) throws IOException {
		try (InputStream in = Project2RequirementsXsltTest.class.getClassLoader().getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException(path + " is not on the test classpath");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}
}
