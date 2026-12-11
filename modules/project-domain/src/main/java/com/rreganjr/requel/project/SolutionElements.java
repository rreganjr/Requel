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

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * Issue #582: reading a project's solution elements as the tree they form.
 */
public final class SolutionElements {

	private SolutionElements() {
	}

	/**
	 * {@code elements} in tree order: each system by name, then its descendants depth first, each
	 * level by name. An element whose parent isn't in {@code elements} starts its own subtree.
	 */
	public static List<SolutionElement> inTreeOrder(Collection<? extends SolutionElement> elements) {
		List<SolutionElement> roots = new ArrayList<>();
		java.util.Set<Long> ids = new java.util.HashSet<>();
		for (SolutionElement e : elements) {
			ids.add(e.getId());
		}
		for (SolutionElement e : elements) {
			if (e.getParent() == null || !ids.contains(e.getParent().getId())) {
				roots.add(e);
			}
		}
		roots.sort(SolutionElement.BY_NAME);
		List<SolutionElement> ordered = new ArrayList<>(elements.size());
		for (SolutionElement root : roots) {
			walk(root, ordered);
		}
		return ordered;
	}

	private static void walk(SolutionElement element, List<SolutionElement> into) {
		into.add(element);
		List<SolutionElement> children = new ArrayList<>(element.getChildren());
		children.sort(SolutionElement.BY_NAME);
		for (SolutionElement child : children) {
			walk(child, into);
		}
	}

	/** 0 for an element with no parent, one more per level below that. */
	public static int depthOf(SolutionElement element) {
		int depth = 0;
		for (SolutionElement up = element.getParent(); up != null; up = up.getParent()) {
			depth++;
		}
		return depth;
	}
}
