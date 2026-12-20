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

import static com.rreganjr.requel.service.query.diagram.DiagramText.mermaid;
import static com.rreganjr.requel.service.query.diagram.DiagramText.mermaidAlias;
import static com.rreganjr.requel.service.query.diagram.DiagramText.yaml;

import java.util.ArrayList;
import java.util.List;

import com.rreganjr.requel.service.query.diagram.UmlModel.Flow;
import com.rreganjr.requel.service.query.diagram.UmlModel.GoalEdge;
import com.rreganjr.requel.service.query.diagram.UmlModel.GoalGraph;
import com.rreganjr.requel.service.query.diagram.UmlModel.GoalNode;
import com.rreganjr.requel.service.query.diagram.UmlModel.Link;
import com.rreganjr.requel.service.query.diagram.UmlModel.Node;
import com.rreganjr.requel.service.query.diagram.UmlModel.Step;
import com.rreganjr.requel.service.query.diagram.UmlModel.UseCases;

/**
 * #575: {@link UmlModel} as Mermaid. Mermaid has no use case diagram, so a left-to-right flowchart
 * stands in: actors as circles, use cases as stadiums inside a subgraph for the system. It has no
 * swimlanes either, so an activity's steps read as sentences with their actor first.
 */
final class MermaidWriter {

	private MermaidWriter() {
	}

	static String useCases(UseCases d) {
		StringBuilder out = start(d.title()).append("flowchart LR\n");
		for (Node actor : d.actors()) {
			out.append("  ").append(actor.id()).append("((\"").append(mermaid(actor.label()))
					.append("\"))\n");
		}
		out.append("  subgraph system[\"").append(mermaid(d.boundary())).append("\"]\n");
		for (Node useCase : d.useCases()) {
			out.append("    ").append(useCase.id()).append("([\"").append(mermaid(useCase.label()))
					.append("\"])\n");
		}
		out.append("  end\n");
		for (Link link : d.links()) {
			out.append("  ").append(link.primary() ? link.actorId() + " --> " + link.useCaseId()
					: link.useCaseId() + " --- " + link.actorId()).append('\n');
		}
		return out.toString();
	}

	static String activity(Flow f) {
		StringBuilder out = start(f.title()).append("flowchart TD\n  start((start))\n");
		String previous = "start";
		List<Step> steps = f.steps();
		for (int i = 0; i < steps.size(); i++) {
			Step step = steps.get(i);
			String id = "s" + (i + 1);
			String label = mermaid(step.scenarioRef() ? "ref: " + step.action() : step.sentence());
			out.append("  ").append(id).append(step.scenarioRef() ? "[[\"" : "[\"").append(label)
					.append(step.scenarioRef() ? "\"]]\n" : "\"]\n");
			out.append("  ").append(previous).append(" --> ").append(id).append('\n');
			previous = id;
		}
		out.append("  stop((end))\n  ").append(previous).append(" --> stop\n");
		return out.toString();
	}

	static String sequence(Flow f) {
		StringBuilder out = start(f.title()).append("sequenceDiagram\n");
		for (Node p : PlantUmlWriter.participants(f).values()) {
			out.append("  ").append(p == f.system() ? "participant " : "actor ").append(p.id())
					.append(" as ").append(mermaidAlias(p.label())).append('\n');
		}
		List<Step> steps = f.steps();
		for (int i = 0; i < steps.size(); i++) {
			Step step = steps.get(i);
			if (step.scenarioRef()) {
				out.append("  Note over ").append(f.primary().id()).append(',').append(f.system().id())
						.append(": ref: ").append(mermaid(step.action())).append('\n');
				continue;
			}
			Arrow a = Arrow.of(f, steps, i);
			out.append("  ").append(a.from()).append(a.reply() ? "-->>" : "->>").append(a.to())
					.append(": ").append(mermaid(step.action())).append('\n');
		}
		return out.toString();
	}

	/**
	 * #577: bottom to top, so the from goal of a relation sits beneath the to goal. A constraint is
	 * a hexagon with a «constraint» line; a conflict is a dotted red line, the focus goal has a
	 * heavy border.
	 */
	static String goals(GoalGraph g) {
		StringBuilder out = start(g.title()).append("flowchart BT\n");
		List<String> focus = new ArrayList<>();
		for (GoalNode goal : g.goals()) {
			String label = mermaid((goal.constraint() ? "«constraint»\n" : "") + goal.label());
			out.append("  ").append(goal.id()).append(goal.constraint() ? "{{\"" : "[\"").append(label)
					.append(goal.constraint() ? "\"}}\n" : "\"]\n");
			if (goal.focus()) {
				focus.add(goal.id());
			}
		}
		List<String> conflicts = new ArrayList<>();
		List<GoalEdge> edges = g.edges();
		for (int i = 0; i < edges.size(); i++) {
			GoalEdge e = edges.get(i);
			String link = e.conflict() ? " -.-|" : e.symmetric() ? " ---|" : " -->|";
			out.append("  ").append(e.fromId()).append(link).append(mermaid(e.label())).append("| ")
					.append(e.toId()).append('\n');
			if (e.conflict()) {
				conflicts.add(String.valueOf(i));
			}
		}
		if (!focus.isEmpty()) {
			out.append("  classDef focus stroke-width:4px\n  class ").append(String.join(",", focus))
					.append(" focus\n");
		}
		if (!conflicts.isEmpty()) {
			out.append("  linkStyle ").append(String.join(",", conflicts))
					.append(" stroke:").append(CONFLICT_COLOUR).append(",stroke-width:2px,color:")
					.append(CONFLICT_COLOUR).append('\n');
		}
		return out.toString();
	}

	/** #577: the colour of a conflict, readable on the light and the dark theme. */
	static final String CONFLICT_COLOUR = "#d32f2f";

	private static StringBuilder start(String title) {
		return new StringBuilder("---\ntitle: ").append(yaml(title)).append("\n---\n");
	}
}
