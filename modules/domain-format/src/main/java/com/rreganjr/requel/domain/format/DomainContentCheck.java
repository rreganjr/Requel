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
package com.rreganjr.requel.domain.format;

import java.io.ByteArrayInputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

import com.rreganjr.requel.domain.format.DomainContent.Item;
import com.rreganjr.requel.domain.format.DomainContent.Option;
import com.rreganjr.requel.domain.format.DomainContent.Question;
import com.rreganjr.requel.domain.format.DomainContent.Step;

/**
 * #646: checks a domain being edited with {@link DomainFileChecker}, as loading it would, and says
 * which item or question each problem is about and names things as the editor shows them.
 */
public final class DomainContentCheck {

	private static final Pattern QUOTED_ID = Pattern.compile("'([^'\\s]+)'");

	/** What the schema's own messages start with. */
	private static final Pattern SCHEMA = Pattern.compile("^(cvc-|s4s-|src-).*", Pattern.DOTALL);

	private DomainContentCheck() {
	}

	/** The lines an item, a step or a question takes up in the file. */
	private record Lines(int first, int last, String itemId, String questionId) {
	}

	public static List<DomainContentProblem> check(DomainDocument document) {
		byte[] xml = document.toXml();
		DomainCheck check = DomainFileChecker.check(xml);
		DomainContent content = document.content();
		List<DomainContentProblem> actorless = actorlessSteps(content);
		if (check.valid()) {
			return actorless;
		}
		Map<String, String> names = names(content);
		List<Lines> places = places(xml, content);
		List<DomainContentProblem> problems = new ArrayList<>();
		List<DomainContentProblem> schema = new ArrayList<>();
		Set<Lines> explained = new HashSet<>();
		Map<DomainContentProblem, Lines> schemaPlaces = new HashMap<>();
		for (DomainProblem found : check.problems()) {
			Lines place = placeOf(found.line(), places);
			DomainContentProblem problem = new DomainContentProblem(sentence(found.message(), names),
					place == null ? null : place.itemId(), place == null ? null : place.questionId());
			if (SCHEMA.matcher(found.message()).matches()) {
				schema.add(problem);
				schemaPlaces.put(problem, place);
			} else if (!problems.contains(problem)) {
				problems.add(problem);
				explained.add(place);
			}
		}
		// the schema often finds the same thing in the parser's words
		schema.stream().filter(problem -> !explained.contains(schemaPlaces.get(problem))).forEach(problems::add);
		problems.addAll(actorless);
		return problems;
	}

	/** A step said to be done by a named actor, whose actor was deleted. A file may have one; the editor asks. */
	private static List<DomainContentProblem> actorlessSteps(DomainContent content) {
		List<DomainContentProblem> problems = new ArrayList<>();
		for (Item item : content.items()) {
			for (Step step : item.steps()) {
				if ("NAMED".equals(step.role()) && step.actor() == null) {
					problems.add(new DomainContentProblem("The step \"" + step.name() + "\" doesn't say which actor does it.",
							item.id(), null));
				}
			}
		}
		return problems;
	}

	private static String sentence(String message, Map<String, String> names) {
		Matcher ids = QUOTED_ID.matcher(message);
		String named = ids.replaceAll(id -> Matcher.quoteReplacement(names.containsKey(id.group(1))
				? "\"" + names.get(id.group(1)) + "\"" : id.group()));
		named = named.replace("has no primaryActorRef; a use case needs a primary actor", "has no primary actor")
				.replace("is in the base set", "is a starter item").replace("the option \"", "the answer \"")
				.replace("an option of the question", "an answer to the question")
				.replace("has no options; a question needs at least one, or an openText", "has no answers").trim();
		return Character.toUpperCase(named.charAt(0)) + named.substring(1) + (named.endsWith(".") ? "" : ".");
	}

	private static Map<String, String> names(DomainContent content) {
		Map<String, String> names = DomainChanges.names(content);
		for (Item item : content.items()) {
			for (Step step : item.steps()) {
				names.put(step.id(), step.name());
			}
		}
		for (Question question : content.allQuestions()) {
			for (Option option : question.options()) {
				names.put(option.ref(), option.text());
			}
		}
		names.values().removeIf(name -> name == null || name.isEmpty());
		return names;
	}

	/** Each item, step and question's lines, the ones inside another after it. */
	private static List<Lines> places(byte[] xml, DomainContent content) {
		Set<String> items = new HashSet<>();
		Map<String, String> scenarioOfStep = new HashMap<>();
		for (Item item : content.items()) {
			items.add(item.id());
			item.steps().stream().filter(step -> !step.scenario())
					.forEach(step -> scenarioOfStep.putIfAbsent(step.id(), item.id()));
		}
		Set<String> questions = new HashSet<>();
		content.allQuestions().forEach(question -> questions.add(question.id()));
		List<Lines> places = new ArrayList<>();
		try {
			XMLInputFactory factory = XMLInputFactory.newFactory();
			factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
			factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
			XMLStreamReader reader = factory.createXMLStreamReader(new ByteArrayInputStream(xml));
			Deque<Integer> open = new ArrayDeque<>(); // the place each open element has, or -1
			while (reader.hasNext()) {
				int event = reader.next();
				int line = reader.getLocation().getLineNumber();
				if (event == XMLStreamConstants.START_ELEMENT) {
					String id = reader.getAttributeValue(null, "id");
					String item = items.contains(id) ? id : scenarioOfStep.get(id);
					boolean question = "question".equals(reader.getLocalName()) && questions.contains(id);
					boolean ref = "ref".equals(reader.getLocalName());
					if (!ref && (question || item != null)) {
						open.push(places.size());
						places.add(new Lines(line, line, question ? null : item, question ? id : null));
					} else {
						open.push(-1);
					}
				} else if (event == XMLStreamConstants.END_ELEMENT) {
					int place = open.pop();
					if (place >= 0) {
						Lines lines = places.get(place);
						places.set(place, new Lines(lines.first(), line, lines.itemId(), lines.questionId()));
					}
				}
			}
			reader.close();
		} catch (XMLStreamException e) {
			throw new IllegalStateException("The domain file can't be read", e);
		}
		return places;
	}

	private static Lines placeOf(int line, List<Lines> places) {
		Lines innermost = null;
		for (Lines lines : places) {
			if (lines.first() <= line && line <= lines.last()) {
				innermost = lines;
			}
		}
		return innermost;
	}
}
