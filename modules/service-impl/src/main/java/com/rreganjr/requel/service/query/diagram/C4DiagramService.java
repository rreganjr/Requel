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
import java.util.List;
import java.util.function.Function;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.service.api.dto.C4DrawingDto;
import com.rreganjr.requel.service.api.dto.C4FindingDto;
import com.rreganjr.requel.service.api.dto.C4NodeDto;
import com.rreganjr.requel.service.api.dto.C4ViewDto;
import com.rreganjr.requel.service.api.dto.DiagramDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.structurizr.export.Diagram;
import com.structurizr.export.mermaid.MermaidDiagramExporter;
import com.structurizr.export.plantuml.C4PlantUMLExporter;
import com.structurizr.export.plantuml.StructurizrPlantUMLExporter;
import com.structurizr.inspection.Inspector;
import com.structurizr.inspection.PropertyBasedSeverityStrategy;
import com.structurizr.inspection.SeverityStrategy;
import com.structurizr.inspection.Violation;
import com.structurizr.inspection.model.ComponentDescriptionInspection;
import com.structurizr.inspection.model.ComponentTechnologyInspection;
import com.structurizr.inspection.model.ContainerDescriptionInspection;
import com.structurizr.inspection.model.ContainerTechnologyInspection;
import com.structurizr.inspection.model.ElementNotIncludedInAnyViewsInspection;
import com.structurizr.inspection.model.PersonDescriptionInspection;
import com.structurizr.inspection.model.RelationshipDescriptionInspection;
import com.structurizr.inspection.model.RelationshipTechnologyInspection;
import com.structurizr.inspection.model.SoftwareSystemDescriptionInspection;
import com.structurizr.model.Component;
import com.structurizr.model.Container;
import com.structurizr.model.Element;
import com.structurizr.model.Person;
import com.structurizr.model.Relationship;
import com.structurizr.model.SoftwareSystem;
import com.structurizr.view.ModelView;

/**
 * #585: the solution model's C4 views and Structurizr's findings about it. Views are exported
 * with Structurizr's own exporters: Mermaid for the app, PlantUML and C4-PlantUML for download.
 *
 * <p>Only the inspections whose findings can be fixed in Requel run: descriptions and
 * technologies, and an element in no view. Structurizr's documentation, decisions, workspace
 * scope and tooling inspections are left out, since Requel has no place for any of them. Each
 * inspection runs one element or relationship at a time, so every finding names its subject.
 */
@Service
@Transactional(readOnly = true)
public class C4DiagramService {

	/** The views there are, systems by name, each with the items it shows (#621). */
	public List<C4ViewDto> views(Project project) {
		C4Workspace c4 = C4Workspace.of(project);
		return c4.views().stream().map(v -> new C4ViewDto(ref(v.system()), v.type(), v.title(), items(c4, v)))
				.toList();
	}

	private static List<EntityReferenceDto> items(C4Workspace c4, C4Workspace.View view) {
		C4DrawingExporter exporter = new C4DrawingExporter(c4);
		exporter.export(modelView(c4, view));
		return exporter.nodes().stream().map(C4NodeDto::item).distinct().toList();
	}

	private static ModelView modelView(C4Workspace c4, C4Workspace.View view) {
		return (ModelView) c4.workspace().getViews().getViewWithKey(view.key());
	}

	/**
	 * #621: a view for the Model page to draw and select in: its Mermaid source as {@link #view} gives
	 * it, the drawing, and what in the drawing stands for which item. Refuses what {@link #view} does.
	 */
	public C4DrawingDto drawing(Project project, SolutionElement system, String type) {
		C4Workspace c4 = C4Workspace.of(project);
		DiagramDto source = view(c4, system, type, DiagramDto.MERMAID);
		C4DrawingExporter exporter = new C4DrawingExporter(c4);
		String drawing = exporter.export(modelView(c4, c4.view(system, type))).getDefinition();
		return new C4DrawingDto(source.type(), source.format(), source.title(), source.text(), drawing,
				List.copyOf(exporter.nodes()));
	}

	/**
	 * One view of one system, as text in the format asked for.
	 *
	 * @throws IllegalArgumentException for an unknown view type or format, or a system that isn't
	 *                                  one of the project's systems with that view
	 */
	public DiagramDto view(Project project, SolutionElement system, String type, String format) {
		return view(C4Workspace.of(project), system, type, format);
	}

	private static DiagramDto view(C4Workspace c4, SolutionElement system, String type, String format) {
		String f = format == null || format.isBlank() ? DiagramDto.MERMAID : format.toLowerCase(java.util.Locale.ROOT);
		Function<ModelView, Diagram> exporter = switch (f) {
			case DiagramDto.MERMAID -> v -> new MermaidDiagramExporter().export(v);
			case DiagramDto.PLANTUML -> v -> new StructurizrPlantUMLExporter().export(v);
			case DiagramDto.C4_PLANTUML -> v -> new C4PlantUMLExporter().export(v);
			default -> throw new IllegalArgumentException("Unknown format '" + format + "': use "
					+ DiagramDto.MERMAID + ", " + DiagramDto.PLANTUML + " or " + DiagramDto.C4_PLANTUML + ".");
		};
		if (!DiagramDto.CONTEXT.equals(type) && !DiagramDto.CONTAINER.equals(type)) {
			throw new IllegalArgumentException("Unknown view '" + type + "': use " + DiagramDto.CONTEXT
					+ " or " + DiagramDto.CONTAINER + ".");
		}
		C4Workspace.View view = c4.view(system, type);
		if (view == null) {
			throw new NoSuchViewException(DiagramDto.CONTAINER.equals(type)
					? system.getName() + " has no containers, so it has no container view."
					: system.getName() + " has no context view: only a system the project builds has one.");
		}
		String text = exporter.apply(modelView(c4, view)).getDefinition();
		if (DiagramDto.MERMAID.equals(f)) {
			text = transparentBoundaries(text);
		}
		return new DiagramDto(type, f, view.title(), text);
	}

