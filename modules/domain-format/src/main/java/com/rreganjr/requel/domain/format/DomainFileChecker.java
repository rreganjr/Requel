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
import java.util.LinkedHashMap;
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
 * <li>an option's {@code ref} must name a goal, actor, story, use case, scenario, glossary term,
 * stakeholder, solution element or relationship in the file; a dangling ref is reported at the ref (the schema reports it at the end of the
 * file), and a ref to a step is refused: a step comes with its scenario; so is a ref to an
 * option's {@code id} (#515);</li>
 * <li>a use case needs a {@code primaryActorRef}, and each scenario it lists, its main one and the others,
 * is a scenario in the file (#720);</li>
 * <li>every entity but a relationship needs a name, and no two of one type share it, whatever its
 * case; steps and scenarios count as one type. A question and an option need text, and their ids fit
 * the column they are kept in (#646): the server couldn't store the file otherwise;</li>
 * <li>an open-text question has an id (#647), since it has no options to be known by;</li>
 * <li>a step whose actor role is {@code NAMED} names an actor that each use case reaching its
 * scenario has as its primary actor or lists in its {@code actors} (#609): otherwise a project
 * started from the domain gets an "actor not associated to the use case" issue on the step;</li>
 * <li>a stakeholder and a solution element need a name, and no two stakeholders share one (#645); an
 * element sits where its kind may, has a name no element beside it has, and is external only when it
 * is a system; an element's and a relationship's technology fits its column;</li>
 * <li>a relationship's {@code from} and {@code to} each name an actor or a solution element in the
 * file, not two actors, an element and itself, or an element and one inside it, and there is one
 * relationship per direction; its {@code useCaseRef}s name use cases (#645);</li>
 * <li>a relationship in the base set needs both its ends in the base set (#645): an end an answer adds
 * may not be in the project when the domain is added;</li>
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
			"usecases", Set.of("usecase"),
			"stakeholders", Set.of("nonuser-stakeholder"), // #645
			"relationships", Set.of("relationship"));

	/** #645: the kinds of solution element, and the kinds each may sit in, as the project's rules have it. */
	private static final Map<String, Set<String>> PARENT_KINDS = Map.of(
			"SYSTEM", Set.of(),
			"CONTAINER", Set.of("SYSTEM"),
			"COMPONENT", Set.of("CONTAINER"),
			"MODULE", Set.of("COMPONENT", "MODULE"));

	/** #646: what each entity element is called, and the ones that can't share a name. */
	private static final Map<String, String> NAMED = Map.of("term", "glossary term", "goal", "goal", "actor",
			"actor", "story", "story", "scenario", "scenario", "step", "step", "usecase", "use case");

	/** #646: the length of the column a question's or an option's id is kept in. */
	private static final int REF_MAX = 100;

	/** #645: the length of the technology columns, which the schema doesn't limit. */
	private static final int TECHNOLOGY_MAX = 255;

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
		final Map<String, Integer> scenarios = new LinkedHashMap<>(); // with their lines
		final Set<String> actors = new HashSet<>();

		UseCaseRead(String id) {
			this.id = id;
		}
	}

	/** #609: a step with a named actor, and its line. */
	private record NamedStep(String actor, int line) {
	}

	/** #645: a solution element as read, and the one it sits in. */
	private static final class ElementRead {
		final String id;
		final String kind;
		final boolean external;
		final int line;
		final ElementRead parent;
		final Set<String> childNames = new HashSet<>();
		String name;

		ElementRead(String id, String kind, boolean external, int line, ElementRead parent) {
			this.id = id;
			this.kind = kind;
			this.external = external;
			this.line = line;
			this.parent = parent;
		}

		String label() {
			return name == null || name.isBlank() ? id : name;
		}

		boolean isInside(ElementRead other) {
			for (ElementRead up = parent; up != null; up = up.parent) {
				if (up == other) {
					return true;
				}
			}
			return false;
		}
	}

	/** #645: a relationship as read. */
	private record RelationshipRead(String id, String from, String to, int line, List<String> useCases) {
		String label() {
			return id == null ? "a relationship" : "the relationship '" + id + "'";
		}
	}

	/** A question being read: its line, its text once read, and how many options it has. */
	private static final class Question {
		final int line;
		String text;
		int options;
		int optionLine;
		boolean optionHasText = true;
		final boolean hasId;
		boolean openText; // #647

		Question(int line, boolean hasId) {
			this.line = line;
			this.hasId = hasId;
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
		Map<String, ElementRead> elements = new HashMap<>(); // #645
		Set<String> systemNames = new HashSet<>();
		Set<String> stakeholderNames = new HashSet<>();
		// #646: each name's element, by table: steps are in the scenarios' one
		Map<String, Map<String, String>> names = new HashMap<>();
		List<RelationshipRead> relationships = new ArrayList<>();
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
				ElementRead element = null; // #645: the innermost solution element being read
				int stakeholderLine = 0;
				String stakeholderId = null;
				boolean stakeholderNamed = false;
				int entityLine = 0; // #646
				boolean entityNamed = false;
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
							entityLine = line;
							entityNamed = false;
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
						if (name.equals("name") && NAMED.containsKey(parent) && path.size() == 3) {
							String entityName = reader.getElementText().trim();
							entityNamed = !entityName.isEmpty();
							String other = !entityNamed ? null : names.computeIfAbsent(parent.equals("step") ? "scenario"
									: parent, k -> new HashMap<>()).putIfAbsent(entityName.toLowerCase(Locale.ROOT), parent);
							if (other != null) {
								problems.add(new DomainProblem(entityLine, "there is already a " + NAMED.get(other)
										+ " named \"" + entityName + "\" in the domain"));
							}
							continue;
						}
						// #645: solution elements nest, so they are read at any depth of their section.
						if (name.equals("solutionElement") && path.contains("solutionElements")) {
							String id = reader.getAttributeValue(null, "id");
							element = new ElementRead(id == null ? "(no id)" : id.trim(),
									reader.getAttributeValue(null, "kind"),
									Set.of("true", "1").contains(String.valueOf(
											reader.getAttributeValue(null, "external")).trim()), line, element);
							if (id != null) {
								entityTypes.put(id.trim(), name);
								elements.put(id.trim(), element);
							}
						}
						if (name.equals("name") && "solutionElement".equals(parent) && element != null) {
							element.name = reader.getElementText().trim();
							continue;
						}
						if (name.equals("nonuser-stakeholder") && "stakeholders".equals(parent)) {
							stakeholderLine = line;
							stakeholderId = reader.getAttributeValue(null, "id");
							stakeholderNamed = false;
						}
						if (name.equals("name") && "nonuser-stakeholder".equals(parent)) {
							String stakeholderName = reader.getElementText().trim();
							stakeholderNamed = !stakeholderName.isEmpty();
							if (stakeholderNamed && !stakeholderNames.add(stakeholderName.toLowerCase(Locale.ROOT))) {
								problems.add(new DomainProblem(stakeholderLine, "there is already a stakeholder named \""
										+ stakeholderName + "\" in the domain"));
							}
							continue;
						}
						if (name.equals("technology") && path.contains("solutionElements") && element != null) {
							checkTechnology(reader.getElementText(), element.line,
									"the solution element \"" + element.label() + "\"", problems);
							continue;
						}
						if (name.equals("technology") && "relationship".equals(parent) && !relationships.isEmpty()) {
							RelationshipRead relationship = relationships.get(relationships.size() - 1);
							checkTechnology(reader.getElementText(), relationship.line(), relationship.label(), problems);
							continue;
						}
						if (name.equals("relationship") && "relationships".equals(parent)) {
							relationships.add(new RelationshipRead(trim(reader.getAttributeValue(null, "id")),
									trim(reader.getAttributeValue(null, "from")),
									trim(reader.getAttributeValue(null, "to")), line, new ArrayList<>()));
						}
						if (name.equals("useCaseRef") && path.contains("relationships") && !relationships.isEmpty()) {
							relationships.get(relationships.size() - 1).useCases().add(reader.getElementText().trim());
							continue;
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
							useCase.scenarios.putIfAbsent(reader.getElementText().trim(), line);
							continue;
						}
						if (name.equals("actorRef") && "actors".equals(parent) && useCase != null) {
							useCase.actors.add(reader.getElementText().trim());
							continue;
						}
						if (name.equals("question")
								&& ("questions".equals(parent) || "option".equals(parent))) {
							String id = reader.getAttributeValue(null, "id");
							questions.push(new Question(line, id != null && !id.isBlank()));
							checkRefLength(id, line, "a question", problems);
						}
						if (name.equals("openText") && "question".equals(parent) && !questions.isEmpty()) {
							questions.peek().openText = true;
						}
						if (name.equals("option") && "question".equals(parent) && !questions.isEmpty()) {
							questions.peek().options++;
							questions.peek().optionLine = line;
							questions.peek().optionHasText = false;
							optionText = null;
							String id = reader.getAttributeValue(null, "id");
							if (id != null) {
								optionIds.add(id.trim()); // #515
								checkRefLength(id, line, "an option", problems);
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
							if (!questions.isEmpty()) {
								questions.peek().optionHasText = !optionText.isEmpty();
							}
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
						if (NAMED.containsKey(name) && path.size() == 2 && !entityNamed
								&& SECTIONS.getOrDefault(path.peek(), Set.of()).contains(name)) {
							problems.add(new DomainProblem(entityLine, "the " + NAMED.get(name)
									+ (entity == null ? "" : " '" + entity + "'") + " has no name"));
						}
						if (name.equals("option") && "question".equals(path.peek()) && !questions.isEmpty()
								&& !questions.peek().optionHasText) {
							problems.add(new DomainProblem(questions.peek().optionLine, "an option of the question \""
									+ questions.peek().text + "\" has no text"));
						}
						if (name.equals("solutionElement") && element != null) {
							checkElement(element, systemNames, problems);
							element = element.parent;
						}
						if (name.equals("nonuser-stakeholder") && !stakeholderNamed) {
							problems.add(new DomainProblem(stakeholderLine, "the stakeholder"
									+ (stakeholderId == null ? "" : " '" + stakeholderId.trim() + "'") + " has no name"));
						}
						if (name.equals("question") && !questions.isEmpty()
								&& ("questions".equals(path.peek()) || "option".equals(path.peek()))) {
							Question question = questions.pop();
							if (question.text == null || question.text.isEmpty()) {
								problems.add(new DomainProblem(question.line, "a question has no text"));
							}
							if (question.openText && !question.hasId) {
								problems.add(new DomainProblem(question.line, "the open-text question \""
										+ question.text + "\" has no id; projects know it by its id"));
							}
							if (question.options == 0 && !question.openText) {
								problems.add(new DomainProblem(question.line, "the question \""
										+ question.text + "\" has no options; a question needs at least one"
										+ ", or an openText"));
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
							+ "', which no goal, actor, story, use case, scenario, glossary term, stakeholder,"
							+ " solution element or relationship in the file has"));
				} else if (type.equals("step")) {
					problems.add(new DomainProblem(ref.line(), option + " adds the step '" + ref.id()
							+ "'; add its scenario instead, which brings its steps"));
				}
			}
			Set<String> bundled = new HashSet<>();
			refs.forEach(ref -> bundled.add(ref.id()));
			checkScenarios(useCases, entityTypes, danglingIds, problems);
			checkRelationships(relationships, entityTypes, elements, bundled, danglingIds, problems);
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
			for (String scenario : useCase.scenarios.keySet()) {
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

	/** #720: what a use case lists as a scenario, as its main one or another, is a scenario in the file. */
	private static void checkScenarios(List<UseCaseRead> useCases, Map<String, String> entityTypes,
			Set<String> danglingIds, List<DomainProblem> problems) {
		for (UseCaseRead useCase : useCases) {
			useCase.scenarios.forEach((scenario, line) -> {
				String type = entityTypes.get(scenario);
				if (type == null) {
					danglingIds.add(scenario);
					problems.add(new DomainProblem(line, "the use case '" + useCase.id + "' lists the scenario '"
							+ scenario + "', which no scenario in the file has"));
				} else if (!type.equals("scenario")) {
					problems.add(new DomainProblem(line, "the use case '" + useCase.id + "' lists the "
							+ NAMED.getOrDefault(type, type) + " '" + scenario + "' as a scenario"));
				}
			});
		}
	}

	/** #645: an element's name, place, siblings and external flag, once it has been read. */
	private static void checkElement(ElementRead element, Set<String> systemNames,
			List<DomainProblem> problems) {
		if (element.name == null || element.name.isBlank()) {
			problems.add(new DomainProblem(element.line, "the solution element '" + element.id + "' has no name"));
		} else if (!(element.parent == null ? systemNames : element.parent.childNames)
				.add(element.name.toLowerCase(Locale.ROOT))) {
			problems.add(new DomainProblem(element.line, "there is already a solution element named \""
					+ element.name + "\" in " + (element.parent == null ? "the domain" : element.parent.label())));
		}
		Set<String> allowed = element.kind == null ? null : PARENT_KINDS.get(element.kind);
		String parentKind = element.parent == null ? null : element.parent.kind;
		if (allowed == null || (element.parent != null && (parentKind == null || !PARENT_KINDS.containsKey(parentKind)))) {
			return; // the schema reports a missing or unknown kind
		}
		if (element.parent == null ? !allowed.isEmpty() : !allowed.contains(parentKind)) {
			problems.add(new DomainProblem(element.line, "the solution element \"" + element.label() + "\" is a "
					+ element.kind + ", which " + (allowed.isEmpty() ? "sits in no other element"
							: "sits in a " + String.join(" or a ", allowed.stream().sorted().toList()))
					+ (element.parent == null ? "" : ", not in \"" + element.parent.label() + "\", a " + parentKind)));
		}
		if (element.external && !element.kind.equals("SYSTEM")) {
			problems.add(new DomainProblem(element.line, "the solution element \"" + element.label() + "\" is a "
					+ element.kind + "; only a SYSTEM can be external"));
		}
	}

	/**
	 * #645: each relationship's ends and use cases, and that one in the base set has its ends there
	 * too: they are the entities no option adds, so an end an option adds isn't.
	 */
	private static void checkRelationships(List<RelationshipRead> relationships, Map<String, String> entityTypes,
			Map<String, ElementRead> elements, Set<String> bundled, Set<String> danglingIds,
			List<DomainProblem> problems) {
		Set<String> directions = new HashSet<>();
		for (RelationshipRead relationship : relationships) {
			String label = relationship.label();
			boolean ends = true;
			for (String end : java.util.Arrays.asList(relationship.from(), relationship.to())) {
				String type = end == null ? null : entityTypes.get(end);
				if (end == null) {
					ends = false; // the schema reports the missing attribute
				} else if (type == null) {
					ends = false;
					danglingIds.add(end);
					problems.add(new DomainProblem(relationship.line(), label + " has the end '" + end
							+ "', which no actor or solution element in the file has"));
				} else if (!type.equals("actor") && !type.equals("solutionElement")) {
					ends = false;
					problems.add(new DomainProblem(relationship.line(), label + " has the end '" + end + "', a "
							+ type + "; a relationship joins actors and solution elements"));
				} else if (!bundled.contains(relationship.id()) && bundled.contains(end)) {
					problems.add(new DomainProblem(relationship.line(), label + " is in the base set, but an answer"
							+ " adds its end '" + end + "'; add the relationship to that answer, or take '"
							+ end + "' out of the answers so that every project gets it"));
				}
			}
			for (String useCase : relationship.useCases()) {
				String type = entityTypes.get(useCase);
				if (type != null && !type.equals("usecase")) {
					problems.add(new DomainProblem(relationship.line(), label + " realizes '" + useCase + "', a "
							+ type + ", not a use case"));
				}
			}
			if (!ends) {
				continue;
			}
			ElementRead from = elements.get(relationship.from());
			ElementRead to = elements.get(relationship.to());
			if (from == null && to == null) {
				problems.add(new DomainProblem(relationship.line(), label + " joins two actors"));
			} else if (from != null && from == to) {
				problems.add(new DomainProblem(relationship.line(), label + " joins \"" + from.label() + "\" to itself"));
			} else if (from != null && to != null && (from.isInside(to) || to.isInside(from))) {
				problems.add(new DomainProblem(relationship.line(), label + " joins \"" + from.label() + "\" and \""
						+ to.label() + "\", one of which is inside the other"));
			}
			if (!directions.add(relationship.from() + " " + relationship.to())) {
				problems.add(new DomainProblem(relationship.line(), label + " goes from '" + relationship.from()
						+ "' to '" + relationship.to() + "', as another does; there is one per direction"));
			}
		}
	}

	private static void checkTechnology(String technology, int line, String what, List<DomainProblem> problems) {
		if (technology.trim().length() > TECHNOLOGY_MAX) {
			problems.add(new DomainProblem(line, what + ": its technology is longer than " + TECHNOLOGY_MAX
					+ " characters"));
		}
	}

	private static void checkRefLength(String id, int line, String what, List<DomainProblem> problems) {
		if (id != null && id.trim().length() > REF_MAX) {
			problems.add(new DomainProblem(line, what + " has an id longer than " + REF_MAX + " characters"));
		}
	}

	private static String trim(String value) {
		return value == null ? null : value.trim();
	}

	/** A question whose text an enclosing question on its branch already asked. */
	private static void checkRepeated(Question question, Deque<Question> questions,
			List<DomainProblem> problems) {
		String text = normalize(question.text);
		if (text.isEmpty()) {
			return; // reported as a question with no text
		}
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
