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
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.service.api.dto.DiagramDto;
import com.rreganjr.requel.service.query.diagram.UmlModel.Flow;
import com.rreganjr.requel.service.query.diagram.UmlModel.Kind;
import com.rreganjr.requel.service.query.diagram.UmlModel.Link;
import com.rreganjr.requel.service.query.diagram.UmlModel.Node;
import com.rreganjr.requel.service.query.diagram.UmlModel.Step;
import com.rreganjr.requel.service.query.diagram.UmlModel.UseCases;

/**
 * #575: UML drawn from a project's use cases, as Mermaid or PlantUML text: a use case diagram for
 * the project, and an activity or sequence diagram for one scenario of a use case. Nothing is
 * stored; the same project gives the same text.
 */
@Service
@Transactional(readOnly = true)
public class UmlDiagramService {

	/** What the system is called in a sequence diagram and its activity lane. */
	static final String SYSTEM = "System";

	private static final Comparator<Actor> ACTOR_ORDER = Comparator
			.comparing((Actor a) -> a.getName() == null ? "" : a.getName(), String.CASE_INSENSITIVE_ORDER)
			.thenComparing(Actor::getId);
	private static final Comparator<UseCase> USE_CASE_ORDER = Comparator
			.comparing((UseCase u) -> u.getName() == null ? "" : u.getName(), String.CASE_INSENSITIVE_ORDER)
			.thenComparing(UseCase::getId);

	/**
	 * The use case diagram: every use case, its primary actor, and as a secondary actor each actor
	 * a step of one of its scenarios names.
	 *
	 * @throws IllegalArgumentException for a format other than mermaid or plantuml
	 */
	public DiagramDto useCaseDiagram(Project project, String format) {
		String f = format(format);
		List<UseCase> useCases = new ArrayList<>(project.getUseCases());
		useCases.sort(USE_CASE_ORDER);
		Set<Actor> actors = new java.util.TreeSet<>(ACTOR_ORDER);
		List<Link> links = new ArrayList<>();
		for (UseCase useCase : useCases) {
			Actor primary = useCase.getPrimaryActor();
			if (primary != null) {
				actors.add(primary);
				links.add(new Link(actorId(primary), useCaseId(useCase), true));
			}
			Set<Actor> secondary = new java.util.TreeSet<>(ACTOR_ORDER);
			for (Scenario scenario : scenarios(useCase)) {
				for (com.rreganjr.requel.project.Step step : scenario.getSteps()) {
					Actor named = step.getActorRole() == ActorRole.NAMED ? step.getActor() : null;
					if (named != null && (primary == null || !named.getId().equals(primary.getId()))) {
						secondary.add(named);
					}
				}
			}
			for (Actor actor : secondary) {
				actors.add(actor);
				links.add(new Link(actorId(actor), useCaseId(useCase), false));
			}
		}
		String title = project.getName() + ": use cases";
		UseCases model = new UseCases(title, project.getName(),
				actors.stream().map(a -> new Node(actorId(a), a.getName())).toList(),
				useCases.stream().map(u -> new Node(useCaseId(u), u.getName())).toList(), links);
		String text = DiagramDto.MERMAID.equals(f) ? MermaidWriter.useCases(model)
				: PlantUmlWriter.useCases(model);
		return new DiagramDto(DiagramDto.USE_CASES, f, title, text);
	}

