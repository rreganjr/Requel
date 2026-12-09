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

import static com.rreganjr.requel.service.query.diagram.DiagramText.plantUml;
import static com.rreganjr.requel.service.query.diagram.DiagramText.plantUmlLane;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.rreganjr.requel.service.query.diagram.UmlModel.Flow;
import com.rreganjr.requel.service.query.diagram.UmlModel.GoalEdge;
import com.rreganjr.requel.service.query.diagram.UmlModel.GoalGraph;
import com.rreganjr.requel.service.query.diagram.UmlModel.GoalNode;
import com.rreganjr.requel.service.query.diagram.UmlModel.Kind;
import com.rreganjr.requel.service.query.diagram.UmlModel.Link;
import com.rreganjr.requel.service.query.diagram.UmlModel.Node;
import com.rreganjr.requel.service.query.diagram.UmlModel.Step;
import com.rreganjr.requel.service.query.diagram.UmlModel.UseCases;

/** #575: {@link UmlModel} as PlantUML. */
final class PlantUmlWriter {

	private PlantUmlWriter() {
	}

	static String useCases(UseCases d) {
		StringBuilder out = start(d.title());
		out.append("left to right direction\n");
		for (Node actor : d.actors()) {
			out.append("actor \"").append(plantUml(actor.label())).append("\" as ").append(actor.id())
					.append('\n');
		}
		out.append("rectangle \"").append(plantUml(d.boundary())).append("\" {\n");
		for (Node useCase : d.useCases()) {
			out.append("  usecase \"").append(plantUml(useCase.label())).append("\" as ")
					.append(useCase.id()).append('\n');
		}
		out.append("}\n");
		for (Link link : d.links()) {
			out.append(link.primary() ? link.actorId() + " --> " + link.useCaseId()
					: link.useCaseId() + " -- " + link.actorId()).append('\n');
		}
		return end(out);
	}

	/** One lane per actor when steps have roles; a step with no role is the primary actor's. */
	static String activity(Flow f) {
		StringBuilder out = start(f.title());
		boolean lanes = f.hasRoles();
		String lane = null;
		if (f.steps().isEmpty()) {
			out.append("start\n");
		}
		for (int i = 0; i < f.steps().size(); i++) {
			Step step = f.steps().get(i);
			if (lanes && !step.actor().label().equals(lane)) {
				lane = step.actor().label();
				out.append('|').append(plantUmlLane(lane)).append("|\n");
			}
			if (i == 0) {
				out.append("start\n");
			}
			String text = lanes ? step.action() : step.sentence();
			out.append(':').append(step.scenarioRef() ? "ref: " : "").append(plantUml(text))
					.append(";\n");
		}
		out.append("stop\n");
		return end(out);
	}

	static String sequence(Flow f) {
		StringBuilder out = start(f.title());
		Map<String, Node> participants = participants(f);
		for (Node p : participants.values()) {
			String keyword = p == f.system() ? "participant" : "actor";
			out.append(keyword).append(" \"").append(plantUml(p.label())).append("\" as ")
					.append(p.id()).append('\n');
		}
		List<Step> steps = f.steps();
		for (int i = 0; i < steps.size(); i++) {
			Step step = steps.get(i);
			if (step.scenarioRef()) {
				out.append("ref over ").append(f.primary().id()).append(", ").append(f.system().id())
						.append(" : ").append(plantUml(step.action())).append('\n');
				continue;
			}
			Arrow a = Arrow.of(f, steps, i);
			out.append(a.from()).append(a.reply() ? " --> " : " -> ").append(a.to()).append(" : ")
					.append(plantUml(step.action())).append('\n');
		}
		return end(out);
	}

	/**
	 * #577: each relation points up from its from goal to its to goal; a symmetric relation has no
	 * direction and a conflict is red and dashed. A constraint carries the {@code <<constraint>>}
	 * stereotype; the focus goal has a bold border.
	 */
	static String goals(GoalGraph g) {
		StringBuilder out = start(g.title());
		for (GoalNode goal : g.goals()) {
			out.append("rectangle \"").append(plantUml(goal.label())).append("\" as ").append(goal.id());
			if (goal.constraint()) {
				out.append(" <<constraint>>");
			}
			if (goal.focus()) {
				out.append(" #line.bold");
			}
			out.append('\n');
		}
		for (GoalEdge e : g.edges()) {
			String link = e.conflict() ? " -[" + MermaidWriter.CONFLICT_COLOUR.toUpperCase() + ",dashed]- "
					: e.symmetric() ? " -- " : " -up-> ";
			out.append(e.fromId()).append(link).append(e.toId()).append(" : ").append(plantUml(e.label()))
					.append('\n');
		}
		return end(out);
	}

	/** The primary actor, the system, then each named actor in order of first appearance. */
	static Map<String, Node> participants(Flow f) {
		Map<String, Node> participants = new LinkedHashMap<>();
		participants.put(f.primary().id(), f.primary());
		participants.put(f.system().id(), f.system());
		for (Step step : f.steps()) {
			if (step.kind() == Kind.NAMED) {
				participants.putIfAbsent(step.actor().id(), step.actor());
			}
		}
		return participants;
	}

	private static StringBuilder start(String title) {
		return new StringBuilder("@startuml\ntitle ").append(plantUml(title)).append('\n');
	}

	private static String end(StringBuilder out) {
		return out.append("@enduml\n").toString();
	}
}
