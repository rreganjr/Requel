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
package com.rreganjr.requel.project;

import java.util.Comparator;
import java.util.Set;

/**
 * Issue #583: an arrow in the solution model, from an actor or a {@link SolutionElement} to another
 * actor or element, with the use cases it realizes as trace links. There is one per direction
 * (C4 merges relationships per pair), and its ends are fixed once it is created.
 */
public interface ModelRelationship extends Reviewable, Keyed, Comparable<ModelRelationship> {

	/** By from name, then to name, then id. */
	Comparator<ModelRelationship> BY_ENDS = Comparator
			.comparing((ModelRelationship r) -> endName(r.getFrom()), String.CASE_INSENSITIVE_ORDER)
			.thenComparing(r -> endName(r.getTo()), String.CASE_INSENSITIVE_ORDER)
			.thenComparing(ModelRelationship::getId, Comparator.nullsLast(Comparator.naturalOrder()));

	/** @return the actor or solution element the arrow starts at */
	ProjectOrDomainEntity getFrom();

	/** @return the actor or solution element the arrow points to */
	ProjectOrDomainEntity getTo();

	/** @return "Actor" or "SolutionElement" */
	default String getFromType() {
		return ModelRelationshipEnds.typeOf(getFrom());
	}

	/** @return "Actor" or "SolutionElement" */
	default String getToType() {
		return ModelRelationshipEnds.typeOf(getTo());
	}

	/** @return the technology, such as "HTTPS" or "JDBC", or null */
	String getTechnology();

	void setTechnology(String technology);

	/** @return the use cases this relationship realizes */
	Set<UseCase> getUseCases();

	private static String endName(ProjectOrDomainEntity end) {
		return end == null || end.getName() == null ? "" : end.getName();
	}
}
