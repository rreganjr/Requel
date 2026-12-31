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
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerException;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;

import org.w3c.dom.Attr;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.SAXException;
import org.xml.sax.helpers.DefaultHandler;

import com.rreganjr.requel.domain.format.DomainContent.Item;
import com.rreganjr.requel.domain.format.DomainContent.OpenText;
import com.rreganjr.requel.domain.format.DomainContent.Option;
import com.rreganjr.requel.domain.format.DomainContent.Question;
import com.rreganjr.requel.domain.format.DomainContent.Relation;
import com.rreganjr.requel.domain.format.DomainContent.Step;

/**
 * #646: a domain file being edited. {@link #content()} reads what the editor shows, and
 * {@link #apply} writes the editor's version of it back into the same document, leaving alone what
 * the editor doesn't show. The document can be invalid while it is being written:
 * {@link DomainFileChecker} says what is wrong with {@link #toXml()}.
 */
public final class DomainDocument {

	public static final String NS = "http://www.rreganjr.com/requel";

	/** The order domain.xsd has the root's children in. */
	private static final List<String> ROOT_ORDER = List.of("name", "description", "glossary", "goals", "actors",
			"stories", "scenarios", "usecases", "stakeholders", "solutionElements", "relationships", "tags",
			"questions");

	/** Each item type's section, element, tag type and the order project.xsd has its children in. */
	private enum Kind {
		GLOSSARY_TERM("glossary", "term", null, "name"),
		GOAL("goals", "goal", "Goal", "name", "goalRelations"),
		ACTOR("actors", "actor", "Actor", "goals", "name"),
		STORY("stories", "story", "Story", "actors", "goals", "name", "primaryActorRef", "scenarios"),
		SCENARIO("scenarios", "scenario", "Scenario", "actorRef", "name", "steps"),
		USE_CASE("usecases", "usecase", "UseCase", "actors", "additionalScenarios", "goals", "name",
				"primaryActorRef", "scenarioRef", "stories"),
		STAKEHOLDER("stakeholders", "nonuser-stakeholder", "NonUserStakeholder", "goals", "name", "text"),
		SOLUTION_ELEMENT("solutionElements", "solutionElement", "SolutionElement", "name", "technology",
				"solutionElement"),
		MODEL_RELATIONSHIP("relationships", "relationship", "ModelRelationship", "technology", "useCases");

		final String section;
		final String element;
		final String tagType;
		final List<String> order;

		Kind(String section, String element, String tagType, String... own) {
			this.section = section;
			this.element = element;
			this.tagType = tagType;
			this.order = childOrder(own);
		}

		static Kind of(String type) {
			for (Kind kind : values()) {
				if (kind.name().equals(type)) {
					return kind;
				}
			}
			throw new IllegalArgumentException("'" + type + "' is not a type of item a domain can have.");
		}
	}

	private static final List<String> STEP_ORDER = childOrder("actorRef", "name");

	/** The elements whose text is another item's id. */
	private static final Set<String> REF_ELEMENTS = Set.of("goalRef", "actorRef", "primaryActorRef", "storyRef",
			"scenarioRef", "stepRef", "useCaseRef", "glossaryTermRef");

	/** What an id may be: an XML name with no colon. */
	private static final Pattern ID = Pattern.compile("[\\p{L}_][\\p{L}\\p{N}._-]*");

	private static final Pattern NOT_XML = Pattern
			.compile("[^\\t\\n\\x{20}-\\x{D7FF}\\x{E000}-\\x{FFFD}\\x{10000}-\\x{10FFFF}]");

	private final Document dom;

	private DomainDocument(Document dom) {
		this.dom = dom;
	}

	/** An empty domain file, which only has its key, version and name. */
	public static DomainDocument create(String key, int version, String name) {
		try {
			DomainDocument document = new DomainDocument(factory().newDocumentBuilder().newDocument());
			Element root = document.dom.createElementNS(NS, "domain");
			root.setAttribute("key", key);
			root.setAttribute("version", Integer.toString(version));
			document.dom.appendChild(root);
			document.setText(root, ROOT_ORDER, "name", name, true);
			return document;
		} catch (ParserConfigurationException e) {
			throw new IllegalStateException("No XML parser", e);
		}
	}

