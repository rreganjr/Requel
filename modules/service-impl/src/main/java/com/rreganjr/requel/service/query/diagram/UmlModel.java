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

import java.util.List;

/**
 * #575: what a UML diagram shows, apart from the language it is written in. {@link MermaidWriter}
 * and {@link PlantUmlWriter} turn it into text.
 */
final class UmlModel {

	private UmlModel() {
	}

	/** An element with a diagram-local id (letters and digits only) and the label it shows. */
	record Node(String id, String label) {
	}

	/** An actor taking part in a use case: the primary actor, or a secondary one. */
	record Link(String actorId, String useCaseId, boolean primary) {
	}

	/** The project's use cases, the actors in them, and a boundary named for the project. */
	record UseCases(String title, String boundary, List<Node> actors, List<Node> useCases,
			List<Link> links) {
	}

	/** Who acts in a step. NONE is a step with no role: its wording names the actor. */
	enum Kind {
		PRIMARY, SYSTEM, NAMED, NONE
	}

	/**
	 * One step of a scenario.
	 *
	 * @param kind        who acts
	 * @param actor       the participant for PRIMARY, SYSTEM and NAMED, and the primary actor for
	 *                    NONE
	 * @param action      what the step stores: the action for a step with a role, the whole
	 *                    wording for one without
	 * @param sentence    the step as it reads in the use case, actor first (#468)
	 * @param scenarioRef true when the step is itself a scenario, drawn as a reference to it
	 */
	record Step(Kind kind, Node actor, String action, String sentence, boolean scenarioRef) {
	}

	/** A scenario of a use case: its title, the primary actor, the system, and the steps. */
	record Flow(String title, Node primary, Node system, List<Step> steps) {

		/** True when any step has a role, so lanes and participants mean something. */
		boolean hasRoles() {
			return steps.stream().anyMatch(s -> s.kind() != Kind.NONE);
		}
	}

	/**
	 * #577: a goal in a goal graph.
	 *
	 * @param constraint the goal is tagged {@code constraint}
	 * @param focus      the goal the graph was drawn around
	 */
	record GoalNode(String id, String label, boolean constraint, boolean focus) {
	}

	/**
	 * #577: a goal relation. The from goal is drawn beneath the to goal; a symmetric relation
	 * (Conflicts, Duplicates) has no direction.
	 */
	record GoalEdge(String fromId, String toId, String label, boolean symmetric, boolean conflict) {
	}

	/** #577: goals and the relations between them. */
	record GoalGraph(String title, List<GoalNode> goals, List<GoalEdge> edges) {
	}
}
