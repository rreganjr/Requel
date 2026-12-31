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
package com.rreganjr.requel.project.impl.domain;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;

import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.utils.jaxb.imports.SecureXml;

/**
 * The parts of a domain file (#514) the entity importers don't read: the domain's key, version,
 * name and description, and its question tree. Read after the file has passed
 * {@code domain.xsd}, so the structure is as the schema says.
 */
final class DomainFile {

	static final String NS = "http://www.rreganjr.com/requel";

	/**
	 * A question as written: its id (#646, null when it has none), severity, text and options; or, for
	 * one answered in writing (#647), openText and what the answer fills (null for nothing).
	 */
	record QuestionDraft(String id, String severity, String text, List<OptionDraft> options, boolean openText,
			String fills) {
	}

	/**
	 * An option as written: its id (#515, null when it has none), its text, the ids it adds, and the
	 * questions it raises.
	 */
	record OptionDraft(String id, String text, List<String> adds, List<QuestionDraft> questions) {
	}

	private final String key;
	private final int version;
	private final String name;
	private final String description;
	private final List<QuestionDraft> questions;

	private DomainFile(String key, int version, String name, String description,
			List<QuestionDraft> questions) {
		this.key = key;
		this.version = version;
		this.name = name;
		this.description = description;
		this.questions = questions;
	}

	String key() {
		return key;
	}

	int version() {
		return version;
	}

	String name() {
		return name;
	}

	String description() {
		return description;
	}

	List<QuestionDraft> questions() {
		return questions;
	}

	static DomainFile read(byte[] xml) {
		try {
			XMLStreamReader reader = SecureXml.createStreamReader(new ByteArrayInputStream(xml));
			try {
				while (reader.getEventType() != XMLStreamConstants.START_ELEMENT) {
					reader.next();
				}
				String key = reader.getAttributeValue(null, "key");
				int version = Integer.parseInt(reader.getAttributeValue(null, "version").trim());
				String name = null;
				String description = null;
				List<QuestionDraft> questions = new ArrayList<>();
				while (reader.hasNext()) {
					int event = reader.next();
					if (event == XMLStreamConstants.END_ELEMENT && reader.getLocalName().equals("domain")) {
						break;
					}
					if (event != XMLStreamConstants.START_ELEMENT) {
						continue;
					}
					switch (reader.getLocalName()) {
					case "name" -> name = reader.getElementText().trim();
					case "description" -> description = reader.getElementText().trim();
					case "questions" -> questions = readQuestions(reader, "questions");
					default -> skip(reader);
					}
				}
				return new DomainFile(key, version, name, description, questions);
			} finally {
				reader.close();
			}
		} catch (XMLStreamException | RuntimeException e) {
			if (e instanceof ImportException importException) {
				throw importException;
			}
			throw new ImportException("Failed to read the domain file", e);
		}
	}

	/** The question elements directly inside the current element, up to its end. */
	private static List<QuestionDraft> readQuestions(XMLStreamReader reader, String until)
			throws XMLStreamException {
		List<QuestionDraft> questions = new ArrayList<>();
		while (reader.hasNext()) {
			int event = reader.next();
			if (event == XMLStreamConstants.END_ELEMENT && reader.getLocalName().equals(until)) {
				break;
			}
			if (event == XMLStreamConstants.START_ELEMENT && reader.getLocalName().equals("question")) {
				questions.add(readQuestion(reader));
			}
		}
		return questions;
	}

	private static QuestionDraft readQuestion(XMLStreamReader reader) throws XMLStreamException {
		String id = reader.getAttributeValue(null, "id");
		id = id == null || id.isBlank() ? null : id.trim();
		String severity = reader.getAttributeValue(null, "severity");
		String text = null;
		List<OptionDraft> options = new ArrayList<>();
		boolean openText = false;
		String fills = null;
		while (reader.hasNext()) {
			int event = reader.next();
			if (event == XMLStreamConstants.END_ELEMENT && reader.getLocalName().equals("question")) {
				break;
			}
			if (event != XMLStreamConstants.START_ELEMENT) {
				continue;
			}
			switch (reader.getLocalName()) {
			case "text" -> text = reader.getElementText().trim();
			case "option" -> options.add(readOption(reader));
			case "openText" -> {
				openText = true;
				fills = reader.getAttributeValue(null, "fills");
				skip(reader);
			}
			default -> skip(reader);
			}
		}
		return new QuestionDraft(id, severity, text, options, openText, fills);
	}

	private static OptionDraft readOption(XMLStreamReader reader) throws XMLStreamException {
		String id = reader.getAttributeValue(null, "id");
		id = id == null || id.isBlank() ? null : id.trim();
		String text = null;
		List<String> adds = new ArrayList<>();
		List<QuestionDraft> questions = new ArrayList<>();
		while (reader.hasNext()) {
			int event = reader.next();
			if (event == XMLStreamConstants.END_ELEMENT && reader.getLocalName().equals("option")) {
				break;
			}
			if (event != XMLStreamConstants.START_ELEMENT) {
				continue;
			}
			switch (reader.getLocalName()) {
			case "text" -> text = reader.getElementText().trim();
			case "ref" -> {
				adds.add(reader.getAttributeValue(null, "id").trim());
				skip(reader);
			}
			case "adds" -> {
				// its refs come next
			}
			case "question" -> questions.add(readQuestion(reader));
			default -> skip(reader);
			}
		}
		return new OptionDraft(id, text, adds, questions);
	}

	/** Skips past the end of the element the reader is on the start of. */
	private static void skip(XMLStreamReader reader) throws XMLStreamException {
		int depth = 1;
		while (depth > 0 && reader.hasNext()) {
			int event = reader.next();
			if (event == XMLStreamConstants.START_ELEMENT) {
				depth++;
			} else if (event == XMLStreamConstants.END_ELEMENT) {
				depth--;
			}
		}
	}
}
