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
package com.rreganjr.requel.service.query.diagram;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorKind;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.project.SolutionElements;
import com.rreganjr.requel.project.UseCase;
import com.structurizr.Workspace;
import com.structurizr.model.Component;
import com.structurizr.model.Container;
import com.structurizr.model.CreateImpliedRelationshipsUnlessAnyRelationshipExistsStrategy;
import com.structurizr.model.Element;
import com.structurizr.model.Model;
import com.structurizr.model.Person;
import com.structurizr.model.Relationship;
import com.structurizr.model.SoftwareSystem;
import com.structurizr.model.StaticStructureElement;
import com.structurizr.model.Tags;
import com.structurizr.view.AutomaticLayout;
import com.structurizr.view.ContainerView;
import com.structurizr.view.Shape;
import com.structurizr.view.Styles;
import com.structurizr.view.SystemContextView;
import com.structurizr.view.ViewSet;

/**
 * #585: a project's solution model (#582, #583) as a Structurizr workspace, built in-process. A
 * system is a software system (tagged {@value #EXTERNAL} when external), a container a container,
 * a component a component; a module folds into its component, so a relationship at a module is
 * drawn at the component. The actors that have a relationship are drawn too: a person as a person,
 * and one that is another system (#611) as a software system tagged {@value #EXTERNAL}. Every
 * element and relationship carries its Requel key as {@value #KEY_PROPERTY}.
 *
 * <p>The views are, for each system the project builds (not external), a system context view and,
 * when it has containers, a container view, laid out left to right. The DSL report
 * ({@code project2structurizr-dsl.xslt}) writes the same mapping; a test holds the two to the same
 * elements and relationships.
 */
public final class C4Workspace {

	public static final String KEY_PROPERTY = "requel.key";
	public static final String EXTERNAL = "External";
	public static final String DATABASE = "Database";
	public static final String CONTEXT = "context";
	public static final String CONTAINER = "container";

	/**
	 * A container whose technology contains one of these (any case) is drawn as a database. Plain
	 * substrings, so the DSL report's XSLT 1.0 can apply the same test.
	 */
	static final List<String> DATABASE_TECHNOLOGIES = List.of("mysql", "postgres", "oracle",
			"sql server", "sqlite", "mongodb", "redis", "database");

	/** One view: the system it is about, its kind (context or container) and Structurizr key. */
	public record View(SolutionElement system, String type, String key, String title) {
	}

	private final Workspace workspace;
	private final Map<String, ProjectOrDomainEntity> requelByElementId = new HashMap<>();
	private final Map<String, ModelRelationship> requelByRelationshipId = new HashMap<>();
	private final Map<Long, Element> byElementId = new HashMap<>();
	private final Map<Long, Element> byActorId = new HashMap<>();
	private final List<ModelRelationship> relationships = new ArrayList<>();
	/** #621: a relationship whose line Structurizr had already implied, by that line's id. */
	private final Map<String, ModelRelationship> takenOverByRelationshipId = new HashMap<>();
	private final List<View> views = new ArrayList<>();

	private C4Workspace(Workspace workspace) {
		this.workspace = workspace;
	}

	public Workspace workspace() {
		return workspace;
	}

	/** The views there are, systems by name, each system's context view before its container view. */
	public List<View> views() {
		return views;
	}

	/** The Requel entity a Structurizr element was built from, or null for none. */
	public ProjectOrDomainEntity requelEntity(Element element) {
		return requelByElementId.get(element.getId());
	}

	/** The relationship a Structurizr relationship was built from, or null for an implied one. */
	public ModelRelationship requelRelationship(Relationship relationship) {
		return requelByRelationshipId.get(relationship.getId());
	}

	/**
	 * #621: the relationships a line in a view stands for. A line built from a relationship stands for
	 * that one, and so does one implied before the relationship between the same two was added, with the
	 * same text. Any other line Structurizr implied stands for every relationship between the two elements, or
	 * things inside them, that has no line of its own between the two.
	 */
	public List<ModelRelationship> relationshipsOn(Relationship line) {
		ModelRelationship own = ownLine(line);
		if (own != null) {
			return List.of(own);
		}
		Set<Long> withTheirOwnLine = new HashSet<>();
		for (Relationship r : workspace.getModel().getRelationships()) {
			ModelRelationship drawn = ownLine(r);
			if (drawn != null && r.getSource().equals(line.getSource())
					&& r.getDestination().equals(line.getDestination())) {
				withTheirOwnLine.add(drawn.getId());
			}
		}
		return relationships.stream().filter(r -> !withTheirOwnLine.contains(r.getId())
				&& isIn(elementFor(r.getFrom()), line.getSource())
				&& isIn(elementFor(r.getTo()), line.getDestination())).toList();
	}

	/** The relationship that is drawn as this line, or null for a line that only follows from others. */
	private ModelRelationship ownLine(Relationship line) {
		ModelRelationship built = requelRelationship(line);
		return built != null ? built : takenOverByRelationshipId.get(line.getId());
	}

