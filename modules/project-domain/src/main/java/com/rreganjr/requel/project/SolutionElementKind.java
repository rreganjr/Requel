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

import java.util.Set;

/**
 * Issue #582: the level of a {@link SolutionElement}. C4 and UML exports map these to their own
 * level names; Requel treats every level alike otherwise. Code-level kinds (classes, functions)
 * are left out on purpose: they are better derived from code (#509).
 */
public enum SolutionElementKind {

	/** A software system: the top of a tree, with no parent. Only a system can be external. */
	SYSTEM,
	/** A separately deployable or runnable unit of a system: an app, a service, a database. */
	CONTAINER,
	/** A grouping of related functionality in a container. */
	COMPONENT,
	/** A part of a component, or of another module. */
	MODULE;

	/** The kinds an element of this kind can sit in; empty for a system. */
	public Set<SolutionElementKind> allowedParents() {
		return switch (this) {
			case SYSTEM -> Set.of();
			case CONTAINER -> Set.of(SYSTEM);
			case COMPONENT -> Set.of(CONTAINER);
			case MODULE -> Set.of(COMPONENT, MODULE);
		};
	}

	/** "a SYSTEM", "a COMPONENT or a MODULE": the allowed parents as a message reads them. */
	private String allowedParentsText() {
		return switch (this) {
			case SYSTEM -> "nothing";
			case CONTAINER -> "a SYSTEM";
			case COMPONENT -> "a CONTAINER";
			case MODULE -> "a COMPONENT or a MODULE";
		};
	}

	/**
	 * @param name   the element's name, for the message
	 * @param parent the parent it would sit in, or null for none
	 * @return why an element of this kind can't sit in that parent, or null when it can
	 */
	public String placementProblem(String name, SolutionElement parent) {
		if (this == SYSTEM) {
			return parent == null ? null
					: "A SYSTEM has no parent; " + name + " can't sit in " + parent.getName() + ".";
		}
		if (parent == null) {
			return "A " + this + " must sit in " + allowedParentsText() + "; " + name
					+ " has no parent.";
		}
		if (!allowedParents().contains(parent.getKind())) {
			return "A " + this + " must sit in " + allowedParentsText() + "; " + parent.getName()
					+ " is a " + parent.getKind() + ".";
		}
		return null;
	}

	/** @return why an element of this kind can't be external, or null when it can or isn't */
	public String externalProblem(String name, boolean external) {
		return external && this != SYSTEM
				? "Only a SYSTEM can be external; " + name + " is a " + this + "."
				: null;
	}

	/** The kind for a name, any case. */
	public static SolutionElementKind parse(String text) {
		if (text == null || text.isBlank()) {
			throw new IllegalArgumentException("a kind is required: SYSTEM, CONTAINER, COMPONENT or MODULE");
		}
		try {
			return valueOf(text.strip().toUpperCase(java.util.Locale.ROOT));
		} catch (IllegalArgumentException e) {
			throw new IllegalArgumentException("Unknown kind " + text
					+ ": expected SYSTEM, CONTAINER, COMPONENT or MODULE", e);
		}
	}
}
