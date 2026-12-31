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
package com.rreganjr.requel.service.baseline;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

import com.rreganjr.requel.service.api.dto.BaselineDiffDto.EntityChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.IssueChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.TextSegmentDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;

/**
 * #500: compares two project exports, an older and a newer one.
 *
 * <p>
 * Entities are matched by key ({@code GO-7Q2K9M}), which a restore over the project keeps (#610)
 * though every id changes, and by element type and {@code id} attribute ({@code GOL_12}) where an
 * export has no key. For each entity it reports whether it was added or removed,
 * or how its name, text (word by word), links and review status changed. Links are the
 * {@code *Ref} elements inside the entity (outside its annotations and glossary terms) and a
 * goal's relations. Issues are the annotations with {@code mustBeResolved}: opened, resolved,
 * reopened or removed. They have no key, so one whose id isn't in the other export is matched by
 * its text and what it is on.
 */
public final class BaselineDiff {

	public static final String ADDED = "ADDED";
	public static final String REMOVED = "REMOVED";
	public static final String CHANGED = "CHANGED";

	public static final String OPENED = "OPENED";
	public static final String RESOLVED = "RESOLVED";
	public static final String REOPENED = "REOPENED";
	public static final String ISSUE_REMOVED = "REMOVED";

	/** The DTO type of each entity element, in the order the result lists them. */
	private static final Map<String, String> ENTITY_TYPES = new LinkedHashMap<>();
	static {
		ENTITY_TYPES.put("goal", "Goal");
		ENTITY_TYPES.put("story", "Story");
		ENTITY_TYPES.put("actor", "Actor");
		ENTITY_TYPES.put("usecase", "UseCase");
		ENTITY_TYPES.put("scenario", "Scenario");
		ENTITY_TYPES.put("step", "Step");
		ENTITY_TYPES.put("term", "GlossaryTerm");
		ENTITY_TYPES.put("user-stakeholder", "Stakeholder");
		ENTITY_TYPES.put("nonuser-stakeholder", "Stakeholder");
	}

	private static final List<String> TYPE_ORDER = List.of("Goal", "Story", "Actor", "UseCase",
			"Scenario", "Step", "GlossaryTerm", "SolutionElement", "ModelRelationship", "Stakeholder");

	/** The sections of the project element that hold entities. */
	private static final Set<String> SECTIONS = Set.of("goals", "stories", "actors", "usecases",
			"scenarios", "glossary", "stakeholders");

	/** The type a reference element points at, when the target isn't in either export. */
	private static final Map<String, String> REF_TYPES = Map.of("goalRef", "Goal", "storyRef",
			"Story", "actorRef", "Actor", "primaryActorRef", "Actor", "scenarioRef", "Scenario",
			"stepRef", "Step", "stakeholderRef", "Stakeholder");

	/** Containers inside an entity whose references aren't the entity's own links. */
	private static final Set<String> SKIPPED_CONTAINERS = Set.of("annotations", "glossaryTerms",
			"positions");

	public record Result(List<EntityChangeDto> entities, List<IssueChangeDto> issues) {
	}

	private record Link(String key, String targetId, String label) {
	}

	private record Entity(String xmlId, String type, Long id, String name, String text,
			String reviewStatus, Map<String, Link> links, Set<String> annotationIds, String key) {
	}

	private record Issue(String xmlId, Long id, String text, boolean resolved) {
	}

	private record Export(Map<String, Entity> entities, Map<String, Issue> issues) {
	}

	private BaselineDiff() {
	}

	public static Result compare(byte[] olderXml, byte[] newerXml) {
		Export newer = parse(newerXml);
		Export older = withIdsOf(newer, parse(olderXml));
		return new Result(entityChanges(older, newer), issueChanges(older, newer));
	}

	// ---- matching ---------------------------------------------------------------------------

