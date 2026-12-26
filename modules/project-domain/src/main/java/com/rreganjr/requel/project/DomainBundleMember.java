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

import java.util.Locale;
import java.util.Optional;

/**
 * A domain entity in an option's bundle (#514), by type and id.
 *
 * @param entityType
 *            the entity's type
 * @param entityId
 *            the entity's id
 */
public record DomainBundleMember(DomainEntityType entityType, Long entityId) {

	/**
	 * The entity types a bundle can hold. A step comes with its scenario, so it isn't one.
	 */
	public enum DomainEntityType {
		GOAL(Goal.class), ACTOR(Actor.class), STORY(Story.class), USE_CASE(UseCase.class),
		SCENARIO(Scenario.class), GLOSSARY_TERM(GlossaryTerm.class),
		/** #645: a stakeholder without an account; a domain never holds a user's. */
		STAKEHOLDER(NonUserStakeholder.class), SOLUTION_ELEMENT(SolutionElement.class),
		MODEL_RELATIONSHIP(ModelRelationship.class);

		private final Class<? extends ProjectOrDomainEntity> entityClass;

		DomainEntityType(Class<? extends ProjectOrDomainEntity> entityClass) {
			this.entityClass = entityClass;
		}

		public Class<? extends ProjectOrDomainEntity> entityClass() {
			return entityClass;
		}

		/**
		 * @return the type of an entity, or empty for one a bundle can't hold (a step, a user's stakeholder)
		 */
		public static Optional<DomainEntityType> of(Object entity) {
			if (entity instanceof Step && !(entity instanceof Scenario)) {
				return Optional.empty();
			}
			for (DomainEntityType type : values()) {
				if (type.entityClass.isInstance(entity)) {
					return Optional.of(type);
				}
			}
			return Optional.empty();
		}

		public static Optional<DomainEntityType> parse(String value) {
			if (value == null) {
				return Optional.empty();
			}
			try {
				return Optional.of(valueOf(value.trim().toUpperCase(Locale.ROOT)));
			} catch (IllegalArgumentException e) {
				return Optional.empty();
			}
		}
	}
}
