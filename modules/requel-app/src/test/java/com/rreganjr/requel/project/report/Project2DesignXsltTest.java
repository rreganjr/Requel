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

import java.util.List;

import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

/**
 * Issue #588: the bundled Design generator over the #383 spike's model, with the JDK's XSLTC as
 * GenerateReportCommandImpl uses it. The format contract is doc/guides/emit-design-format.md.
 */
public class Project2DesignXsltTest {

	private static final String FIXTURE = "emit/design-fixture.xml";
	private static final String CASES = "emit/design-cases.xml";
	private static final String GOLDEN = "emit/design-fixture.golden.md";

	private static String render(String xml) throws Exception {
		return XsltTestSupport.render(BuiltinReportGenerators.DESIGN_MD, xml);
	}

	private static String fixture() throws Exception {
		return XsltTestSupport.resource(FIXTURE);
	}

	@Test
	void theDocumentMatchesTheGoldenFile() throws Exception {
		assertEquals(XsltTestSupport.resource(GOLDEN), render(fixture()));
		assertEquals(render(fixture()), render(fixture()), "the same bytes twice");
	}

	@Test
	void theSectionsComeInOrder() throws Exception {
		List<String> headings = render(fixture()).lines().filter(l -> l.startsWith("#")).toList();
		assertThat(headings).containsExactly("# Design: Requel", "## SE-000001 Requel",
				"### System context", "### Containers", "#### SE-000004 API",
				"#### SE-000005 Automated Assistant", "#### SE-000006 Database",
				"#### SE-000003 Web application", "## External systems", "## Constraints");
	}

	@Test
	void theContextViewFoldsContainersIntoTheirSystem() throws Exception {
		String context = mermaid(render(fixture()), 0);
		assertThat(context).contains("act_3 -. \"Creates projects and requirements, discusses issues,"
				+ " logs in<br/>[HTTPS]\" .-> sel_1\n", "sel_1 -. \"Sends account and change"
				+ " notifications<br/>[SMTP]\" .-> sel_2\n", "sel_2 -. \"Delivers notifications to\" .-> act_3\n")
				.doesNotContain("sel_3", "sel_4", "sel_6", "Calls");
	}

	@Test
	void theContainerViewDrawsTheBoundaryAndEveryCall() throws Exception {
		String containers = mermaid(render(fixture()), 1);
		assertThat(containers).contains("  subgraph sel_1 [\"Requel\"]\n", "  end\n",
				"    sel_6[(\"<b>Database</b><br/>[Container: MySQL]<br/>Projects, requirements,"
						+ " annotations and users.\")]\n",
				"  act_3([\"<b>Project User</b><br/>[Person]<br/>",
				"  sel_2[\"<b>Email</b><br/>[Software System]<br/>Delivers account and change"
						+ " notifications.\"]:::external\n",
				"  sel_3 -. \"Calls<br/>[JSON/HTTPS]\" .-> sel_4\n",
				"  sel_4 -. \"Runs after each change\" .-> sel_5\n");
		assertThat(containers.lines().filter(l -> l.contains(" -. ")).count()).isEqualTo(8);
	}

	@Test
	void aPersonsLabelIsItsFirstSentence() throws Exception {
		assertThat(render(fixture())).contains("[Person]<br/>System administrator users create other"
				+ " users and manage the system level user permissions.\"])")
				.doesNotContain("They do not see projects.\"])");
	}

	@Test
	void eachContainerListsWhatItRealizesAndUses() throws Exception {
		String md = render(fixture());
		assertThat(md).contains("#### SE-000005 Automated Assistant\n\nTechnology: Java, NLP.\n\n"
				+ "Analyzes requirements as they are added and adds issues and notes.\n\nRealizes:\n\n"
				+ "- UC-000001 A user creates a new project\n\nUses:\n\n"
				+ "- SE-000006 Database: Adds issues and notes (JDBC)\n\nUsed by:\n\n"
				+ "- SE-000004 API: Runs after each change\n");
		assertThat(md).doesNotContain("UC-000009", "Easy to Use");
	}

	@Test
	void labelsEscapeQuotesAndAngleBracketsAndFallBackToUseCaseNames() throws Exception {
		String md = render(XsltTestSupport.resource(CASES));
		assertThat(md).contains("sel_2[\"<b>The #quot;store#quot; front</b><br/>[Container: React]\"]",
				"sel_6[(\"<b>Ledger</b><br/>[Container: PostgreSQL]<br/>Every order #lt;and payment.\")]",
				"sel_7 -. \"Check out; Close the day\" .-> sel_6\n",
				"- SE-000002 The \"store\" front: Submits the cart (gRPC)\n");
	}

	@Test
	void aComponentsRelationshipIsDrawnAtItsContainer() throws Exception {
		String containers = mermaid(render(XsltTestSupport.resource(CASES)), 2);
		assertThat(containers).contains("sel_2 -. \"Submits the cart<br/>[gRPC]\" .-> sel_3\n",
				"sel_3 -. \"Records the order\" .-> sel_6\n").doesNotContain("sel_4", "sel_5");
	}

	@Test
	void aSystemWithNoContainersListsWhatItRealizesItselfAndHasNoContainerView() throws Exception {
		String md = render(XsltTestSupport.resource(CASES));
		assertThat(md).contains("## Nightly\n\n### System context\n\n```mermaid\n")
				.contains("```\n\nRealizes:\n\n- UC-000001 Check out\n- Close the day\n\n## SE-000001 Shop\n");
		assertThat(md.split("### Containers", -1)).hasSize(2);
	}

	@Test
	void aContainerThatRealizesNothingSaysSo() throws Exception {
		String md = render(fixture().replaceAll("(?s)<useCases>.*?</useCases>", ""));
		assertThat(md).contains("#### SE-000004 API\n\nTechnology: Java, Spring Boot.\n\nCommands and"
				+ " queries over the requirements; runs the assistants.\n\nRealizes no use case yet: cite"
				+ " use cases on its relationships.\n");
	}

	@Test
	void withNoModelItSaysSoAndStillListsTheConstraints() throws Exception {
		String md = render(fixture().replaceAll("(?s)<solutionElements>.*</solutionElements>", "")
				.replaceAll("(?s)<relationships>.*</relationships>", ""));
		assertThat(md).contains("No solution model yet: add systems and containers on the Model page.\n")
				.contains("## Constraints\n\n- GO-000009 Secure data access: Only the users a project"
						+ " names can read it.\n")
				.doesNotContain("```mermaid", "## External systems");
	}

	@Test
	void withNoKeysItCitesByName() throws Exception {
		String md = render(fixture().replaceAll(" key=\"[A-Z]{2}-[0-9A-Z]{6}\"", ""));
		assertThat(md).contains("## Requel\n", "#### Database\n", "- A user creates a new project\n",
				"- Secure data access: Only");
	}

	@Test
	void theGeneratorDeclaresMarkdown() throws Exception {
		Transformer transformer = XsltTestSupport.transformer(BuiltinReportGenerators.DESIGN_MD);
		assertEquals("text", transformer.getOutputProperty(OutputKeys.METHOD));
		assertEquals("text/markdown", transformer.getOutputProperty(OutputKeys.MEDIA_TYPE));
	}

	/** The n-th Mermaid block's body. */
	private static String mermaid(String md, int n) {
		return md.split("```mermaid\n")[n + 1].split("```")[0];
	}
}
