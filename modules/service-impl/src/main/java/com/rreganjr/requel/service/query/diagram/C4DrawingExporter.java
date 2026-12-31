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

import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.service.api.dto.C4NodeDto;
import com.structurizr.export.IndentingWriter;
import com.structurizr.export.mermaid.MermaidDiagramExporter;
import com.structurizr.model.Container;
import com.structurizr.model.Element;
import com.structurizr.model.Person;
import com.structurizr.model.SoftwareSystem;
import com.structurizr.view.ModelView;
import com.structurizr.view.RelationshipView;

/**
 * #621: writes a C4 view as the Mermaid text the Model page draws. Structurizr still decides what is
 * in the view and walks it; this only writes each part differently from its own exporter:
 *
 * <ul>
 * <li>short labels, the name and what it is. Descriptions are in the app's inspector;</li>
 * <li>no colours, only classes ({@code rq-c4-person}, {@code rq-c4-external} and so on), so the
 * app's theme can colour a drawing on a light or a dark page;</li>
 * <li>a marker on everything that stands for one item of the model, listed in {@link #nodes()}.</li>
 * </ul>
 *
 * One exporter writes one view.
 */
final class C4DrawingExporter extends MermaidDiagramExporter {

	/** A line's label is cut here: a relationship's description can be a paragraph. */
	private static final int MAX_LINE_LABEL = 80;

	private final C4Workspace c4;
	private final List<C4NodeDto> nodes = new ArrayList<>();
	private final List<String> classes = new ArrayList<>();

	C4DrawingExporter(C4Workspace c4) {
		this.c4 = c4;
	}

	/** What the exported view shows that stands for one item, in the order it was written. */
	List<C4NodeDto> nodes() {
		return nodes;
	}

	@Override
	protected void writeHeader(ModelView view, IndentingWriter writer) {
		writer.writeLine("graph LR");
		writer.indent();
	}

	@Override
	protected void writeFooter(ModelView view, IndentingWriter writer) {
		classes.forEach(writer::writeLine);
		writer.outdent();
	}

	@Override
	protected void startSoftwareSystemBoundary(ModelView view, SoftwareSystem system, IndentingWriter writer) {
		writer.writeLine("subgraph " + nodeId(system) + " [\"" + DiagramText.mermaid(system.getName()) + "\"]");
		writer.indent();
		mark(system, C4NodeDto.BOUNDARY, "rq-c4-boundary");
	}

	@Override
	protected void endSoftwareSystemBoundary(ModelView view, IndentingWriter writer) {
		writer.outdent();
		writer.writeLine("end");
	}

	@Override
	protected void writeElement(ModelView view, Element element, IndentingWriter writer) {
		String label = "\"<div class='rq-c4-name'>" + DiagramText.mermaid(name(element))
				+ "</div><div class='rq-c4-kind'>[" + DiagramText.mermaid(kind(element)) + "]</div>\"";
		boolean database = element.hasTag(C4Workspace.DATABASE);
		writer.writeLine(nodeId(element) + (database ? "[(" + label + ")]" : "(" + label + ")"));
		mark(element, C4NodeDto.NODE, element instanceof Person ? "rq-c4-person"
				: element.hasTag(C4Workspace.EXTERNAL) ? "rq-c4-external"
				: database ? "rq-c4-database" : element instanceof Container ? "rq-c4-container" : "rq-c4-system");
	}

	@Override
	protected void writeRelationship(ModelView view, RelationshipView relationshipView, IndentingWriter writer) {
		var line = relationshipView.getRelationship();
		List<ModelRelationship> standsFor = c4.relationshipsOn(line);
		String marker = "rq-l" + line.getId();
		String label = label(line.getDescription(), standsFor.size());
		writer.writeLine(nodeId(line.getSource()) + " " + marker + "@-->"
				+ (label.isEmpty() ? " " : "|\"" + label + "\"| ") + nodeId(line.getDestination()));
		if (standsFor.size() == 1) {
			nodes.add(new C4NodeDto(marker, C4NodeDto.LINE, C4DiagramService.ref(standsFor.get(0))));
		}
	}

	/** An element's class for its looks, and its marker when it stands for something in the model. */
	private void mark(Element element, String shape, String look) {
		classes.add("class " + nodeId(element) + " " + look);
		ProjectOrDomainEntity item = c4.requelEntity(element);
		if (item != null) {
			String marker = "rq-n" + element.getId();
			// One class per statement: Mermaid takes "a,b" as one class with a comma in its name.
			classes.add("class " + nodeId(element) + " " + marker);
			nodes.add(new C4NodeDto(marker, shape, C4DiagramService.ref(item)));
		}
	}

	private static String nodeId(Element element) {
		return "n" + element.getId();
	}

	/** The item's own name; an actor's gets "(actor)" added in Structurizr when a system has it too. */
	private String name(Element element) {
		ProjectOrDomainEntity item = c4.requelEntity(element);
		return item == null ? element.getName() : item.getName();
	}

	private static String kind(Element element) {
		if (element instanceof Person) {
			return "Person";
		}
		if (element instanceof Container container) {
			String technology = container.getTechnology();
			return technology == null || technology.isBlank() ? "Container" : "Container: " + technology;
		}
		return element.hasTag(C4Workspace.EXTERNAL) ? "External system" : "System";
	}

	/** What a line says, and how many more relationships it stands for. */
	private static String label(String description, int relationships) {
		String text = C4Workspace.blankToNull(description);
		if (text != null && text.length() > MAX_LINE_LABEL) {
			text = text.substring(0, MAX_LINE_LABEL - 1).strip() + "…";
		}
		if (relationships < 2) {
			return DiagramText.mermaid(text);
		}
		return text == null ? relationships + " relationships"
				: DiagramText.mermaid(text) + "<br/>and " + (relationships - 1) + " more";
	}
}