	/** Whether an element is this one or somewhere inside it. */
	private static boolean isIn(Element element, Element outer) {
		for (Element e = element; e != null; e = e.getParent()) {
			if (e.equals(outer)) {
				return true;
			}
		}
		return false;
	}

	/** The view of this kind about this system, or null when there is none. */
	public View view(SolutionElement system, String type) {
		return views.stream().filter(v -> v.system().getId().equals(system.getId()) && v.type().equals(type))
				.findFirst().orElse(null);
	}

	public static C4Workspace of(Project project) {
		Workspace workspace = new Workspace(project.getName(), blankToNull(project.getText()));
		C4Workspace c4 = new C4Workspace(workspace);
		Model model = workspace.getModel();
		model.setImpliedRelationshipsStrategy(new CreateImpliedRelationshipsUnlessAnyRelationshipExistsStrategy());

		// Elements, parents before children.
		for (SolutionElement e : SolutionElements.inTreeOrder(project.getSolutionElements())) {
			c4.addElement(model, e);
		}
		// The actors with a relationship, by name.
		List<ModelRelationship> relationships = new ArrayList<>(project.getModelRelationships());
		relationships.sort(ModelRelationship.BY_ENDS);
		List<Actor> actors = new ArrayList<>();
		for (ModelRelationship r : relationships) {
			for (ProjectOrDomainEntity end : List.of(r.getFrom(), r.getTo())) {
				if (end instanceof Actor actor && actors.stream().noneMatch(a -> a.getId().equals(actor.getId()))) {
					actors.add(actor);
				}
			}
		}
		actors.sort(Comparator.comparing((Actor a) -> a.getName(), String.CASE_INSENSITIVE_ORDER)
				.thenComparing(Actor::getId));
		for (Actor actor : actors) {
			// People and software systems share one namespace; systems are unique already.
			String name = model.getPersonWithName(actor.getName()) == null
					&& model.getSoftwareSystemWithName(actor.getName()) == null
					? actor.getName() : actor.getName() + " (actor)";
			String description = blankToNull(actor.getText());
			if (actor.getKind() == ActorKind.SYSTEM) {
				// #611: someone else's system, drawn as an external solution element is.
				SoftwareSystem system = model.addSoftwareSystem(name, description);
				system.addTags(EXTERNAL);
				c4.remember(system, actor);
				c4.byActorId.put(actor.getId(), system);
			} else {
				Person person = model.addPerson(name, description);
				c4.remember(person, actor);
				c4.byActorId.put(actor.getId(), person);
			}
		}
		for (ModelRelationship r : relationships) {
			c4.addRelationship(r);
		}
		c4.relationships.addAll(relationships);
		c4.addViews(project);
		return c4;
	}

	private void addElement(Model model, SolutionElement e) {
		String description = blankToNull(e.getText());
		Element added;
		if (e.getKind() == SolutionElementKind.SYSTEM) {
			SoftwareSystem system = model.addSoftwareSystem(e.getName(), description);
			if (e.isExternal()) {
				system.addTags(EXTERNAL);
			}
			added = system;
		} else if (e.getKind() == SolutionElementKind.CONTAINER) {
			SoftwareSystem system = (SoftwareSystem) byElementId.get(e.getParent().getId());
			Container container = system.addContainer(e.getName(), description, blankToNull(e.getTechnology()));
			if (isDatabase(e.getTechnology())) {
				container.addTags(DATABASE);
			}
			added = container;
		} else if (e.getKind() == SolutionElementKind.COMPONENT) {
			Container container = (Container) byElementId.get(e.getParent().getId());
			added = container.addComponent(e.getName(), description, blankToNull(e.getTechnology()));
		} else {
			// A module folds into the component it sits in, at any depth.
			byElementId.put(e.getId(), byElementId.get(e.getParent().getId()));
			return;
		}
		byElementId.put(e.getId(), added);
		remember(added, e);
	}

	private void remember(Element element, ProjectOrDomainEntity entity) {
		requelByElementId.put(element.getId(), entity);
		if (entity instanceof Keyed keyed && keyed.getEntityKey() != null) {
			element.addProperty(KEY_PROPERTY, keyed.getEntityKey());
		}
	}

	private Element elementFor(ProjectOrDomainEntity end) {
		if (end instanceof SolutionElement e) {
			return byElementId.get(e.getId());
		}
		return byActorId.get(end.getId());
	}

	private void addRelationship(ModelRelationship r) {
		Element from = elementFor(r.getFrom());
		Element to = elementFor(r.getTo());
		if (from == null || to == null || from == to) {
			// Two modules of one component, folded together: nothing to draw.
			return;
		}
		String description = description(r);
		String technology = blankToNull(r.getTechnology());
		Relationship added = relate((StaticStructureElement) from, to, description, technology);
		if (added != null) {
			requelByRelationshipId.put(added.getId(), r);
			if (r.getEntityKey() != null) {
				added.addProperty(KEY_PROPERTY, r.getEntityKey());
			}
		} else {
			// Structurizr won't add a second line with the same text between the same two. When the
			// first was implied by something inside them, this relationship is what the line says.
			Relationship there = from.getEfferentRelationshipWith(to, description);
			if (there != null && requelRelationship(there) == null) {
				takenOverByRelationshipId.putIfAbsent(there.getId(), r);
			}
		}
	}