	/**
	 * An activity or sequence diagram of one scenario of a use case.
	 *
	 * @param scenario one of the use case's scenarios, or null for its primary scenario
	 * @throws IllegalArgumentException for an unknown type or format, a use case with no
	 *                                  scenario, or a scenario that isn't the use case's
	 */
	public DiagramDto scenarioDiagram(UseCase useCase, Scenario scenario, String type, String format) {
		String f = format(format);
		if (!DiagramDto.ACTIVITY.equals(type) && !DiagramDto.SEQUENCE.equals(type)) {
			throw new IllegalArgumentException("Unknown diagram type '" + type + "': use "
					+ DiagramDto.ACTIVITY + " or " + DiagramDto.SEQUENCE + " for a use case.");
		}
		Scenario drawn = scenario == null ? useCase.getScenario() : scenario;
		if (drawn == null) {
			throw new IllegalArgumentException("The use case '" + useCase.getName() + "' has no scenario.");
		}
		if (!isScenarioOf(useCase, drawn)) {
			throw new IllegalArgumentException("The scenario '" + drawn.getName()
					+ "' is not one of the use case '" + useCase.getName() + "'s scenarios.");
		}
		Flow flow = flow(useCase, drawn);
		String text;
		if (DiagramDto.ACTIVITY.equals(type)) {
			text = DiagramDto.MERMAID.equals(f) ? MermaidWriter.activity(flow) : PlantUmlWriter.activity(flow);
		} else {
			text = DiagramDto.MERMAID.equals(f) ? MermaidWriter.sequence(flow) : PlantUmlWriter.sequence(flow);
		}
		return new DiagramDto(type, f, flow.title(), text);
	}

	/** True when the scenario is the use case's primary scenario or one of its others. */
	public static boolean isScenarioOf(UseCase useCase, Scenario scenario) {
		return scenario != null
				&& scenarios(useCase).stream().anyMatch(s -> s.getId().equals(scenario.getId()));
	}

	private static Flow flow(UseCase useCase, Scenario scenario) {
		Actor primaryActor = useCase.getPrimaryActor();
		Node primary = new Node("P", primaryActor == null ? StepNames.PRIMARY_ACTOR_LABEL
				: primaryActor.getName());
		Node system = new Node(SYSTEM, SYSTEM);
		Map<Long, Node> named = new LinkedHashMap<>();
		List<Step> steps = new ArrayList<>();
		for (com.rreganjr.requel.project.Step step : scenario.getSteps()) {
			ActorRole role = step.getActorRole();
			Kind kind;
			Node actor;
			if (role == ActorRole.PRIMARY_ACTOR) {
				kind = Kind.PRIMARY;
				actor = primary;
			} else if (role == ActorRole.SYSTEM) {
				kind = Kind.SYSTEM;
				actor = system;
			} else if (role == ActorRole.NAMED) {
				kind = Kind.NAMED;
				Actor a = step.getActor();
				actor = a == null ? new Node("N0", StepNames.UNNAMED_ACTOR_LABEL)
						: named.computeIfAbsent(a.getId(), id -> new Node("N" + id, a.getName()));
			} else {
				kind = Kind.NONE;
				actor = primary;
			}
			steps.add(new Step(kind, actor, step.getName(), StepNames.render(step, primaryActor),
					step instanceof Scenario));
		}
		return new Flow(useCase.getName() + ": " + scenario.getName(), primary, system, steps);
	}

	/** The primary scenario first, then the others by id. */
	private static Set<Scenario> scenarios(UseCase useCase) {
		Set<Scenario> scenarios = new LinkedHashSet<>();
		if (useCase.getScenario() != null) {
			scenarios.add(useCase.getScenario());
		}
		useCase.getAdditionalScenarios().stream().sorted(Comparator.comparing(Scenario::getId))
				.forEach(scenarios::add);
		return scenarios;
	}

	private static String format(String format) {
		String f = format == null || format.isBlank() ? DiagramDto.MERMAID : format.trim().toLowerCase();
		if (!DiagramDto.MERMAID.equals(f) && !DiagramDto.PLANTUML.equals(f)) {
			throw new IllegalArgumentException("Unknown diagram format '" + format + "': use "
					+ DiagramDto.MERMAID + " or " + DiagramDto.PLANTUML + ".");
		}
		return f;
	}

	private static String actorId(Actor actor) {
		return "A" + actor.getId();
	}

	private static String useCaseId(UseCase useCase) {
		return "UC" + useCase.getId();
	}
}
