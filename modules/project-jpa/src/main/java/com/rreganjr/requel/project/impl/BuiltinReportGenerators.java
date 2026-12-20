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

package com.rreganjr.requel.project.impl;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;

/**
 * Issue #275: the report generators Requel bundles. A generator whose
 * {@link com.rreganjr.requel.project.ReportGenerator#getBuiltinKey() builtin key} names one of
 * these renders the bundled resource, not its stored copy, so an updated bundle reaches every
 * project. Every new project gets one of each.
 */
public final class BuiltinReportGenerators {

	/** One bundled generator: its key, the name a project shows, and its classpath resource. */
	public record Builtin(String key, String name, String resourcePath) {

		/** @return the bundled template text, UTF-8. */
		public String text() {
			ClassLoader loader = BuiltinReportGenerators.class.getClassLoader();
			try (InputStream in = loader.getResourceAsStream(resourcePath)) {
				if (in == null) {
					throw new IllegalStateException("bundled report generator " + key
							+ " is missing its resource " + resourcePath);
				}
				return new String(in.readAllBytes(), StandardCharsets.UTF_8);
			} catch (IOException e) {
				throw new IllegalStateException("bundled report generator " + key
						+ " could not be read from " + resourcePath, e);
			}
		}
	}

	public static final Builtin PROJECT_HTML = new Builtin("project-html", "HTML Specification",
			"xslt/project2html.xslt");
	public static final Builtin TICKET_MARKDOWN = new Builtin("ticket-markdown",
			"Ticket (Markdown)", "xslt/project2ticket-md.xslt");
	/** #496: the project as a Gherkin feature file. */
	public static final Builtin GHERKIN = new Builtin("gherkin", "Gherkin Features",
			"xslt/project2gherkin.xslt");

	/** #512: the project as a ReqIF 1.2 file, for DOORS, Polarion, codebeamer and the like. */
	public static final Builtin REQIF = new Builtin("reqif", "ReqIF", "xslt/project2reqif.xslt");

	/** #578: the project as a requirements.md, user stories with EARS acceptance criteria. */
	public static final Builtin REQUIREMENTS_EARS = new Builtin("requirements-ears",
			"Requirements (EARS)", "xslt/project2requirements-md.xslt");

	/** #579: the project as an AGENTS.md, the context every coding-agent session should have. */
	public static final Builtin AGENTS_MD = new Builtin("agents-md", "AGENTS",
			"xslt/project2agents-md.xslt");

	/** #585: the solution model as a Structurizr DSL workspace (C4 model as code). */
	public static final Builtin STRUCTURIZR_DSL = new Builtin("structurizr-dsl", "Structurizr DSL",
			"xslt/project2structurizr-dsl.xslt");

	/**
	 * #588: the solution model as a design.md: C4 views, containers and what they realize. Named
	 * design, so a run downloads as design.md, the name Kiro and Spec Kit read.
	 */
	public static final Builtin DESIGN_MD = new Builtin("design-md", "design",
			"xslt/project2design-md.xslt");

	/** #588: a tasks.md, one task per use case per container, in dependency order; downloads as tasks.md. */
	public static final Builtin TASKS_MD = new Builtin("tasks-md", "tasks",
			"xslt/project2tasks-md.xslt");

	/** In creation order. */
	public static final List<Builtin> ALL = List.of(PROJECT_HTML, TICKET_MARKDOWN, GHERKIN, REQIF,
			REQUIREMENTS_EARS, AGENTS_MD, STRUCTURIZR_DSL, DESIGN_MD, TASKS_MD);

	private BuiltinReportGenerators() {
	}

	public static Optional<Builtin> forKey(String key) {
		if (key == null) {
			return Optional.empty();
		}
		return ALL.stream().filter(b -> b.key().equals(key)).findFirst();
	}
}