	/** Structurizr has one method per destination type; an arrow to a person is "delivers". */
	private static Relationship relate(StaticStructureElement from, Element to, String description, String technology) {
		if (to instanceof Person person) {
			return from.delivers(person, description, technology);
		} else if (to instanceof SoftwareSystem system) {
			return from.uses(system, description, technology);
		} else if (to instanceof Container container) {
			return from.uses(container, description, technology);
		} else if (to instanceof Component component) {
			return from.uses(component, description, technology);
		}
		throw new IllegalArgumentException("Can't relate to " + to);
	}

	/** A relationship's own description, else the names of the use cases it realizes. */
	static String description(ModelRelationship r) {
		String text = blankToNull(r.getText());
		if (text != null) {
			return text;
		}
		List<String> names = r.getUseCases().stream().map(UseCase::getName)
				.sorted(String.CASE_INSENSITIVE_ORDER).toList();
		return names.isEmpty() ? "" : String.join("; ", names);
	}

	private void addViews(Project project) {
		ViewSet viewSet = workspace.getViews();
		List<SolutionElement> systems = new ArrayList<>();
		for (SolutionElement e : project.getSolutionElements()) {
			if (e.getKind() == SolutionElementKind.SYSTEM && !e.isExternal()) {
				systems.add(e);
			}
		}
		systems.sort(SolutionElement.BY_NAME);
		for (SolutionElement system : systems) {
			SoftwareSystem s = (SoftwareSystem) byElementId.get(system.getId());
			String key = "SystemContext-" + system.getId();
			SystemContextView context = viewSet.createSystemContextView(s, key, null);
			context.addDefaultElements();
			context.enableAutomaticLayout(AutomaticLayout.RankDirection.LeftRight);
			views.add(new View(system, CONTEXT, key, "System context: " + s.getName()));
			if (!s.getContainers().isEmpty()) {
				String containersKey = "Containers-" + system.getId();
				ContainerView containers = viewSet.createContainerView(s, containersKey, null);
				containers.addDefaultElements();
				containers.enableAutomaticLayout(AutomaticLayout.RankDirection.LeftRight);
				views.add(new View(system, CONTAINER, containersKey, "Containers: " + s.getName()));
			}
		}
		// #609: the C4 palette, every colour explicit, so the views read on a light or a dark page
		// (the exporters write these into the diagram text, over the renderer's theme).
		Styles styles = viewSet.getConfiguration().getStyles();
		styles.addElementStyle(Tags.ELEMENT).color("#ffffff");
		styles.addElementStyle(Tags.PERSON).shape(Shape.Person).background("#08427b").stroke("#052e56")
				.color("#ffffff");
		styles.addElementStyle(Tags.SOFTWARE_SYSTEM).background("#1168bd").stroke("#0b4884").color("#ffffff");
		styles.addElementStyle(Tags.CONTAINER).background("#438dd5").stroke("#2e6295").color("#ffffff");
		styles.addElementStyle(Tags.COMPONENT).background("#85bbf0").stroke("#5d82a8").color("#000000");
		styles.addElementStyle(DATABASE).shape(Shape.Cylinder);
		styles.addElementStyle(EXTERNAL).background("#999999").stroke("#6b6b6b").color("#ffffff");
		styles.addRelationshipStyle(Tags.RELATIONSHIP).color("#888888");
	}

	static boolean isDatabase(String technology) {
		String t = technology == null ? "" : technology.toLowerCase(Locale.ROOT);
		return DATABASE_TECHNOLOGIES.stream().anyMatch(t::contains);
	}

	/** Blank is null; otherwise whitespace runs become one space, as the DSL report writes it. */
	static String blankToNull(String s) {
		return s == null || s.isBlank() ? null : s.trim().replaceAll("\\s+", " ");
	}

	/** The elements and relationships as "kind:name" and "from -> to: description" lines, for tests. */
	public static List<String> outline(Workspace workspace) {
		List<String> lines = new ArrayList<>();
		Collection<Element> elements = workspace.getModel().getElements();
		Map<String, String> names = new LinkedHashMap<>();
		for (Element e : elements) {
			// "Container://Shop.API" reads as "Shop.API"; the kind is the line's prefix.
			String name = e.getCanonicalName().substring(e.getCanonicalName().indexOf("://") + 3);
			names.put(e.getId(), name);
			lines.add(e.getClass().getSimpleName() + ":" + name
					+ (e.getProperties().containsKey(KEY_PROPERTY) ? " " + e.getProperties().get(KEY_PROPERTY) : ""));
		}
		for (Relationship r : workspace.getModel().getRelationships()) {
			if (r.getLinkedRelationshipId() != null) {
				continue; // implied
			}
			lines.add(names.get(r.getSourceId()) + " -> " + names.get(r.getDestinationId()) + ": "
					+ (r.getDescription() == null ? "" : r.getDescription()) + " [" + (r.getTechnology() == null ? "" : r.getTechnology()) + "]");
		}
		lines.sort(String::compareTo);
		return lines;
	}
}