	/** A Mermaid boundary's style line: the id, then everything after it. */
	private static final java.util.regex.Pattern SUBGRAPH = java.util.regex.Pattern.compile(
			"^\\s*subgraph (\\S+) \\[", java.util.regex.Pattern.MULTILINE);

	/**
	 * #609: Structurizr's Mermaid exporter fills the diagram and every boundary white, and gives a
	 * boundary its system's text colour; on a dark page that is a white panel, or white on white.
	 * The boundaries take the page's background and a grey that reads on both, and links lose the
	 * white fill.
	 */
	static String transparentBoundaries(String mermaid) {
		java.util.Set<String> boundaries = new java.util.HashSet<>();
		java.util.regex.Matcher m = SUBGRAPH.matcher(mermaid);
		while (m.find()) {
			boundaries.add(m.group(1));
		}
		StringBuilder out = new StringBuilder();
		for (String line : mermaid.split("\n", -1)) {
			String trimmed = line.strip();
			String indent = line.substring(0, line.length() - line.stripLeading().length());
			if (trimmed.startsWith("linkStyle default ")) {
				line = indent + "linkStyle default fill:none";
			} else if (trimmed.startsWith("style ")) {
				String id = trimmed.substring(6).split(" ", 2)[0];
				if (boundaries.contains(id)) {
					line = indent + "style " + id + ("diagram".equals(id)
							? " fill:none,stroke:none,color:#888888"
							: " fill:none,stroke:#888888,color:#888888");
				}
			}
			out.append(line).append('\n');
		}
		return out.substring(0, out.length() - 1);
	}

	/** Structurizr's findings about the model, that Requel lets you fix. */
	public List<C4FindingDto> findings(Project project) {
		C4Workspace c4 = C4Workspace.of(project);
		Inspector inspector = new RequelInspector(c4);
		List<C4FindingDto> findings = new ArrayList<>();
		for (Element element : c4.workspace().getModel().getElements()) {
			ProjectOrDomainEntity subject = c4.requelEntity(element);
			if (subject == null) {
				continue;
			}
			List<Violation> found = new ArrayList<>();
			if (element instanceof Person) {
				found.add(new PersonDescriptionInspection(inspector).run(element));
			} else if (element instanceof SoftwareSystem) {
				found.add(new SoftwareSystemDescriptionInspection(inspector).run(element));
			} else if (element instanceof Container) {
				found.add(new ContainerDescriptionInspection(inspector).run(element));
				found.add(new ContainerTechnologyInspection(inspector).run(element));
			} else if (element instanceof Component) {
				found.add(new ComponentDescriptionInspection(inspector).run(element));
				found.add(new ComponentTechnologyInspection(inspector).run(element));
			}
			// Components are never drawn (there are no component views), so not being in a view
			// says nothing about them.
			if (!(element instanceof Component)) {
				found.add(new ElementNotIncludedInAnyViewsInspection(inspector).run(element));
			}
			add(findings, found, ref(subject));
		}
		for (Relationship relationship : c4.workspace().getModel().getRelationships()) {
			ModelRelationship subject = c4.requelRelationship(relationship);
			if (subject == null) {
				continue; // implied by Structurizr, not drawn by anyone
			}
			add(findings, java.util.Arrays.asList(new RelationshipDescriptionInspection(inspector).run(relationship),
					new RelationshipTechnologyInspection(inspector).run(relationship)), ref(subject));
		}
		return findings;
	}

	private static void add(List<C4FindingDto> findings, List<Violation> violations, EntityReferenceDto subject) {
		for (Violation v : violations) {
			if (v != null) {
				findings.add(new C4FindingDto(v.getSeverity().name(), v.getType(), v.getMessage(), subject));
			}
		}
	}

	static EntityReferenceDto ref(ProjectOrDomainEntity entity) {
		String type = entity instanceof Actor ? "Actor"
				: entity instanceof SolutionElement ? "SolutionElement"
				: entity instanceof ModelRelationship ? "ModelRelationship" : entity.getClass().getSimpleName();
		String key = entity instanceof Keyed keyed ? keyed.getEntityKey() : null;
		return new EntityReferenceDto(type, entity.getId(), entity.getName(), key);
	}

	/** The inspector the single inspections run under, with Structurizr's default severities. */
	private static final class RequelInspector extends Inspector {
		private final SeverityStrategy severities = new PropertyBasedSeverityStrategy();

		RequelInspector(C4Workspace c4) {
			super(c4.workspace());
		}

		@Override
		public SeverityStrategy getSeverityStrategy() {
			return severities;
		}
	}

	/** A view the system doesn't have; the REST read answers 404. */
	public static class NoSuchViewException extends RuntimeException {
		public NoSuchViewException(String message) {
			super(message);
		}
	}
}
