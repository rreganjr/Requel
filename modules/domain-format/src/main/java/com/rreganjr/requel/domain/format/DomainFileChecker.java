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
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.xml.XMLConstants;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

/**
 * Checks a domain file (#517): against {@code domain.xsd}, then for what the schema can't say,
 * each problem with its line. The server's loader refuses a file with any problem, and
 * {@code requel domain validate} reports them without a server.
 *
 * <p>
 * Beyond the schema:
 * <ul>
 * <li>an option's {@code ref} must name a goal, actor, story, use case, scenario or glossary term
 * in the file; a dangling ref is reported at the ref (the schema reports it at the end of the
 * file), and a ref to a step is refused: a step comes with its scenario; so is a ref to an
 * option's {@code id} (#515);</li>
 * <li>a use case needs a {@code primaryActorRef};</li>
 * <li>a step whose actor role is {@code NAMED} names an actor that each use case reaching its
 * scenario has as its primary actor or lists in its {@code actors} (#609): otherwise a project
 * started from the domain gets an "actor not associated to the use case" issue on the step;</li>
 * <li>a question needs an option (the schema says so too);</li>
 * <li>a question may not raise, further down its own branch, a question with the same text. A
 * follow-on question is written inside the option that raises it, so this is the one loop the
 * format can express, and an interactive Q&amp;A would ask it forever.</li>
 * </ul>
 * What depends on what a server has loaded (another domain's name, the loaded version) is the
 * loader's to check.
 */
public final class DomainFileChecker {

	/** The sections that hold entities, and the entity elements each holds. */
	private static final Map<String, Set<String>> SECTIONS = Map.of(
			"glossary", Set.of("term"),
			"goals", Set.of("goal"),
			"actors", Set.of("actor"),
			"stories", Set.of("story"),
			"scenarios", Set.of("scenario", "step"),
			"usecases", Set.of("usecase"));

	private static final Pattern IDREF = Pattern.compile("cvc-id\\.1:.*'([^']*)'");

	private DomainFileChecker() {
	}

	/** A ref in an option's {@code adds}. */
	private record Ref(String id, int line, String option) {
	}

	/** #609: a use case as read: its primary actor, the scenarios it reaches and the actors it lists. */
	private static final class UseCaseRead {
		final String id;
		String primaryActor;
		final List<String> scenarios = new ArrayList<>();
		final Set<String> actors = new HashSet<>();

		UseCaseRead(String id) {
			this.id = id;
		}
	}

	/** #609: a step with a named actor, and its line. */
	private record NamedStep(String actor, int line) {
	}

	/** A question being read: its line, its text once read, and how many options it has. */
	private static final class Question {
		final int line;
		String text;
		int options;

		Question(int line) {
			this.line = line;
		}
	}

