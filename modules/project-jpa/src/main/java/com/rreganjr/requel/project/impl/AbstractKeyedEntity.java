/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project.impl;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.EntityKeys;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.ProjectOrDomain;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlTransient;

/**
 * #542: the entities a key cites (goals, stories, actors, use cases, scenarios, steps and
 * glossary terms). The entity draws its own key when it is first saved, so every way of creating
 * one gets a key without a repository; an imported entity keeps the key its XML carries. Each
 * table has a unique constraint on (project, key), and a clash is retried by
 * {@link com.rreganjr.command.RetryOnLockFailuresCommandHandler}.
 */
@MappedSuperclass
@XmlTransient
public abstract class AbstractKeyedEntity extends AbstractReviewableEntity implements Keyed {
	static final long serialVersionUID = 0L;

	private String entityKey;

	protected AbstractKeyedEntity(ProjectOrDomain projectOrDomain, User createdBy, String name,
			String text) {
		super(projectOrDomain, createdBy, name, text);
	}

	protected AbstractKeyedEntity() {
		// for hibernate
	}

	@Override
	@Column(name = "entity_key", length = EntityKeys.MAX_LENGTH, updatable = false)
	@XmlAttribute(name = "key")
	public String getEntityKey() {
		return entityKey;
	}

	/** For Hibernate and the import; a key never changes once the entity is saved. */
	public void setEntityKey(String entityKey) {
		this.entityKey = entityKey;
	}

	@PrePersist
	protected void assignEntityKey() {
		if (entityKey == null) {
			entityKey = EntityKeys.next(EntityKeys.prefixFor(this));
		}
	}
}