	/**
	 * #610: the older export with each entity and issue the newer one also has under the newer one's
	 * export id, in links and annotations too, so the rest of the comparison goes by id. What only
	 * the older one has keeps its own.
	 */
	private static Export withIdsOf(Export newer, Export older) {
		Map<String, String> byKey = new HashMap<>();
		for (Entity entity : newer.entities().values()) {
			if (entity.key() != null) {
				byKey.put(entity.type() + ":" + entity.key(), entity.xmlId());
			}
		}
		Map<String, String> ids = new HashMap<>();
		for (Entity entity : older.entities().values()) {
			String match = entity.key() == null ? null : byKey.get(entity.type() + ":" + entity.key());
			if (match != null && !match.equals(entity.xmlId())) {
				ids.put(entity.xmlId(), match);
			}
		}
		ids.putAll(issueIds(newer, older, ids));
		if (ids.isEmpty()) {
			return older;
		}
		Map<String, Entity> entities = new LinkedHashMap<>();
		for (Entity entity : older.entities().values()) {
			String xmlId = ids.getOrDefault(entity.xmlId(), entity.xmlId());
			Map<String, Link> links = new LinkedHashMap<>();
			for (Link link : entity.links().values()) {
				String target = ids.getOrDefault(link.targetId(), link.targetId());
				String key = link.key().substring(0, link.key().length() - link.targetId().length())
						+ target;
				links.put(key, new Link(key, target, link.label()));
			}
			Set<String> annotationIds = new LinkedHashSet<>();
			entity.annotationIds().forEach(id -> annotationIds.add(ids.getOrDefault(id, id)));
			Long id = xmlId.equals(entity.xmlId()) ? entity.id() : numericId(xmlId);
			entities.put(xmlId, new Entity(xmlId, entity.type(), id, entity.name(),
					entity.text(), entity.reviewStatus(), links, annotationIds, entity.key()));
		}
		Map<String, Issue> issues = new LinkedHashMap<>();
		for (Issue issue : older.issues().values()) {
			String xmlId = ids.getOrDefault(issue.xmlId(), issue.xmlId());
			issues.put(xmlId, new Issue(xmlId, issue.id(), issue.text(), issue.resolved()));
		}
		return new Export(entities, issues);
	}

	/**
	 * The issues the two exports have under different ids, older to newer: the same text on the same
	 * entities, else the same text on one of them.
	 */
	private static Map<String, String> issueIds(Export newer, Export older,
			Map<String, String> entityIds) {
		Map<String, Set<String>> onInNewer = entitiesByIssue(newer, Map.of());
		Map<String, Set<String>> onInOlder = entitiesByIssue(older, entityIds);
		List<Issue> unmatchedNewer = new ArrayList<>(newer.issues().values());
		unmatchedNewer.removeIf(issue -> older.issues().containsKey(issue.xmlId()));
		List<Issue> unmatchedOlder = new ArrayList<>(older.issues().values());
		unmatchedOlder.removeIf(issue -> newer.issues().containsKey(issue.xmlId()));
		Map<String, String> ids = new HashMap<>();
		for (boolean sameEntities : new boolean[] { true, false }) {
			for (Iterator<Issue> i = unmatchedOlder.iterator(); i.hasNext();) {
				Issue before = i.next();
				Set<String> beforeOn = onInOlder.getOrDefault(before.xmlId(), Set.of());
				for (Iterator<Issue> j = unmatchedNewer.iterator(); j.hasNext();) {
					Issue after = j.next();
					Set<String> afterOn = onInNewer.getOrDefault(after.xmlId(), Set.of());
					if (Objects.equals(before.text(), after.text()) && (sameEntities
							? beforeOn.equals(afterOn) : !Collections.disjoint(beforeOn, afterOn))) {
						ids.put(before.xmlId(), after.xmlId());
						i.remove();
						j.remove();
						break;
					}
				}
			}
		}
		return ids;
	}

