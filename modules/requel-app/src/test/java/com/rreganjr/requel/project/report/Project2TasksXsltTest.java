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

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.io.StringReader;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;

import org.junit.jupiter.api.Test;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

/**
 * Issue #588: the bundled Tasks generator over the #383 spike's model, with the JDK's XSLTC as
 * GenerateReportCommandImpl uses it. The format contract is doc/guides/emit-design-format.md.
 */
public class Project2TasksXsltTest {

	private static final String NS = "http://www.rreganjr.com/requel";
	private static final String FIXTURE = "emit/design-fixture.xml";
	private static final String CASES = "emit/design-cases.xml";
	private static final String GOLDEN = "emit/tasks-fixture.golden.md";
	private static final Pattern TASK = Pattern.compile("^- \\[ \\] (T\\d{3}) Implement (.+) in (.+)$",
			Pattern.MULTILINE);

	private static String render(String xml) throws Exception {
		return XsltTestSupport.render(BuiltinReportGenerators.TASKS_MD, xml);
	}

	private static String fixture() throws Exception {
		return XsltTestSupport.resource(FIXTURE);
	}

	@Test
	void theDocumentMatchesTheGoldenFile() throws Exception {
		assertEquals(XsltTestSupport.resource(GOLDEN), render(fixture()));
		assertEquals(render(fixture()), render(fixture()), "the same bytes twice");
	}

	/** AC: every task cites a requirement key, and every realized use case appears in a task. */
	@Test
	void everyTaskCitesAKeyAndEveryRealizedUseCaseHasATask() throws Exception {
		String xml = fixture();
		String md = render(xml);
		Map<String, String> keys = useCaseKeys(xml);
		Set<String> tasked = new TreeSet<>();
		Matcher task = TASK.matcher(md);
		int count = 0;
		while (task.find()) {
			count++;
			assertThat(task.group(2)).as(task.group()).matches("UC-[0-9A-Z]{6} .+");
			assertThat(task.group(3)).as(task.group()).matches("SE-[0-9A-Z]{6} .+");
			tasked.add(task.group(2).substring(0, 9));
		}
		Set<String> realized = new TreeSet<>();
		for (String id : realizedUseCases(xml)) {
			realized.add(keys.get(id));
		}
		assertThat(count).isEqualTo(7);
		assertThat(realized).containsExactly("UC-000001", "UC-000002");
		assertThat(tasked).isEqualTo(realized);
	}

	@Test
	void containersComeCalleeFirstAndTasksNameWhatTheyDependOn() throws Exception {
		String md = render(fixture());
		List<String> headings = md.lines().filter(l -> l.startsWith("## ")).toList();
		assertThat(headings).containsExactly("## SE-000006 Database (MySQL)",
				"## SE-000005 Automated Assistant (Java, NLP)", "## SE-000004 API (Java, Spring Boot)",
				"## SE-000003 Web application (Angular)", "## Not in the model yet");
		assertThat(md).contains("- [ ] T004 Implement UC-000001 A user creates a new project in"
				+ " SE-000004 API\n  - Depends on: T001, T003\n", "- [ ] T005 Implement UC-000002 A user"
				+ " logs in to the system in SE-000004 API\n  - Depends on: T002\n")
				.contains("- [ ] T001 Implement UC-000001 A user creates a new project in SE-000006"
						+ " Database\n- [ ] T002");
	}

	@Test
	void aUseCaseNoContainerRealizesIsListedNotTasked() throws Exception {
		String md = render(fixture());
		assertThat(md).endsWith("## Not in the model yet\n\nNo container realizes these use cases"
				+ " yet:\n\n- UC-000009 A user exports a project\n");
		assertThat(md).doesNotContain("Email");
	}

	@Test
	void componentsRollUpSystemsWithoutContainersGetTasksAndExternalOnesNone() throws Exception {
		String md = render(XsltTestSupport.resource(CASES));
		List<String> headings = md.lines().filter(l -> l.startsWith("## ")).toList();
		assertThat(headings).containsExactly("## SE-000006 Ledger (PostgreSQL)", "## Nightly",
				"## SE-000003 Orders (Go)", "## SE-000002 The \"store\" front (React)",
				"## Not in the model yet");
		assertThat(md).contains("- [ ] T004 Implement Close the day in Nightly\n  - Depends on: T002\n",
				"- [ ] T005 Implement UC-000001 Check out in SE-000003 Orders\n  - Depends on: T001\n",
				"- [ ] T006 Implement UC-000001 Check out in SE-000002 The \"store\" front\n"
						+ "  - Depends on: T005\n",
				"- UC-000003 Return an item\n")
				.doesNotContain("Checkout", "Cart", "Bank");
	}