	/**
	 * @throws IllegalArgumentException if it isn't well-formed XML with a domain in it
	 */
	public static DomainDocument parse(byte[] xml) {
		try {
			DocumentBuilder builder = factory().newDocumentBuilder();
			builder.setErrorHandler(new DefaultHandler()); // it throws; the default one prints first
			Document dom = builder.parse(new ByteArrayInputStream(xml));
			Element root = dom.getDocumentElement();
			if (!"domain".equals(root.getLocalName()) || !NS.equals(root.getNamespaceURI())) {
				throw new IllegalArgumentException("It isn't a domain file.");
			}
			dropLayout(root);
			return new DomainDocument(dom);
		} catch (SAXException e) {
			throw new IllegalArgumentException("The domain file can't be read: " + e.getMessage(), e);
		} catch (IOException | ParserConfigurationException e) {
			throw new IllegalStateException("The domain file can't be read", e);
		}
	}

	public String key() {
		return root().getAttribute("key");
	}

	public int version() {
		return Integer.parseInt(root().getAttribute("version").trim());
	}

	public void setVersion(int version) {
		root().setAttribute("version", Integer.toString(version));
	}

	public byte[] toXml() {
		try {
			TransformerFactory factory = TransformerFactory.newDefaultInstance();
			factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
			factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
			Transformer transformer = factory.newTransformer();
			transformer.setOutputProperty(OutputKeys.ENCODING, "UTF-8");
			transformer.setOutputProperty(OutputKeys.INDENT, "yes");
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			transformer.transform(new DOMSource(dom), new StreamResult(out));
			return out.toByteArray();
		} catch (TransformerException e) {
			throw new IllegalStateException("The domain file can't be written", e);
		}
	}

	// ---- building ----

	/**
	 * Adds an entity's element, as a project file has it, to its section.
	 *
	 * @throws IllegalArgumentException if a domain has no section for it
	 */
	public void add(Element entity) {
		String name = entity.getLocalName();
		for (Kind kind : Kind.values()) {
			if (kind.element.equals(name) || (kind == Kind.SCENARIO && "step".equals(name))) {
				Node added = dom.importNode(entity, true);
				dropLayout((Element) added);
				sectionOf(kind).appendChild(added);
				return;
			}
		}
		throw new IllegalArgumentException("A domain has no " + name + ".");
	}

	/** Tags the entity with the id, as {@code <tagAssignment>} does. */
	public void addTag(String entityType, String id, String token) {
		Element section = section("tags");
		Element assignment = append(section == null ? insert(root(), ROOT_ORDER, "tags") : section, "tagAssignment");
		assignment.setAttribute("entityType", entityType);
		assignment.setAttribute("entityRef", id);
		assignment.setAttribute("token", token);
	}

	// ---- reading ----

	public DomainContent content() {
		List<Item> items = new ArrayList<>();
		Map<String, List<String>> tags = tags();
		Map<String, Element> steps = new HashMap<>();
		for (Element step : children(section("scenarios"))) {
			steps.put(id(step), step);
		}
		for (Kind kind : Kind.values()) {
			for (Element element : elements(kind)) {
				items.add(item(kind, element, tags, steps));
			}
		}
		return new DomainContent(text(root(), "name"), text(root(), "description"), items,
				questions(section("questions"), ""));
	}

	private Item item(Kind kind, Element element, Map<String, List<String>> tags, Map<String, Element> steps) {
		String id = id(element);
		String from = null;
		String to = null;
		String parent = null;
		List<String> scenarios = List.of();
		List<Relation> relations = new ArrayList<>();
		switch (kind) {
		case GOAL -> {
			for (Element relation : children(child(element, "goalRelations"))) {
				relations.add(new Relation(attribute(relation, "relationType"), attribute(relation, "toGoal")));
			}
		}
		case STORY -> scenarios = refs(element, "scenarios");
		case USE_CASE -> {
			scenarios = new ArrayList<>();
			String primary = text(element, "scenarioRef");
			if (primary != null) {
				scenarios.add(primary);
			}
			scenarios.addAll(refs(element, "additionalScenarios"));
		}
		case SOLUTION_ELEMENT -> parent = element.getParentNode() instanceof Element up
				&& "solutionElement".equals(up.getLocalName()) ? id(up) : null;
		case MODEL_RELATIONSHIP -> {
			from = attribute(element, "from");
			to = attribute(element, "to");
		}
		default -> {
			// its fields are the ones read below
		}
		}
		return new Item(id, kind.name(), text(element, "name"), text(element, "text"),
				tags.getOrDefault(id, List.of()), attribute(element, "kind"), text(element, "technology"),
				Set.of("true", "1").contains(String.valueOf(attribute(element, "external"))), parent,
				attribute(element, "storyType"), attribute(element, "canonicalTerm"),
				text(element, "primaryActorRef"), refs(element, "actors"), refs(element, "goals"),
				refs(element, "stories"), scenarios,
				kind == Kind.SCENARIO ? steps(element, steps) : List.of(), from, to, refs(element, "useCases"),
				relations);
	}