	/** Which entities each issue is on, by export id, renamed by {@code ids}. */
	private static Map<String, Set<String>> entitiesByIssue(Export export, Map<String, String> ids) {
		Map<String, Set<String>> on = new HashMap<>();
		for (Entity entity : export.entities().values()) {
			for (String annotationId : entity.annotationIds()) {
				on.computeIfAbsent(annotationId, id -> new HashSet<>())
						.add(ids.getOrDefault(entity.xmlId(), entity.xmlId()));
			}
		}
		return on;
	}

	// ---- entities ---------------------------------------------------------------------------

	private static List<EntityChangeDto> entityChanges(Export older, Export newer) {
		List<EntityChangeDto> changes = new ArrayList<>();
		Set<String> ids = new LinkedHashSet<>(older.entities().keySet());
		ids.addAll(newer.entities().keySet());
		for (String xmlId : ids) {
			Entity before = older.entities().get(xmlId);
			Entity after = newer.entities().get(xmlId);
			if (before == null) {
				changes.add(new EntityChangeDto(after.type(), after.id(), after.name(), ADDED,
						List.of(), List.of(), List.of(), List.of(), null, null, after.key()));
			} else if (after == null) {
				changes.add(new EntityChangeDto(before.type(), before.id(), before.name(), REMOVED,
						List.of(), List.of(), List.of(), List.of(), null, null, before.key()));
			} else {
				EntityChangeDto changed = changed(before, after, older, newer);
				if (changed != null) {
					changes.add(changed);
				}
			}
		}
		changes.sort(Comparator
				.comparingInt((EntityChangeDto c) -> TYPE_ORDER.indexOf(c.type()))
				.thenComparing(c -> c.id() == null ? Long.MAX_VALUE : c.id()));
		return changes;
	}

	private static EntityChangeDto changed(Entity before, Entity after, Export older,
			Export newer) {
		boolean nameChanged = !WordDiff.sameWords(before.name(), after.name());
		boolean textChanged = !WordDiff.sameWords(before.text(), after.text());
		List<EntityReferenceDto> added = new ArrayList<>();
		List<EntityReferenceDto> removed = new ArrayList<>();
		for (Link link : after.links().values()) {
			if (!before.links().containsKey(link.key())) {
				added.add(reference(link, newer, older));
			}
		}
		for (Link link : before.links().values()) {
			if (!after.links().containsKey(link.key())) {
				removed.add(reference(link, older, newer));
			}
		}
		boolean reviewChanged = !Objects.equals(before.reviewStatus(), after.reviewStatus());
		if (!nameChanged && !textChanged && added.isEmpty() && removed.isEmpty()
				&& !reviewChanged) {
			return null;
		}
		List<TextSegmentDto> nameDiff = nameChanged ? WordDiff.diff(before.name(), after.name())
				: List.of();
		List<TextSegmentDto> textDiff = textChanged ? WordDiff.diff(before.text(), after.text())
				: List.of();
		return new EntityChangeDto(after.type(), after.id(), after.name(), CHANGED, nameDiff,
				textDiff, added, removed, reviewChanged ? before.reviewStatus() : null,
				reviewChanged ? after.reviewStatus() : null, after.key());
	}

	/** The link's target, named from the side that has it. */
	private static EntityReferenceDto reference(Link link, Export first, Export second) {
		Entity target = first.entities().get(link.targetId());
		if (target == null) {
			target = second.entities().get(link.targetId());
		}
		String type = link.key().startsWith("goalRelation:") ? "GoalRelation"
				: target != null ? target.type() : REF_TYPES.getOrDefault(link.label(), null);
		String name = target != null ? target.name() : link.targetId();
		if (link.key().startsWith("goalRelation:")) {
			name = link.label() + " " + name;
		}
		return new EntityReferenceDto(type, target != null ? target.id() : numericId(link.targetId()),
				name, target != null ? target.key() : null);
	}

	// ---- issues -----------------------------------------------------------------------------

