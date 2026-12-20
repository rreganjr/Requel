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

import java.util.Collection;

/**
 * Issue #583: the rules on a relationship's ends, shared by the commands and the importer so
 * both refuse with the same message. Each check returns null when the rule holds.
 */
public final class ModelRelationshipEnds {

	private ModelRelationshipEnds() {
	}

	/** @return "Actor" or "SolutionElement"; null for anything else */
	public static String typeOf(ProjectOrDomainEntity end) {
		if (end instanceof Actor) {
			return "Actor";
		}
		if (end instanceof SolutionElement) {
			return "SolutionElement";
		}
		return null;
	}

	/** "Customer → Web App". */
	public static String label(ProjectOrDomainEntity from, ProjectOrDomainEntity to) {
		return name(from) + " → " + name(to);
	}

	/**
	 * The problem with joining {@code from} to {@code to}, or null: an end that is neither an
	 * actor nor an element, two actors, an element and itself, an element and its ancestor or
	 * descendant.
	 */
	public static String endsProblem(ProjectOrDomainEntity from, ProjectOrDomainEntity to) {
		if (typeOf(from) == null || typeOf(to) == null) {
			return "A relationship joins actors and solution elements; "
					+ (typeOf(from) == null ? name(from) : name(to)) + " is neither.";
		}
		if (from instanceof Actor && to instanceof Actor) {
			return "A relationship can't join two actors; " + name(from) + " and " + name(to)
					+ " are both actors.";
		}
		if (from instanceof SolutionElement a && to instanceof SolutionElement b) {
			if (same(a, b)) {
				return "A relationship can't join " + name(a) + " to itself.";
			}
			if (isAncestor(a, b)) {
				return name(b) + " is inside " + name(a) + ", so they can't be related.";
			}
			if (isAncestor(b, a)) {
				return name(a) + " is inside " + name(b) + ", so they can't be related.";
			}
		}
		return null;
	}

	/**
	 * The problem with another {@code from → to} among {@code existing}, or null. {@code self} is
	 * the relationship being checked, ignored in the list.
	 */
	public static String duplicateProblem(ProjectOrDomainEntity from, ProjectOrDomainEntity to,
			Collection<? extends ModelRelationship> existing, ModelRelationship self) {
		for (ModelRelationship other : existing) {
			if (self != null && other.getId() != null && other.getId().equals(self.getId())) {
				continue;
			}
			if (same(other.getFrom(), from) && same(other.getTo(), to)) {
				return label(from, to) + " already exists"
						+ (other.getEntityKey() == null ? "" : " (" + other.getEntityKey() + ")")
						+ "; add the use case to it.";
			}
		}
		return null;
	}

	/** Whether {@code ancestor} is above {@code element} in the solution tree. */
	public static boolean isAncestor(SolutionElement ancestor, SolutionElement element) {
		for (SolutionElement up = element.getParent(); up != null; up = up.getParent()) {
			if (same(up, ancestor)) {
				return true;
			}
		}
		return false;
	}

	private static boolean same(ProjectOrDomainEntity a, ProjectOrDomainEntity b) {
		if (a == b) {
			return true;
		}
		return a != null && b != null && a.getId() != null && a.getId().equals(b.getId())
				&& typeOf(a) != null && typeOf(a).equals(typeOf(b));
	}

	private static String name(ProjectOrDomainEntity end) {
		return end == null ? "(none)" : end.getName();
	}
}
