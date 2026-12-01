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

import java.io.StringReader;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;

import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;

import com.rreganjr.requel.project.ReportGenerator;

/**
 * Issue #496: the parameters a caller may set on a report run. A generator's parameters are its
 * top-level {@code xsl:param} declarations, except the ones Requel sets: {@value #PROJECT_VERSION}
 * and (#512) {@value #GENERATED_AT}.
 * A run's parameters must be ones the generator declares, given once each, at most
 * {@value #MAX_PARAMETERS} of them, each value at most {@value #MAX_VALUE_LENGTH} characters.
 */
public final class ReportParameters {

	/** Set by Requel on every run (#275); a caller can't set it. */
	public static final String PROJECT_VERSION = "projectVersion";
	/** #512: when the run started, ISO-8601 UTC to the second; set by Requel on every run. */
	public static final String GENERATED_AT = "generatedAt";
	/** The parameters Requel sets on every run, which a caller can't. */
	public static final java.util.Set<String> RESERVED = java.util.Set.of(PROJECT_VERSION, GENERATED_AT);
	public static final int MAX_PARAMETERS = 16;
	public static final int MAX_VALUE_LENGTH = 200;

	private static final String XSL = "http://www.w3.org/1999/XSL/Transform";
	private static final Pattern NAME = Pattern.compile("[A-Za-z_][A-Za-z0-9._-]{0,63}");
	private static final int CACHE_LIMIT = 64;
	private static final Map<String, List<String>> DECLARED = new ConcurrentHashMap<>();

	private ReportParameters() {
	}

	/** The template a generator renders: the bundled one for a built-in, otherwise its own text. */
	public static String templateText(ReportGenerator generator) {
		return BuiltinReportGenerators.forKey(generator.getBuiltinKey())
				.map(BuiltinReportGenerators.Builtin::text)
				.orElseGet(() -> generator.getText() == null ? "" : generator.getText());
	}

	/** The parameters a caller may set on this generator, in declaration order. */
	public static List<String> declared(ReportGenerator generator) {
		return declared(templateText(generator));
	}

	/**
	 * The top-level {@code xsl:param} names of a template, the {@link #RESERVED} ones left out. A
	 * template that doesn't parse declares none: running it reports what is wrong with it.
	 */
	public static List<String> declared(String template) {
		if (template == null || template.isBlank()) {
			return List.of();
		}
		List<String> known = DECLARED.get(template);
		if (known != null) {
			return known;
		}
		List<String> names = parse(template);
		if (DECLARED.size() >= CACHE_LIMIT) {
			DECLARED.clear();
		}
		DECLARED.put(template, names);
		return names;
	}

	/**
	 * The run's parameters, checked against what the generator declares.
	 *
	 * @param given each parameter name with every value given for it, as a query string has them
	 * @return name to value, in the order given
	 * @throws IllegalArgumentException naming the first parameter that is not allowed
	 */
	public static Map<String, String> check(ReportGenerator generator, Map<String, List<String>> given) {
		Map<String, String> checked = new LinkedHashMap<>();
		if (given == null || given.isEmpty()) {
			return checked;
		}
		if (given.size() > MAX_PARAMETERS) {
			throw new IllegalArgumentException("A report run takes at most " + MAX_PARAMETERS
					+ " parameters; " + given.size() + " were given.");
		}
		List<String> declared = declared(generator);
		for (Map.Entry<String, List<String>> entry : given.entrySet()) {
			String name = entry.getKey();
			List<String> values = entry.getValue() == null ? List.of() : entry.getValue();
			if (name == null || !NAME.matcher(name).matches()) {
				throw new IllegalArgumentException("\"" + name + "\" is not a report parameter name.");
			}
			if (RESERVED.contains(name)) {
				throw new IllegalArgumentException(name + " is set by Requel and can't be given.");
			}
			if (!declared.contains(name)) {
				throw new IllegalArgumentException("The report " + generator.getName()
						+ " has no parameter " + name + (declared.isEmpty() ? "; it takes none."
								: "; it takes " + String.join(", ", declared) + "."));
			}
			if (values.size() != 1) {
				throw new IllegalArgumentException("The parameter " + name
						+ " must be given once.");
			}
			String value = values.get(0) == null ? "" : values.get(0);
			if (value.length() > MAX_VALUE_LENGTH) {
				throw new IllegalArgumentException("The parameter " + name + " is "
						+ value.length() + " characters; the most is " + MAX_VALUE_LENGTH + ".");
			}
			checked.put(name, value);
		}
		return checked;
	}

	private static List<String> parse(String template) {
		try {
			DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
			factory.setNamespaceAware(true);
			factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
			factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			factory.setExpandEntityReferences(false);
			Element root = factory.newDocumentBuilder()
					.parse(new InputSource(new StringReader(template))).getDocumentElement();
			List<String> names = new ArrayList<>();
			for (Node child = root.getFirstChild(); child != null; child = child.getNextSibling()) {
				if (child instanceof Element element && XSL.equals(element.getNamespaceURI())
						&& "param".equals(element.getLocalName())) {
					String name = element.getAttribute("name");
					if (!name.isEmpty() && !RESERVED.contains(name) && !names.contains(name)) {
						names.add(name);
					}
				}
			}
			return Collections.unmodifiableList(names);
		} catch (Exception unreadable) {
			return List.of();
		}
	}
}
