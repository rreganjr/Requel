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
 * Issue #582: an element of the solution side of a project: a software system, a container, a
 * component or a module, told apart by its {@link SolutionElementKind} and arranged in a tree by
 * its parent. Traceability, annotations and approval treat every level alike.
 */
public interface SolutionElement extends Reviewable, Keyed, Comparable<SolutionElement> {

	/** Siblings by name, any case, then id, so a tree lists them stably. */
	Comparator<SolutionElement> BY_NAME = Comparator
			.comparing((SolutionElement e) -> e.getName() == null ? "" : e.getName(),
					String.CASE_INSENSITIVE_ORDER)
			.thenComparing(SolutionElement::getId, Comparator.nullsLast(Comparator.naturalOrder()));

	/** @return the element's level; fixed once it is created */
	SolutionElementKind getKind();

	/** @return the element it sits in, or null for a system */
	SolutionElement getParent();

	/** @return the elements that sit in this one */
	Set<SolutionElement> getChildren();

	/** @return the technology, such as "Spring Boot" or "MySQL 8.4", or null */
	String getTechnology();

	void setTechnology(String technology);

	/** @return whether this is someone else's system the project depends on (systems only) */
	boolean isExternal();

	void setExternal(boolean external);
}
