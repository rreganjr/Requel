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
package com.rreganjr.requel.project;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;

import javax.xml.parsers.DocumentBuilderFactory;

import org.w3c.dom.Attr;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

/**
 * #610: a project export with what a restore can't keep taken out, so two of them can be compared:
 * the ids (replaced by the key, or for what has none by its words), revisions, the order of the
 * rows, and a few dates. One line per element, by section.
 */
final class NormalizedExport {

	private static final Set<String> DROPPED = Set.of("id", "revision", "schemaLocation", "staleOn");
	private static final Set<String> WHO_AND_WHEN = Set.of("createdBy", "dateCreated");
	/** They have no key or id to find the new row by. */
	private static final Set<String> NEW_DATE = Set.of("argument", "goalRelation", "team");

	private final Map<String, String> names = new HashMap<>();
	private final Map<String, List<String>> sections = new TreeMap<>();
	private final boolean whoAndWhen;

	private NormalizedExport(boolean whoAndWhen) {
		this.whoAndWhen = whoAndWhen;
	}

	/** @param whoAndWhen whether to compare who created each row and when, which an import resets */
	static Map<String, List<String>> of(byte[] xml, boolean whoAndWhen) throws Exception {
		NormalizedExport export = new NormalizedExport(whoAndWhen);
		DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
		factory.setNamespaceAware(true);
		Element project = factory.newDocumentBuilder().parse(new ByteArrayInputStream(xml))
				.getDocumentElement();
		export.name(project);
		for (Element section : children(project)) {
			List<String> lines = new ArrayList<>();
			if (children(section).isEmpty()) {
				lines.add(export.line(section));
			}
			for (Element row : children(section)) {
				lines.add(export.line(row));
			}
			Collections.sort(lines);
			if (!(lines.size() == 1 && lines.get(0).equals("<" + section.getLocalName() + ">"))) {
				export.sections.computeIfAbsent(section.getLocalName(), s -> new ArrayList<>())
						.addAll(lines);
			}
		}
		return export.sections;
	}

	/** What each id stands for: the key, else the element and its words. */
	private void name(Element element) {
		if (element.hasAttribute("id")) {
			String words = element.hasAttribute("key") ? element.getAttribute("key")
					: children(element).stream()
							.filter(c -> Set.of("name", "text", "username").contains(c.getLocalName()))
							.map(Element::getTextContent).collect(Collectors.joining("|"));
			names.put(element.getAttribute("id"), element.getLocalName() + "{" + words + "}");
		}
		children(element).forEach(this::name);
	}

	private String line(Element element) {
		StringBuilder line = new StringBuilder("<").append(element.getLocalName());
		List<String> attributes = new ArrayList<>();
		for (int i = 0; i < element.getAttributes().getLength(); i++) {
			Attr attribute = (Attr) element.getAttributes().item(i);
			String name = attribute.getLocalName() == null ? attribute.getName()
					: attribute.getLocalName();
			boolean kept = !DROPPED.contains(name) && (whoAndWhen || !WHO_AND_WHEN.contains(name))
					&& !("dateCreated".equals(name) && NEW_DATE.contains(element.getLocalName()))
					&& !("createdBy".equals(name) && "team".equals(element.getLocalName()));
			if (kept && !attribute.getName().startsWith("xmlns")) {
				attributes.add(" " + name + "=" + Arrays.stream(attribute.getValue().split(" "))
						.map(v -> names.getOrDefault(v, v)).collect(Collectors.joining(" ")));
			}
		}
		Collections.sort(attributes);
		attributes.forEach(line::append);
		line.append(">");
		List<Element> children = children(element);
		if (children.isEmpty()) {
			String text = element.getTextContent().trim();
			return line.append(names.getOrDefault(text, text)).toString();
		}
		List<String> lines = new ArrayList<>(children.stream()
				.filter(c -> !(children(c).isEmpty() && c.getTextContent().isBlank()
						&& c.getAttributes().getLength() == 0))
				.map(this::line).toList());
		if (!"steps".equals(element.getLocalName())) {
			Collections.sort(lines);
		}
		lines.forEach(line::append);
		return line.toString();
	}

	private static List<Element> children(Element parent) {
		List<Element> children = new ArrayList<>();
		for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
			if (node instanceof Element element) {
				children.add(element);
			}
		}
		return children;
	}
}