	private static List<IssueChangeDto> issueChanges(Export older, Export newer) {
		List<IssueChangeDto> changes = new ArrayList<>();
		Set<String> ids = new LinkedHashSet<>(older.issues().keySet());
		ids.addAll(newer.issues().keySet());
		for (String xmlId : ids) {
			Issue before = older.issues().get(xmlId);
			Issue after = newer.issues().get(xmlId);
			String change;
			if (before == null) {
				change = after.resolved() ? RESOLVED : OPENED;
			} else if (after == null) {
				change = ISSUE_REMOVED;
			} else if (!before.resolved() && after.resolved()) {
				change = RESOLVED;
			} else if (before.resolved() && !after.resolved()) {
				change = REOPENED;
			} else {
				continue;
			}
			Issue shown = after != null ? after : before;
			changes.add(new IssueChangeDto(shown.id(), shown.text(), change,
					on(xmlId, after != null ? newer : older)));
		}
		changes.sort(Comparator.comparing(c -> c.id() == null ? Long.MAX_VALUE : c.id()));
		return changes;
	}

	private static List<EntityReferenceDto> on(String issueXmlId, Export export) {
		List<EntityReferenceDto> on = new ArrayList<>();
		for (Entity entity : export.entities().values()) {
			if (entity.annotationIds().contains(issueXmlId)) {
				on.add(new EntityReferenceDto(entity.type(), entity.id(), entity.name(), entity.key()));
			}
		}
		return on;
	}

	// ---- parsing ----------------------------------------------------------------------------

	private static Export parse(byte[] xml) {
		Document document;
		try {
			DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
			factory.setNamespaceAware(true);
			factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
			factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			factory.setExpandEntityReferences(false);
			DocumentBuilder builder = factory.newDocumentBuilder();
			document = builder.parse(new ByteArrayInputStream(xml));
		} catch (Exception e) {
			throw new IllegalStateException("A project export could not be read for comparison", e);
		}
		Map<String, Entity> entities = new LinkedHashMap<>();
		Map<String, Issue> issues = new LinkedHashMap<>();
		List<Element> relationships = new ArrayList<>();
		Element project = document.getDocumentElement();
		for (Element section : children(project)) {
			String sectionName = section.getLocalName();
			if (SECTIONS.contains(sectionName)) {
				for (Element element : children(section)) {
					String type = ENTITY_TYPES.get(element.getLocalName());
					String xmlId = element.getAttribute("id");
					if (type != null && !xmlId.isEmpty()) {
						entities.put(xmlId, entity(element, type, xmlId));
					}
				}
			} else if ("solutionElements".equals(sectionName)) {
				solutionElements(section, null, entities);
			} else if ("relationships".equals(sectionName)) {
				relationships.add(section);
			} else if ("annotations".equals(sectionName)) {
				for (Element annotation : children(section)) {
					if (annotation.hasAttribute("mustBeResolved")) {
						String xmlId = annotation.getAttribute("id");
						issues.put(xmlId, new Issue(xmlId, numericId(xmlId),
								childText(annotation, "text"),
								!annotation.getAttribute("dateResolved").isBlank()));
					}
				}
			}
		}
		// #583: after the actors and elements, whose names a relationship's name is made of
		for (Element section : relationships) {
			for (Element element : children(section)) {
				String xmlId = element.getAttribute("id");
				if (!"relationship".equals(element.getLocalName()) || xmlId.isEmpty()) {
					continue;
				}
				Entity parsed = entity(element, "ModelRelationship", xmlId);
				String from = element.getAttribute("from");
				String to = element.getAttribute("to");
				parsed.links().put("from:" + from, new Link("from:" + from, from, "from"));
				parsed.links().put("to:" + to, new Link("to:" + to, to, "to"));
				String name = endName(entities, from) + " \u2192 " + endName(entities, to);
				entities.put(xmlId, new Entity(parsed.xmlId(), parsed.type(), parsed.id(), name,
						parsed.text(), parsed.reviewStatus(), parsed.links(), parsed.annotationIds(),
						parsed.key()));
			}
		}
		return new Export(entities, issues);
	}