	public static DomainCheck check(byte[] xml) {
		List<DomainProblem> problems = new ArrayList<>();
		if (xml == null || xml.length == 0) {
			problems.add(new DomainProblem(0, "the domain file is empty"));
			return new DomainCheck(null, null, problems);
		}
		List<DomainProblem> schemaProblems = DomainSchema.validate(xml);

		String key = null;
		Integer version = null;
		Map<String, String> entityTypes = new HashMap<>();
		Set<String> optionIds = new HashSet<>();
		List<Ref> refs = new ArrayList<>();
		// #609: what the named-actor check needs.
		Map<String, NamedStep> namedSteps = new HashMap<>();
		Map<String, List<String>> scenarioSteps = new HashMap<>();
		List<UseCaseRead> useCases = new ArrayList<>();
		boolean wellFormed = true;
		try {
			XMLStreamReader reader = newFactory().createXMLStreamReader(new ByteArrayInputStream(xml));
			try {
				Deque<String> path = new ArrayDeque<>();
				Deque<Question> questions = new ArrayDeque<>();
				String useCaseName = null;
				int useCaseLine = 0;
				boolean useCaseHasActor = false;
				String optionText = null;
				String entity = null; // the id of the entity element being read (#609)
				String stepRole = null;
				UseCaseRead useCase = null;
				while (reader.hasNext()) {
					int event = reader.next();
					if (event == XMLStreamConstants.START_ELEMENT) {
						String name = reader.getLocalName();
						int line = reader.getLocation().getLineNumber();
						String parent = path.peek();
						if (path.isEmpty() && name.equals("domain")) {
							key = reader.getAttributeValue(null, "key");
							version = parseVersion(reader.getAttributeValue(null, "version"));
						}
						if (parent != null && SECTIONS.containsKey(parent) && path.size() == 2
								&& SECTIONS.get(parent).contains(name)) {
							String id = reader.getAttributeValue(null, "id");
							if (id != null) {
								entityTypes.put(id.trim(), name);
							}
							entity = id == null ? null : id.trim();
							stepRole = name.equals("step") ? reader.getAttributeValue(null, "actorRole") : null;
							if (name.equals("usecase") && entity != null) {
								useCase = new UseCaseRead(entity);
								useCases.add(useCase);
							} else {
								useCase = null;
							}
							if (name.equals("usecase")) {
								useCaseName = id;
								useCaseLine = line;
								useCaseHasActor = false;
							}
						}
						if (name.equals("primaryActorRef") && "usecase".equals(parent)) {
							useCaseHasActor = true;
							String ref = reader.getElementText().trim();
							if (useCase != null) {
								useCase.primaryActor = ref;
							}
							continue;
						}
						// #609: the refs the named-actor check reads.
						if (name.equals("actorRef") && "step".equals(parent) && entity != null
								&& "NAMED".equals(stepRole)) {
							namedSteps.put(entity, new NamedStep(reader.getElementText().trim(), line));
							continue;
						}
						if (name.equals("stepRef") && "steps".equals(parent) && entity != null) {
							scenarioSteps.computeIfAbsent(entity, k -> new ArrayList<>())
									.add(reader.getElementText().trim());
							continue;
						}
						if (name.equals("scenarioRef") && useCase != null
								&& ("usecase".equals(parent) || "additionalScenarios".equals(parent))) {
							useCase.scenarios.add(reader.getElementText().trim());
							continue;
						}
						if (name.equals("actorRef") && "actors".equals(parent) && useCase != null) {
							useCase.actors.add(reader.getElementText().trim());
							continue;
						}
						if (name.equals("question")
								&& ("questions".equals(parent) || "option".equals(parent))) {
							questions.push(new Question(line));
						}
						if (name.equals("option") && "question".equals(parent) && !questions.isEmpty()) {
							questions.peek().options++;
							optionText = null;
							String id = reader.getAttributeValue(null, "id");
							if (id != null) {
								optionIds.add(id.trim()); // #515
							}
						}
						if (name.equals("text") && "question".equals(parent) && !questions.isEmpty()) {
							Question question = questions.peek();
							question.text = reader.getElementText().trim();
							checkRepeated(question, questions, problems);
							continue;
						}
						if (name.equals("text") && "option".equals(parent)) {
							optionText = reader.getElementText().trim();
							continue;
						}
						if (name.equals("ref") && "adds".equals(parent)) {
							String id = reader.getAttributeValue(null, "id");
							if (id != null) {
								refs.add(new Ref(id.trim(), line, optionText));
							}
						}
						path.push(name);
					} else if (event == XMLStreamConstants.END_ELEMENT) {
						String name = path.pop();
						if (name.equals("usecase") && path.size() == 2 && useCaseName != null) {
							if (!useCaseHasActor) {
								problems.add(new DomainProblem(useCaseLine, "the use case '" + useCaseName
										+ "' has no primaryActorRef; a use case needs a primary actor"));
							}
							useCaseName = null;
						}
						if (name.equals("question") && !questions.isEmpty()
								&& ("questions".equals(path.peek()) || "option".equals(path.peek()))) {
							Question question = questions.pop();
							if (question.options == 0) {
								problems.add(new DomainProblem(question.line, "the question \""
										+ question.text + "\" has no options; a question needs at least one"));
							}
						}
					}
				}
			} finally {
				reader.close();
			}
		} catch (XMLStreamException e) {
			wellFormed = false;
		}

		if (wellFormed) {
			checkNamedActors(useCases, scenarioSteps, namedSteps, problems);
		}

		Set<String> danglingIds = new HashSet<>();
		if (wellFormed) {
			for (Ref ref : refs) {
				String type = entityTypes.get(ref.id());
				String option = ref.option() == null ? "an option" : "the option \"" + ref.option() + "\"";
				if (type == null && optionIds.contains(ref.id())) {
					problems.add(new DomainProblem(ref.line(), option + " adds the option '" + ref.id()
							+ "'; an option adds entities, and the questions written inside it follow on"));
				} else if (type == null) {
					danglingIds.add(ref.id());
					problems.add(new DomainProblem(ref.line(), option + " adds '" + ref.id()
							+ "', which no goal, actor, story, use case, scenario or glossary term in the file has"));
				} else if (type.equals("step")) {
					problems.add(new DomainProblem(ref.line(), option + " adds the step '" + ref.id()
							+ "'; add its scenario instead, which brings its steps"));
				}
			}
		}
		for (DomainProblem problem : schemaProblems) {
			Matcher m = IDREF.matcher(problem.message());
			if (m.find() && danglingIds.contains(m.group(1))) {
				continue; // reported at the ref
			}
			problems.add(problem);
		}
		problems.sort(Comparator.comparingInt(DomainProblem::line));
		return new DomainCheck(key, version, problems);
	}

