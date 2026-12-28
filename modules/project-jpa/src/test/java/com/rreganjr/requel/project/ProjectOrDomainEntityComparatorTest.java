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

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.ProjectOrDomainEntity.ProjectOrDomainEntityComparator;
import com.rreganjr.requel.project.impl.ProjectImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;

/** #653: the order a glossary term keeps its linked items in. Two that read the same are still two. */
class ProjectOrDomainEntityComparatorTest {

	private final Project project = mock(ProjectImpl.class);
	private final User user = mock(User.class);
	private final Set<ProjectOrDomainEntity> linked = new TreeSet<>(new ProjectOrDomainEntityComparator());

	/** An element that is saved later: its id can be set. */
	private final class Element extends SolutionElementImpl {
		private Long id;

		private Element(String name, String key, Long id) {
			super(project, user, name, "", SolutionElementKind.SYSTEM, null);
			setEntityKey(key);
			this.id = id;
		}

		@Override
		public Long getId() {
			return id;
		}
	}

	@Test
	void itemsAreInOrderOfTheirNamesAndThenTheirKeys() {
		Element second = new Element("API", "SE-BBBBBB", 1L);
		Element first = new Element("API", "SE-AAAAAA", 2L);
		Element other = new Element("Zoo", "SE-000000", 3L);
		linked.add(other);
		linked.add(second);
		linked.add(first);
		assertThat(linked).containsExactly(first, second, other);
	}

	@Test
	void anotherCopyOfAnItemIsTheSameItem() {
		linked.add(new Element("API", "SE-AAAAAA", 1L));
		assertThat(linked.add(new Element("API", "SE-AAAAAA", 1L))).isFalse();
		linked.add(new Element("No key", null, 2L));
		assertThat(linked.add(new Element("No key", null, 2L))).isFalse();
		assertThat(linked).hasSize(2);
	}

	/** An import links items before they are saved, and a save can come before the next link. */
	@Test
	void anItemIsStillFoundOnceItIsSaved() {
		Element first = new Element("API", "SE-AAAAAA", null);
		Element second = new Element("API", "SE-BBBBBB", null);
		linked.add(first);
		linked.add(second);
		second.id = 1L;
		first.id = 2L;
		assertThat(linked).hasSize(2).allMatch(linked::contains);
	}

	/** The same either way round, or an item that is in the set isn't always found. */
	@Test
	void anItemWithAKeyComesFirstAndThenASavedOne() {
		Element unsaved = new Element("API", null, null);
		Element saved = new Element("API", null, 1L);
		Element keyed = new Element("API", "SE-AAAAAA", null);
		linked.add(saved);
		linked.add(unsaved);
		linked.add(keyed);
		linked.add(new Element("API", null, null));
		assertThat(linked).hasSize(4).startsWith(keyed, saved).allMatch(linked::contains);
	}

	@Test
	void itemsWithNeitherAKeyNorAnIdAreKeptApart() {
		Element first = new Element("API", null, null);
		linked.add(first);
		linked.add(new Element("API", null, null));
		assertThat(linked).hasSize(2);
		assertThat(linked.add(first)).isFalse();
	}
}