	@Test
	void aCycleFallsBackToNameOrderAndPlacesEveryContainerOnce() throws Exception {
		String cycle = XsltTestSupport.resource(CASES).replace("    </relationships>",
				"        <relationship id=\"REL_9\" from=\"SEL_6\" to=\"SEL_2\">\n"
						+ "            <useCases><useCaseRef>UC_1</useCaseRef></useCases>\n"
						+ "        </relationship>\n    </relationships>");
		String md = render(cycle);
		List<String> headings = md.lines().filter(l -> l.startsWith("## ")).toList();
		assertThat(headings).containsExactly("## SE-000006 Ledger (PostgreSQL)", "## Nightly",
				"## SE-000003 Orders (Go)", "## SE-000002 The \"store\" front (React)",
				"## Not in the model yet");
		assertThat(md).contains("- [ ] T001 Implement UC-000001 Check out in SE-000006 Ledger\n"
				+ "  - Depends on: T006\n");
	}

	@Test
	void withNoModelOrNoCitedUseCasesItSaysSo() throws Exception {
		String noModel = render(fixture().replaceAll("(?s)<solutionElements>.*</solutionElements>", "")
				.replaceAll("(?s)<relationships>.*</relationships>", ""));
		assertThat(noModel).contains("No solution model yet: add systems and containers on the Model page.\n")
				.doesNotContain("- [ ] T001");
		String uncited = render(fixture().replaceAll("(?s)<useCases>.*?</useCases>", ""));
		assertThat(uncited).contains("No tasks yet: cite use cases on the relationships of the"
				+ " containers that build them.\n").contains("- UC-000001 A user creates a new project\n");
	}

	@Test
	void theGeneratorDeclaresMarkdown() throws Exception {
		Transformer transformer = XsltTestSupport.transformer(BuiltinReportGenerators.TASKS_MD);
		assertEquals("text", transformer.getOutputProperty(OutputKeys.METHOD));
		assertEquals("text/markdown", transformer.getOutputProperty(OutputKeys.MEDIA_TYPE));
	}

	// ----------------------------------------------------------------- an independent reading

	private static Document parse(String xml) throws Exception {
		DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
		factory.setNamespaceAware(true);
		return factory.newDocumentBuilder().parse(new InputSource(new StringReader(xml)));
	}

	private static Map<String, String> useCaseKeys(String xml) throws Exception {
		Map<String, String> keys = new HashMap<>();
		NodeList useCases = parse(xml).getElementsByTagNameNS(NS, "usecase");
		for (int i = 0; i < useCases.getLength(); i++) {
			Element useCase = (Element) useCases.item(i);
			keys.put(useCase.getAttribute("id"), useCase.getAttribute("key"));
		}
		return keys;
	}

	/** The use cases cited by a relationship with an end in something the project builds. */
	private static Set<String> realizedUseCases(String xml) throws Exception {
		Document document = parse(xml);
		Map<String, Element> elements = new HashMap<>();
		NodeList all = document.getElementsByTagNameNS(NS, "solutionElement");
		for (int i = 0; i < all.getLength(); i++) {
			Element element = (Element) all.item(i);
			elements.put(element.getAttribute("id"), element);
		}
		Set<String> realized = new TreeSet<>();
		NodeList relationships = document.getElementsByTagNameNS(NS, "relationship");
		for (int i = 0; i < relationships.getLength(); i++) {
			Element relationship = (Element) relationships.item(i);
			if (built(elements.get(relationship.getAttribute("from")))
					|| built(elements.get(relationship.getAttribute("to")))) {
				NodeList refs = relationship.getElementsByTagNameNS(NS, "useCaseRef");
				for (int r = 0; r < refs.getLength(); r++) {
					realized.add(refs.item(r).getTextContent().trim());
				}
			}
		}
		return realized;
	}

	private static boolean built(Element element) {
		for (Node n = element; n instanceof Element e && "solutionElement".equals(e.getLocalName());
				n = n.getParentNode()) {
			if ("true".equals(e.getAttribute("external"))) {
				return false;
			}
		}
		return element != null;
	}
}
