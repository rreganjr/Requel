/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025, 2026 Ron Regan Jr. All Rights Reserved.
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

import com.rreganjr.platform.CreatedEntity;
import com.rreganjr.platform.domain.Describable;
import com.rreganjr.platform.domain.NamedEntity;
import com.rreganjr.requel.annotation.Annotatable;

/**
 * @author ron
 */
public interface ProjectOrDomainEntity extends NamedEntity, Annotatable, CreatedEntity, Describable {

	/**
	 * @return the persistent identity of this entity.
	 */
	public Long getId();

	/**
	 * @return the optimistic-lock version; incremented on each user-initiated modification.
	 */
	public int getVersion();

	/**
	 * @return the project or domain that the entity is attached to.
	 */
	public ProjectOrDomain getProjectOrDomain();

	/**
	 * This is a hack because there is no way to generate a sensibly unique id
	 * for entities from the AbstractProjectOrDomainEntity.
	 * 
	 * @return a string appropriate for the xml id
	 */
	public String getXmlId();

	/**
	 * @return The terms in the glossary that this entity refers to
	 */
	public Set<GlossaryTerm> getGlossaryTerms();

	/**
	 * This is a hack to get the most specific entity interface of a domain
	 * object, even when it is proxied.
	 * 
	 * @return
	 */
	public Class<?> getProjectOrDomainEntityInterface();

	/**
	 * Compare two project entities by their description, then by their key, so a sorted set keeps two
	 * items that read the same (#653): two model elements can have one name in a project, such as an
	 * "API" container in each of two systems. The key never changes. An id is only set when the item
	 * is saved, so ordering by it could move an item that is already in a set.
	 */
	public static class ProjectOrDomainEntityComparator implements
			Comparator<ProjectOrDomainEntity> {

		private static final Comparator<ProjectOrDomainEntity> BY_KEY_THEN_ID = Comparator
				.comparing(ProjectOrDomainEntityComparator::key,
						Comparator.nullsLast(Comparator.<String>naturalOrder()))
				.thenComparing(ProjectOrDomainEntity::getId,
						Comparator.nullsLast(Comparator.<Long>naturalOrder()));

		@Override
		public int compare(ProjectOrDomainEntity o1, ProjectOrDomainEntity o2) {
			if ((o1 == null) || (o2 == null)) {
				if (o1 == null) {
					return -1;
				} else {
					return 1;
				}
			}
			int byDescription = o1.getDescription().compareTo(o2.getDescription());
			if (byDescription != 0) {
				return byDescription;
			}
			if (key(o1) == null && key(o2) == null && o1.getId() == null && o2.getId() == null) {
				return Integer.compare(System.identityHashCode(o1), System.identityHashCode(o2));
			}
			return BY_KEY_THEN_ID.compare(o1, o2);
		}

		private static String key(ProjectOrDomainEntity entity) {
			return entity instanceof Keyed keyed ? keyed.getEntityKey() : null;
		}
	}
}
