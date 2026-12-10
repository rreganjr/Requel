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

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

/**
 * Issue #579: the bundled AGENTS generator over an export-shaped fixture, with the JDK's XSLTC as
 * GenerateReportCommandImpl uses it. The format contract is doc/guides/emit-agents-format.md.
 */
public class Project2AgentsXsltTest {

	private static final String FIXTURE = "emit/agents-fixture.xml";
	private static final String GOLDEN = "emit/agents-fixture.golden.md";

	@Test
	void theDocumentMatchesTheGoldenFile() throws Exception {
		assertEquals(resource(GOLDEN), render(resource(FIXTURE)));
		assertEquals(render(resource(FIXTURE)), render(resource(FIXTURE)), "the same bytes twice");
	}

	@Test
	void theSectionsComeInOrder() throws Exception {
		String md = render(resource(FIXTURE));
		List<String> headings = md.lines().filter(l -> l.startsWith("## ")).toList();
		assertEquals(List.of("## Purpose", "## Actors", "## Rules", "## Glossary",
				"## Citing requirements"), headings);
	}

	@Test
	void eachItemIsOneLineWithItsKey() throws Exception {
		String md = render(resource(FIXTURE));
		assertTrue(md.contains("- AC-000003 Customer: Someone who buys.\n"), "first sentence only: " + md);
		assertTrue(md.contains("- AC-000005 Auditor\n"), "no text, the name alone: " + md);
		assertTrue(md.contains("- **basket**: see cart.\n"), md);
		assertFalse(md.contains("Orders ship fast"), "a goal not tagged constraint is left out");
	}

	@Test
	void theCitingRuleUsesARealKeyAndTheMcpUri() throws Exception {
		String md = render(resource(FIXTURE));
		assertTrue(md.contains("`Implements UC-000006`"), "the first use case's key: " + md);
		assertTrue(md.contains("`requel://projects/Fixture%20Shop/content`"), md);
		String noUseCases = render(resource(FIXTURE).replaceAll("(?s)<usecases>.*</usecases>", ""));
		assertTrue(noUseCases.contains("`Implements GO-000008`"), "else the first goal's: " + noUseCases);
		String noKeys = render(resource(FIXTURE).replaceAll(" key=\"[A-Z]{2}-[0-9A-Z]{6}\"", ""));
		assertTrue(noKeys.contains("`Implements UC-5MW2RA`"), noKeys);
		assertTrue(noKeys.contains("- Customer: Someone who buys.\n"), noKeys);
	}

	@Test
	void emptySectionsSaySo() throws Exception {
		String md = render(resource(FIXTURE)
				.replaceAll("(?s)<description>.*</description>", "")
				.replaceAll("(?s)<actors>.*</actors>", "")
				.replaceAll("(?s)<tags>.*</tags>", "")
				.replaceAll("(?s)<glossary>.*</glossary>", ""));
		assertTrue(md.contains("## Purpose\n\nNo description yet.\n"), md);
		assertTrue(md.contains("## Actors\n\nNo actors yet.\n"), md);
		assertTrue(md.contains("No constraints yet: tag a goal constraint to list it here.\n"), md);
		assertFalse(md.contains("## Glossary"), "no terms, no section");
	}

	@Test
	void aDanglingCanonicalTermStopsTheTransformAndNamesIt() throws Exception {
		String dangling = resource(FIXTURE).replace("canonicalTerm=\"TRM_11\"", "canonicalTerm=\"TRM_99\"");
		List<String> messages = new ArrayList<>();
		assertThrows(TransformerException.class, () -> render(dangling, messages));
		assertTrue(messages.stream().anyMatch(m -> m.equals(
				"The report references term TRM_99, which is not in the project.")), messages.toString());
	}

	@Test
	void theGeneratorDeclaresMarkdown() throws Exception {
		Transformer transformer = factory(new ArrayList<>()).newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.AGENTS_MD.text())));
		assertEquals("text", transformer.getOutputProperty(OutputKeys.METHOD));
		assertEquals("text/markdown", transformer.getOutputProperty(OutputKeys.MEDIA_TYPE));
	}

	private static String render(String xml) throws Exception {
		return render(xml, new ArrayList<>());
	}

	private static String render(String xml, List<String> messages) throws Exception {
		TransformerFactory factory = factory(messages);
		Transformer transformer = factory.newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.AGENTS_MD.text())));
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
		try (InputStream in = Project2AgentsXsltTest.class.getClassLoader().getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException(path + " is not on the test classpath");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}
}