	private static List<Step> steps(Element scenario, Map<String, Element> elements) {
		List<Step> steps = new ArrayList<>();
		for (String ref : refs(scenario, "steps")) {
			Element element = elements.get(ref);
			if (element != null) {
				steps.add(step(element));
			}
		}
		return steps;
	}

	private static Step step(Element element) {
		return new Step(id(element), text(element, "name"), text(element, "text"), attribute(element, "actorRole"),
				text(element, "actorRef"), "scenario".equals(element.getLocalName()));
	}

	private Map<String, List<String>> tags() {
		Map<String, List<String>> tags = new HashMap<>();
		for (Element assignment : children(section("tags"))) {
			String ref = attribute(assignment, "entityRef");
			String token = attribute(assignment, "token");
			if (ref != null && token != null) {
				tags.computeIfAbsent(ref, k -> new ArrayList<>()).add(token);
			}
		}
		return tags;
	}

	private static List<Question> questions(Element parent, String path) {
		List<Question> questions = new ArrayList<>();
		for (Element element : children(parent)) {
			if (!"question".equals(element.getLocalName())) {
				continue;
			}
			String place = path + "q" + (questions.size() + 1);
			List<Option> options = new ArrayList<>();
			Element openText = child(element, "openText");
			for (Element option : children(element)) {
				if ("option".equals(option.getLocalName())) {
					String optionPlace = place + "/o" + (options.size() + 1);
					String id = id(option);
					List<String> adds = new ArrayList<>();
					for (Element ref : children(child(option, "adds"))) {
						adds.add(attribute(ref, "id"));
					}
					adds.removeIf(Objects::isNull);
					options.add(new Option(id, id == null ? optionPlace : id, text(option, "text"), adds,
							questions(option, optionPlace + "/")));
				}
			}
			questions.add(new Question(id(element), text(element, "text"), attribute(element, "severity"), options,
					openText == null ? null : new OpenText(attribute(openText, "fills"))));
		}
		return questions;
	}

	// ---- writing ----

	/**
	 * Makes the document say what the content says. An item, step, question or answer the content
	 * doesn't have is removed, with whatever names it. A new one is added under its own id.
	 *
	 * @throws IllegalArgumentException if an id is missing, isn't one a file can have or is used
	 *         twice, an item changes its type, or a solution element sits inside itself; the document
	 *         is then half changed, so throw it away
	 */
	public void apply(DomainContent content) {
		checkIds(content);
		setText(root(), ROOT_ORDER, "name", content.name(), true);
		setText(root(), ROOT_ORDER, "description", content.description(), false);
		applyItems(content);
		applySteps(content);
		applyTags(content);
		Element questions = section("questions");
		if (questions != null) {
			root().removeChild(questions);
		}
		if (!content.questions().isEmpty()) {
			writeQuestions(insert(root(), ROOT_ORDER, "questions"), content.questions());
		}
		dropDanglingRefs();
	}

	private static void checkIds(DomainContent content) {
		Set<String> ids = new HashSet<>();
		Map<String, Step> steps = new HashMap<>();
		for (Item item : content.items()) {
			Kind.of(item.type());
			checkId(item.id(), "An item", ids);
		}
		for (Item item : content.items()) {
			for (Step step : item.steps()) {
				if (step.scenario() || (step.id() != null && steps.containsKey(step.id()))) {
					continue; // an item of its own, or a step two scenarios share
				}
				checkId(step.id(), "A step", ids);
				steps.put(step.id(), step);
			}
		}
		for (Question question : content.allQuestions()) {
			checkId(question.id(), "A question", ids);
			for (Option option : question.options()) {
				if (option.id() != null) {
					checkId(option.id(), "An answer", ids);
				}
			}
		}
	}