	private static String endName(Map<String, Entity> entities, String xmlId) {
		Entity end = entities.get(xmlId);
		return end == null || end.name() == null ? xmlId : end.name();
	}

	/**
	 * #582: the solution tree is nested, each element inside its parent; every level is an entity,
	 * and a move shows as its parent link changing.
	 */
	private static void solutionElements(Element container, String parentXmlId,
			Map<String, Entity> entities) {
		for (Element element : children(container)) {
			String xmlId = element.getAttribute("id");
			if (!"solutionElement".equals(element.getLocalName()) || xmlId.isEmpty()) {
				continue;
			}
			Entity entity = entity(element, "SolutionElement", xmlId);
			if (parentXmlId != null) {
				entity.links().put("parent:" + parentXmlId,
						new Link("parent:" + parentXmlId, parentXmlId, "parent"));
			}
			entities.put(xmlId, entity);
			solutionElements(element, xmlId, entities);
		}
	}

	private static Entity entity(Element element, String type, String xmlId) {
		String name = childText(element, "name");
		if (name == null && "Stakeholder".equals(type)) {
			Element user = child(element, "user");
			if (user != null) {
				name = childText(user, "name");
				if (name == null || name.isBlank()) {
					name = childText(user, "username");
				}
			}
		}
		name = name == null ? null : name.trim();
		String review = element.hasAttribute("reviewStatus") ? element.getAttribute("reviewStatus")
				: "Draft";
		if ("Step".equals(type) || "Stakeholder".equals(type)) {
			review = null;
		}
		Map<String, Link> links = new LinkedHashMap<>();
		collectLinks(element, links);
		Set<String> annotationIds = new LinkedHashSet<>();
		Element annotations = child(element, "annotations");
		if (annotations != null) {
			for (Element ref : children(annotations)) {
				annotationIds.add(ref.getTextContent().trim());
			}
		}
		return new Entity(xmlId, type, numericId(xmlId), name, childText(element, "text"), review,
				links, annotationIds, element.hasAttribute("key") ? element.getAttribute("key") : null);
	}

	private static void collectLinks(Element parent, Map<String, Link> links) {
		for (Element child : children(parent)) {
			String local = child.getLocalName();
			if (SKIPPED_CONTAINERS.contains(local) || "solutionElement".equals(local)) {
				continue;
			}
			if ("goalRelation".equals(local)) {
				String relation = child.getAttribute("relationType");
				String to = child.getAttribute("toGoal");
				links.put("goalRelation:" + relation + ":" + to, new Link(
						"goalRelation:" + relation + ":" + to, to, relation));
			} else if (local.endsWith("Ref") && !"annotationRef".equals(local)
					&& !"positionRef".equals(local) && !"glossaryTermRef".equals(local)
					&& !"entityRef".equals(local)) {
				String target = child.getTextContent().trim();
				if (!target.isEmpty()) {
					links.put(local + ":" + target, new Link(local + ":" + target, target, local));
				}
			} else {
				collectLinks(child, links);
			}
		}
	}

	private static List<Element> children(Element parent) {
		List<Element> elements = new ArrayList<>();
		for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
			if (node instanceof Element element) {
				elements.add(element);
			}
		}
		return elements;
	}

	private static Element child(Element parent, String localName) {
		for (Element child : children(parent)) {
			if (localName.equals(child.getLocalName())) {
				return child;
			}
		}
		return null;
	}

	private static String childText(Element parent, String localName) {
		Element child = child(parent, localName);
		return child == null ? null : child.getTextContent();
	}

	/** The number after the last underscore of an export id ({@code GOL_12} is 12), or null. */
	static Long numericId(String xmlId) {
		if (xmlId == null) {
			return null;
		}
		int underscore = xmlId.lastIndexOf('_');
		try {
			return Long.valueOf(xmlId.substring(underscore + 1));
		} catch (NumberFormatException e) {
			return null;
		}
	}
}
