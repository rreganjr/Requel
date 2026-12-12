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
package com.rreganjr.requel.assistant.ai;

import java.util.List;

/**
 * #587: a model's reply to a {@code MODEL_PROPOSE}: the C4 model the project's requirements call
 * for ({@code ModelProposeOutput} v1).
 *
 * @param candidates the proposed systems, containers and relationships
 * @param warnings   open questions for the reviewer
 */
public record ModelProposal(List<Candidate> candidates, List<String> warnings) {

	/**
	 * One proposed element or relationship.
	 *
	 * @param type       {@code SolutionElement} or {@code ModelRelationship}
	 * @param kind       an element's kind, {@code SYSTEM} or {@code CONTAINER}
	 * @param parent     a container's system, by name
	 * @param from       a relationship's start
	 * @param to         a relationship's end
	 * @param useCases   the use cases a relationship realizes, by name
	 * @param reason     why the solution needs it
	 * @param sources    the keys of the requirements it comes from
	 * @param invented   what no requirement states: {@code element}, {@code technology}
	 */
	public record Candidate(String type, String name, String text, String kind, String parent,
			String technology, Boolean external, End from, End to, List<String> useCases,
			String reason, List<String> sources, List<String> invented) {
	}

	/** A relationship's end: an {@code Actor} or a {@code SolutionElement}, by name. */
	public record End(String type, String name) {
	}
}