	private static void checkId(String id, String what, Set<String> ids) {
		if (id == null || !ID.matcher(id).matches()) {
			throw new IllegalArgumentException(what + " has the id '" + id + "', which a domain file can't have.");
		}
		if (!ids.add(id)) {
			throw new IllegalArgumentException("Two things in the domain have the id '" + id + "'.");
		}
	}

	private void applyItems(DomainContent content) {
		Map<String, Element> existing = new LinkedHashMap<>();
		Map<String, Kind> kinds = new HashMap<>();
		for (Kind kind : Kind.values()) {
			for (Element element : elements(kind)) {
				existing.put(id(element), element);
				kinds.put(id(element), kind);
			}
		}
		// taken out of the tree first, so that each goes where the content has it
		existing.forEach((id, element) -> {
			if (kinds.get(id) == Kind.SOLUTION_ELEMENT) {
				element.getParentNode().removeChild(element);
			}
		});
		Set<String> kept = new HashSet<>();
		Map<String, Element> solution = new LinkedHashMap<>();
		for (Item item : content.items()) {
			Kind kind = Kind.of(item.type());
			Element element = existing.get(item.id());
			if (element == null) {
				element = dom.createElementNS(NS, kind.element);
				element.setAttribute("id", item.id());
				element.setAttribute("revision", "1");
				if (kind == Kind.SCENARIO) {
					element.setAttribute("scenarioType", "Primary");
				}
				if (kind != Kind.SOLUTION_ELEMENT) {
					sectionOf(kind).appendChild(element);
				}
			} else if (kinds.get(item.id()) != kind) {
				throw new IllegalArgumentException("The item '" + item.id() + "' can't change its type.");
			}
			kept.add(item.id());
			if (kind == Kind.SOLUTION_ELEMENT) {
				solution.put(item.id(), element);
			}
			write(kind, element, item);
		}
		for (Item item : content.items()) {
			if (Kind.of(item.type()) == Kind.SOLUTION_ELEMENT) {
				Element element = solution.get(item.id());
				Element parent = item.parent() == null ? null : solution.get(item.parent());
				for (Node up = parent; up != null; up = up.getParentNode()) {
					if (up == element) {
						throw new IllegalArgumentException("The solution element '" + item.id() + "' sits inside itself.");
					}
				}
				(parent == null ? sectionOf(Kind.SOLUTION_ELEMENT) : parent).appendChild(element);
			}
		}
		existing.forEach((id, element) -> {
			if (!kept.contains(id) && element.getParentNode() != null) {
				element.getParentNode().removeChild(element);
			}
		});
	}

	private void write(Kind kind, Element element, Item item) {
		List<String> order = kind.order;
		if (kind != Kind.MODEL_RELATIONSHIP) {
			setText(element, order, "name", item.name(), true);
		}
		setText(element, order, "text", item.text(), false);
		switch (kind) {
		case GLOSSARY_TERM -> setAttribute(element, "canonicalTerm", item.canonicalTerm());
		case GOAL -> writeRelations(element, item.relations());
		case ACTOR -> {
			setAttribute(element, "kind", item.kind());
			setRefs(element, order, "goals", "goalRef", item.goals());
		}
		case STORY -> {
			setAttribute(element, "storyType", blank(item.storyType()) ? "Success" : item.storyType());
			setText(element, order, "primaryActorRef", item.primaryActor(), false);
			setRefs(element, order, "actors", "actorRef", item.actors());
			setRefs(element, order, "goals", "goalRef", item.goals());
			setRefs(element, order, "scenarios", "scenarioRef", item.scenarios());
		}
		case USE_CASE -> {
			setText(element, order, "primaryActorRef", item.primaryActor(), false);
			setRefs(element, order, "actors", "actorRef", item.actors());
			setRefs(element, order, "goals", "goalRef", item.goals());
			setRefs(element, order, "stories", "storyRef", item.stories());
			List<String> scenarios = distinct(item.scenarios());
			setText(element, order, "scenarioRef", scenarios.isEmpty() ? null : scenarios.get(0), false);
			setRefs(element, order, "additionalScenarios", "scenarioRef",
					scenarios.isEmpty() ? List.of() : scenarios.subList(1, scenarios.size()));
		}
		case STAKEHOLDER -> setRefs(element, order, "goals", "goalRef", item.goals());
		case SOLUTION_ELEMENT -> {
			setAttribute(element, "kind", item.kind());
			setAttribute(element, "external", item.external() ? "true" : null);
			setText(element, order, "technology", item.technology(), false);
		}
		case MODEL_RELATIONSHIP -> {
			setAttribute(element, "from", item.from());
			setAttribute(element, "to", item.to());
			setText(element, order, "technology", item.technology(), false);
			setRefs(element, order, "useCases", "useCaseRef", item.useCases());
		}
		default -> {
			// a scenario's steps are written together, since scenarios can share them
		}
		}
	}

