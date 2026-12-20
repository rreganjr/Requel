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
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.ErrorListener;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerException;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.stream.StreamResult;
import javax.xml.transform.stream.StreamSource;

import org.junit.jupiter.api.Test;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

/**
 * Issue #512: the bundled ReqIF generator over an export-shaped fixture, with the JDK's XSLTC as
 * GenerateReportCommandImpl uses it, and every output validated against the ReqIF 1.2 schema.
 */
public class Project2ReqifXsltTest {

	private static final String REQIF = "http://www.omg.org/spec/ReqIF/20110401/reqif.xsd";
	private static final String XHTML = "http://www.w3.org/1999/xhtml";
	private static final String FIXTURE = "emit/reqif-fixture.xml";
	private static final String GOLDEN = "emit/reqif-fixture.golden.reqif";
	private static final String NOW = "2026-12-01T00:00:00Z";

	@Test
	void theFileMatchesTheGoldenFile() throws Exception {
		assertEquals(resource(GOLDEN), render(resource(FIXTURE), NOW));
	}

	@Test
	void theFileValidatesAgainstTheReqifSchema() throws Exception {
		ReqifSchema.validate(render(resource(FIXTURE), NOW));
	}

	@Test
	void everyEntityIsASpecObjectIdentifiedByItsKey() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		Set<String> keys = new TreeSet<>();
		for (Element object : elements(reqif, "SPEC-OBJECT")) {
			String id = object.getAttribute("IDENTIFIER");
			if (!id.startsWith("RQ-CH-")) {
				keys.add(id);
				assertEquals(id, value(object, "ReqIF.ForeignID"), "the ForeignID is the key");
			}
		}
		assertEquals(new TreeSet<>(List.of("GO-000002", "GO-000009", "AC-000003", "AC-000004",
				"ST-000020", "UC-000005", "UC-000015", "SC-000006", "SC-000007", "SC-000008",
				"SC-000009", "SC-000012", "SC-000013", "SC-000014", "SP-000001", "SP-000002",
				"SP-000003", "SP-000010", "SP-000016", "SP-000018", "SP-000019", "GT-000030",
				"GT-000031")), keys);
	}

	@Test
	void everyRelationKindIsThere() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		Set<String> kinds = new TreeSet<>();
		for (Element relation : elements(reqif, "SPEC-RELATION")) {
			kinds.add(text(relation, "SPEC-RELATION-TYPE-REF"));
		}
		assertEquals(new TreeSet<>(List.of("RQ-RT-SUPPORTS", "RQ-RT-DEPENDS-ON", "RQ-RT-ACTOR-GOAL",
				"RQ-RT-STORY-GOAL", "RQ-RT-STORY-PRIMARY-ACTOR", "RQ-RT-STORY-ACTOR",
				"RQ-RT-USECASE-GOAL", "RQ-RT-USECASE-PRIMARY-ACTOR", "RQ-RT-USECASE-ACTOR",
				"RQ-RT-USECASE-STORY", "RQ-RT-USECASE-SCENARIO", "RQ-RT-SCENARIO-STEP",
				"RQ-RT-TERM-CANONICAL")), kinds);
		Set<String> declared = new TreeSet<>();
		for (Element type : elements(reqif, "SPEC-RELATION-TYPE")) {
			declared.add(type.getAttribute("IDENTIFIER"));
		}
		assertEquals(kinds, declared, "a relation type is declared only when it is used");
	}

	@Test
	void everyReferenceResolves() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		Set<String> identifiers = new HashSet<>();
		NodeList all = reqif.getElementsByTagNameNS(REQIF, "*");
		for (int i = 0; i < all.getLength(); i++) {
			Element e = (Element) all.item(i);
			if (e.hasAttribute("IDENTIFIER")) {
				assertTrue(identifiers.add(e.getAttribute("IDENTIFIER")),
						"duplicate IDENTIFIER " + e.getAttribute("IDENTIFIER"));
			}
		}
		for (int i = 0; i < all.getLength(); i++) {
			Element e = (Element) all.item(i);
			if (e.getLocalName().endsWith("-REF")) {
				assertTrue(identifiers.contains(e.getTextContent().trim()),
						e.getLocalName() + " " + e.getTextContent() + " resolves to nothing");
			}
		}
	}

	/** A step shared by two use cases and a step used twice in one scenario each get a node. */
	@Test
	void theTreeNestsScenariosAndSteps() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		List<String> nodes = new ArrayList<>();
		for (Element node : elements(reqif, "SPEC-HIERARCHY")) {
			nodes.add(node.getAttribute("IDENTIFIER"));
		}
		assertTrue(nodes.contains("H-UC-000005-SC-000006-SC-000012.1-SP-000010.1"), nodes.toString());
		assertTrue(nodes.contains("H-UC-000005-SC-000006-SP-000002.4"), nodes.toString());
		assertTrue(nodes.contains("H-UC-000005-SC-000006-SP-000002.5"), nodes.toString());
		assertTrue(nodes.contains("H-UC-000015-SC-000013-SP-000001.1"), nodes.toString());
		assertTrue(nodes.contains("H-RQ-CH-OTHER-SCENARIOS"), "a scenario in no use case is kept");
		assertTrue(nodes.contains("H-SC-000014"), nodes.toString());
	}

	@Test
	void textComesThroughAsXhtmlParagraphs() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		Element goal = object(reqif, "GO-000002");
		NodeList paragraphs = goal.getElementsByTagNameNS(XHTML, "p");
		assertEquals(2, paragraphs.getLength());
		assertEquals("Costs < $5 & no data lost", paragraphs.item(0).getTextContent());
		assertEquals("when a room ends.", paragraphs.item(1).getTextContent());
		assertEquals(0, object(reqif, "GO-000009").getElementsByTagNameNS(XHTML, "div").getLength(),
				"no text, no value");
	}

	@Test
	void tagsAndApprovalAreAttributes() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		Element approved = object(reqif, "GO-000002");
		assertEquals("priority:high release:2.2", value(approved, "Tags"));
		assertEquals("RQ-EV-STATUS-APPROVED", text(approved, "ENUM-VALUE-REF"));
		assertEquals("ron", value(approved, "Approved by"));
		assertEquals("2026-11-20T10:15:00", dateValue(approved));
		Element inReview = object(reqif, "GO-000009");
		assertEquals("RQ-EV-STATUS-INREVIEW", text(inReview, "ENUM-VALUE-REF"));
		assertEquals(null, value(inReview, "Approved by"), "no approver unless approved");
		assertEquals("smoke-test", value(object(reqif, "UC-000005"), "Tags"));
		assertEquals("RQ-EV-STATUS-DRAFT", text(object(reqif, "UC-000005"), "ENUM-VALUE-REF"),
				"no status reads as Draft");
	}

	/** #468: a step's name reads with its role filled in. */
	@Test
	void aStepReadsWithItsActor() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		assertEquals("Viewer confirms in the dialog", value(object(reqif, "SP-000003"), "ReqIF.Name"));
		assertEquals("the system ends the room", value(object(reqif, "SP-000002"), "ReqIF.Name"));
		assertEquals("the primary actor opens the admin console",
				value(object(reqif, "SP-000001"), "ReqIF.Name"));
	}

	/** Two runs differ only in the run time; every identifier is the same. */
	@Test
	void twoRunsDifferOnlyInTheRunTime() throws Exception {
		String first = render(resource(FIXTURE), NOW);
		String second = render(resource(FIXTURE), "2026-12-02T09:30:00Z");
		assertNotEquals(first, second);
		assertEquals(first, second.replace("2026-12-02T09:30:00Z", NOW));
		assertTrue(first.contains("<CREATION-TIME>" + NOW + "</CREATION-TIME>"), first);
	}

	@Test
	void theOutputDoesNotDependOnExportOrder() throws Exception {
		String fixture = resource(FIXTURE);
		String first = between(fixture, "<usecase id=\"UC_15\"", "</usecase>");
		String second = between(fixture, "<usecase id=\"UC_5\"", "</usecase>");
		String reordered = fixture.replace(first, "@@FIRST@@").replace(second, first)
				.replace("@@FIRST@@", second);
		assertNotEquals(fixture, reordered);
		assertEquals(render(fixture, NOW), render(reordered, NOW));
	}

	@Test
	void anExportWithoutKeysStopsTheTransform() throws Exception {
		String noKeys = resource(FIXTURE).replaceAll(" key=\"[A-Z]{2}-[0-9A-Z]{6}\"", "");
		List<String> messages = new ArrayList<>();
		assertThrows(TransformerException.class, () -> render(noKeys, NOW, messages));
		assertTrue(messages.stream().anyMatch(m -> m.contains("Export the project from Requel 2.2 or later")),
				messages.toString());
	}

	@Test
	void aDanglingReferenceStopsTheTransformAndNamesIt() throws Exception {
		String dangling = resource(FIXTURE).replace("<storyRef>STR_20</storyRef>",
				"<storyRef>STR_99</storyRef>");
		List<String> messages = new ArrayList<>();
		assertThrows(TransformerException.class, () -> render(dangling, NOW, messages));
		assertTrue(messages.stream().anyMatch(m -> m.equals(
				"The report references USECASE-STORY target STR_99 of UC_5, which is not in the project.")),
				messages.toString());
	}

	/** Readers that show an enumeration value by OTHER-CONTENT (ReqIFSharp) show its name. */
	@Test
	void anEnumerationValueCarriesItsNameInOtherContent() throws Exception {
		Document reqif = parse(render(resource(FIXTURE), NOW));
		for (Element value : elements(reqif, "ENUM-VALUE")) {
			Element embedded = (Element) value.getElementsByTagNameNS(REQIF, "EMBEDDED-VALUE").item(0);
			assertEquals(value.getAttribute("LONG-NAME"), embedded.getAttribute("OTHER-CONTENT"),
					value.getAttribute("IDENTIFIER"));
		}
	}

	@Test
	void theGeneratorDeclaresReqif() throws Exception {
		Transformer transformer = factory(new ArrayList<>()).newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.REQIF.text())));
		assertEquals("application/reqif+xml", transformer.getOutputProperty(OutputKeys.MEDIA_TYPE));
	}

	// --- helpers -------------------------------------------------------------------------------

	private static List<Element> elements(Document doc, String name) {
		List<Element> found = new ArrayList<>();
		NodeList list = doc.getElementsByTagNameNS(REQIF, name);
		for (int i = 0; i < list.getLength(); i++) {
			found.add((Element) list.item(i));
		}
		return found;
	}

	private static Element object(Document doc, String key) {
		return elements(doc, "SPEC-OBJECT").stream().filter(o -> key.equals(o.getAttribute("IDENTIFIER")))
				.findFirst().orElseThrow(() -> new AssertionError("no spec object " + key));
	}

	private static String text(Element in, String name) {
		NodeList list = in.getElementsByTagNameNS(REQIF, name);
		return list.getLength() == 0 ? null : list.item(0).getTextContent().trim();
	}

	/** A string attribute's value by its definition's LONG-NAME. */
	private static String value(Element object, String longName) {
		Document doc = object.getOwnerDocument();
		for (Element value : childrenNamed(object, "ATTRIBUTE-VALUE-STRING")) {
			String def = text(value, "ATTRIBUTE-DEFINITION-STRING-REF");
			for (Element definition : elements(doc, "ATTRIBUTE-DEFINITION-STRING")) {
				if (definition.getAttribute("IDENTIFIER").equals(def)
						&& longName.equals(definition.getAttribute("LONG-NAME"))) {
					return value.getAttribute("THE-VALUE");
				}
			}
		}
		return null;
	}

	private static String dateValue(Element object) {
		List<Element> dates = childrenNamed(object, "ATTRIBUTE-VALUE-DATE");
		return dates.isEmpty() ? null : dates.get(0).getAttribute("THE-VALUE");
	}

	private static List<Element> childrenNamed(Element object, String name) {
		List<Element> found = new ArrayList<>();
		NodeList list = object.getElementsByTagNameNS(REQIF, name);
		for (int i = 0; i < list.getLength(); i++) {
			found.add((Element) list.item(i));
		}
		return found;
	}

	private static Document parse(String reqif) throws Exception {
		DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
		factory.setNamespaceAware(true);
		factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
		return factory.newDocumentBuilder().parse(new InputSource(new StringReader(reqif)));
	}

	private static String render(String xml, String now) throws Exception {
		return render(xml, now, new ArrayList<>());
	}

	private static String render(String xml, String now, List<String> messages) throws Exception {
		TransformerFactory factory = factory(messages);
		Transformer transformer = factory.newTransformer(new StreamSource(
				new StringReader(BuiltinReportGenerators.REQIF.text())));
		transformer.setErrorListener(factory.getErrorListener());
		transformer.setParameter("projectVersion", "abc123def456");
		transformer.setParameter("generatedAt", now);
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
		try (InputStream in = Project2ReqifXsltTest.class.getClassLoader().getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException(path + " is not on the test classpath");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}
}