	/**
	 * #609: each step with a named actor, in a scenario a use case reaches, needs that actor to be
	 * the use case's primary actor or one of its actors. Reported once per step and use case, at
	 * the step.
	 */
	private static void checkNamedActors(List<UseCaseRead> useCases, Map<String, List<String>> scenarioSteps,
			Map<String, NamedStep> namedSteps, List<DomainProblem> problems) {
		for (UseCaseRead useCase : useCases) {
			Set<String> reported = new HashSet<>();
			for (String scenario : useCase.scenarios) {
				for (String stepId : scenarioSteps.getOrDefault(scenario, List.of())) {
					NamedStep step = namedSteps.get(stepId);
					if (step == null || step.actor().equals(useCase.primaryActor)
							|| useCase.actors.contains(step.actor()) || !reported.add(stepId)) {
						continue;
					}
					problems.add(new DomainProblem(step.line(), "the step '" + stepId + "' names the actor '"
							+ step.actor() + "', which the use case '" + useCase.id + "' (it reaches the scenario '"
							+ scenario + "') neither has as its primary actor nor lists in its actors; add it to"
							+ " the use case's actors"));
				}
			}
		}
	}

	/** A question whose text an enclosing question on its branch already asked. */
	private static void checkRepeated(Question question, Deque<Question> questions,
			List<DomainProblem> problems) {
		String text = normalize(question.text);
		boolean first = true;
		for (Question ancestor : questions) {
			if (first) {
				first = false; // the question itself
				continue;
			}
			if (ancestor.text != null && normalize(ancestor.text).equals(text)) {
				problems.add(new DomainProblem(question.line, "the question \"" + question.text
						+ "\" is raised again further down its own branch (first asked on line "
						+ ancestor.line + "): a follow-on cycle"));
				return;
			}
		}
	}

	private static String normalize(String text) {
		return text == null ? "" : text.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
	}

	private static Integer parseVersion(String value) {
		if (value == null) {
			return null;
		}
		try {
			return Integer.valueOf(value.trim());
		} catch (NumberFormatException e) {
			return null;
		}
	}

	private static XMLInputFactory newFactory() {
		XMLInputFactory factory = XMLInputFactory.newFactory();
		factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
		factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
		try {
			factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
		} catch (IllegalArgumentException e) {
			// not every StAX implementation has it; DTDs are off anyway
		}
		return factory;
	}
}