	private void writeRelations(Element goal, List<Relation> relations) {
		Map<Relation, Element> existing = new HashMap<>();
		Element holder = child(goal, "goalRelations");
		for (Element element : children(holder)) {
			existing.put(new Relation(attribute(element, "relationType"), attribute(element, "toGoal")), element);
		}
		if (holder != null) {
			goal.removeChild(holder);
		}
		List<Relation> wanted = distinct(relations);
		if (wanted.isEmpty()) {
			return;
		}
		holder = insert(goal, Kind.GOAL.order, "goalRelations");
		for (Relation relation : wanted) {
			Element element = existing.get(relation);
			if (element == null) {
				element = dom.createElementNS(NS, "goalRelation");
				setAttribute(element, "relationType", relation.type());
				setAttribute(element, "toGoal", relation.goal());
			}
			holder.appendChild(element);
		}
	}

	/**
	 * Two scenarios can share a step, so the content has it twice. A copy that is as the file has it
	 * wasn't edited, so it doesn't undo an edit to the other. No two steps can share a name, so a new
	 * one that says what a step in the file says is that step.
	 */
	private void applySteps(DomainContent content) {
		Map<String, Element> elements = new HashMap<>();
		Map<String, Step> before = new HashMap<>();
		for (Element element : children(section("scenarios"))) {
			elements.put(id(element), element);
			before.put(id(element), step(element));
		}
		Map<List<String>, String> byWords = new HashMap<>();
		before.values().stream().filter(step -> !step.scenario()).forEach(step -> byWords.put(words(step), step.id()));
		Set<String> used = new HashSet<>();
		for (Item item : content.items()) {
			if (!DomainContent.SCENARIO.equals(item.type())) {
				continue;
			}
			List<String> refs = new ArrayList<>();
			for (Step step : item.steps()) {
				String same = step.scenario() || elements.containsKey(step.id()) || blank(step.name()) ? null
						: byWords.putIfAbsent(words(step), step.id());
				String id = same == null ? step.id() : same;
				refs.add(id);
				if (step.scenario()) {
					continue;
				}
				used.add(id);
				if (same != null) {
					continue;
				}
				Element element = elements.get(step.id());
				if (element == null) {
					element = dom.createElementNS(NS, "step");
					element.setAttribute("id", step.id());
					element.setAttribute("revision", "1");
					element.setAttribute("scenarioType", "Primary");
					sectionOf(Kind.SCENARIO).appendChild(element);
					elements.put(step.id(), element);
				} else if (step.equals(before.get(step.id()))) {
					continue;
				}
				setText(element, STEP_ORDER, "name", step.name(), true);
				setText(element, STEP_ORDER, "text", step.text(), false);
				setAttribute(element, "actorRole", step.role());
				setText(element, STEP_ORDER, "actorRef", "NAMED".equals(step.role()) ? step.actor() : null, false);
			}
			setRefs(elements.get(item.id()), Kind.SCENARIO.order, "steps", "stepRef", refs);
		}
		for (Element element : children(section("scenarios"))) {
			if ("step".equals(element.getLocalName()) && !used.contains(id(element))) {
				element.getParentNode().removeChild(element);
			}
		}
	}

	private static List<String> words(Step step) {
		return Arrays.asList(clean(step.name()).trim().toLowerCase(Locale.ROOT), blank(step.text()) ? null : step.text().trim(),
				step.role(), "NAMED".equals(step.role()) ? step.actor() : null);
	}

	private void applyTags(DomainContent content) {
		Element section = section("tags");
		Set<List<String>> wanted = new LinkedHashSet<>();
		for (Item item : content.items()) {
			String type = Kind.of(item.type()).tagType;
			for (String tag : item.tags()) {
				if (type != null && !blank(tag)) {
					wanted.add(List.of(item.id(), clean(tag).trim(), type));
				}
			}
		}
		for (Element assignment : children(section)) {
			List<String> tag = Arrays.asList(attribute(assignment, "entityRef"), attribute(assignment, "token"));
			boolean kept = wanted.removeIf(w -> w.subList(0, 2).equals(tag));
			if (!kept) {
				section.removeChild(assignment);
			}
		}
		for (List<String> tag : wanted) {
			addTag(tag.get(2), tag.get(0), tag.get(1));
		}
	}

	private void writeQuestions(Element parent, List<Question> questions) {
		for (Question question : questions) {
			Element element = append(parent, "question");
			setAttribute(element, "id", question.id());
			setAttribute(element, "severity", question.severity());
			append(element, "text").setTextContent(clean(question.text()).trim());
			if (question.openText() != null) {
				setAttribute(append(element, "openText"), "fills", question.openText().fills());
				continue; // it has no answers to choose from
			}
			for (Option option : question.options()) {
				Element answer = append(element, "option");
				setAttribute(answer, "id", option.id());
				append(answer, "text").setTextContent(clean(option.text()).trim());
				if (!option.adds().isEmpty()) {
					Element adds = append(answer, "adds");
					distinct(option.adds()).forEach(id -> append(adds, "ref").setAttribute("id", id));
				}
				writeQuestions(answer, option.questions());
			}
		}
	}

	/**
	 * Removes what names an item or step the document no longer has. A relationship stays, since it is
	 * nothing without its end: the checker reports it.
	 */
	private void dropDanglingRefs() {
		Set<String> ids = new HashSet<>();
		for (Kind kind : Kind.values()) {
			elements(kind).forEach(element -> ids.add(id(element)));
		}
		children(section("scenarios")).forEach(step -> ids.add(id(step)));
		dropDanglingRefs(root(), ids);
	}

	private static void dropDanglingRefs(Element element, Set<String> ids) {
		for (Element child : children(element)) {
			String name = child.getLocalName();
			boolean dangling = REF_ELEMENTS.contains(name) ? !ids.contains(child.getTextContent().trim())
					: switch (name) {
					case "ref" -> !ids.contains(attribute(child, "id"));
					case "goalRelation" -> !ids.contains(attribute(child, "toGoal"));
					case "tagAssignment" -> !ids.contains(attribute(child, "entityRef"));
					default -> false;
					};
			if (dangling) {
				element.removeChild(child);
				continue;
			}
			Attr canonical = child.getAttributeNode("canonicalTerm");
			if (canonical != null && !ids.contains(canonical.getValue().trim())) {
				child.removeAttributeNode(canonical);
			}
			dropDanglingRefs(child, ids);
		}
	}

	// ---- the DOM ----

	private Element root() {
		return dom.getDocumentElement();
	}

	private Element section(String name) {
		return child(root(), name);
	}

	private Element sectionOf(Kind kind) {
		Element section = section(kind.section);
		return section == null ? insert(root(), ROOT_ORDER, kind.section) : section;
	}

	/** The type's elements, in document order; solution elements at any depth. */
	private List<Element> elements(Kind kind) {
		List<Element> elements = new ArrayList<>();
		collect(section(kind.section), kind, elements);
		return elements;
	}

	private static void collect(Element parent, Kind kind, List<Element> elements) {
		for (Element child : children(parent)) {
			if (kind.element.equals(child.getLocalName()) && id(child) != null) {
				elements.add(child);
				if (kind == Kind.SOLUTION_ELEMENT) {
					collect(child, kind, elements);
				}
			}
		}
	}

	/** A list, not the live one, so the children can be removed while it is read. */
	private static List<Element> children(Element parent) {
		List<Element> children = new ArrayList<>();
		if (parent != null) {
			for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
				if (node instanceof Element element) {
					children.add(element);
				}
			}
		}
		return children;
	}

	private static Element child(Element parent, String name) {
		return children(parent).stream().filter(e -> name.equals(e.getLocalName())).findFirst().orElse(null);
	}

	private static String text(Element parent, String name) {
		Element child = child(parent, name);
		String text = child == null ? null : child.getTextContent().trim();
		return blank(text) ? null : text;
	}

	private static List<String> refs(Element parent, String holder) {
		List<String> refs = new ArrayList<>();
		for (Element ref : children(child(parent, holder))) {
			refs.add(ref.getTextContent().trim());
		}
		return refs;
	}

	private static String attribute(Element element, String name) {
		String value = element.getAttribute(name).trim();
		return value.isEmpty() ? null : value;
	}

	private static String id(Element element) {
		return attribute(element, "id");
	}

	private Element append(Element parent, String name) {
		Element element = dom.createElementNS(NS, name);
		parent.appendChild(element);
		return element;
	}

	/** A new child in its place among the ones the schema has before and after it. */
	private Element insert(Element parent, List<String> order, String name) {
		Element element = dom.createElementNS(NS, name);
		int place = order.indexOf(name);
		Node before = null;
		for (Element sibling : children(parent)) {
			if (order.indexOf(sibling.getLocalName()) > place) {
				before = sibling;
				break;
			}
		}
		parent.insertBefore(element, before);
		return element;
	}

	private void setText(Element parent, List<String> order, String name, String value, boolean keepBlank) {
		Element child = child(parent, name);
		String text = clean(value).trim();
		if (text.isEmpty() && !keepBlank) {
			if (child != null) {
				parent.removeChild(child);
			}
			return;
		}
		if (child == null) {
			child = insert(parent, order, name);
		}
		if (!text.equals(child.getTextContent().trim())) {
			child.setTextContent(text);
		}
	}

	private void setRefs(Element parent, List<String> order, String holder, String ref, List<String> ids) {
		Element existing = child(parent, holder);
		// a scenario can do the same step twice; nothing else lists an item twice
		List<String> wanted = holder.equals("steps") ? ids : distinct(ids);
		if (existing != null && refs(parent, holder).equals(wanted)) {
			return;
		}
		if (existing != null) {
			parent.removeChild(existing);
		}
		if (!wanted.isEmpty()) {
			Element element = insert(parent, order, holder);
			wanted.forEach(id -> append(element, ref).setTextContent(id));
		}
	}

	private static void setAttribute(Element element, String name, String value) {
		if (blank(value)) {
			element.removeAttribute(name);
		} else {
			element.setAttribute(name, clean(value).trim());
		}
	}

	/** Drops the spaces between elements, which {@link #toXml} writes again. */
	private static void dropLayout(Element element) {
		if (children(element).isEmpty()) {
			return;
		}
		Node next;
		for (Node node = element.getFirstChild(); node != null; node = next) {
			next = node.getNextSibling();
			if (node.getNodeType() == Node.TEXT_NODE && node.getNodeValue().isBlank()) {
				element.removeChild(node);
			} else if (node instanceof Element child) {
				dropLayout(child);
			}
		}
	}

	/** The value without the characters XML can't hold, with line ends as a parser reads them. */
	private static String clean(String value) {
		return value == null ? "" : NOT_XML.matcher(value.replace("\r\n", "\n").replace('\r', '\n')).replaceAll("");
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

	private static <T> List<T> distinct(Collection<T> values) {
		return new ArrayList<>(new LinkedHashSet<>(values));
	}

	/** The children every entity can have come first, unless it places them itself. */
	private static List<String> childOrder(String... own) {
		List<String> order = new ArrayList<>(List.of("annotations", "glossaryTerms"));
		if (!Arrays.asList(own).contains("text")) {
			order.add("text");
		}
		order.addAll(Arrays.asList(own));
		return List.copyOf(order);
	}

	private static DocumentBuilderFactory factory() throws ParserConfigurationException {
		DocumentBuilderFactory factory = DocumentBuilderFactory.newDefaultInstance();
		factory.setNamespaceAware(true);
		factory.setExpandEntityReferences(false);
		factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
		factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
		return factory;
	}
}
