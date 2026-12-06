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
package com.rreganjr.requel.ai;

import java.util.List;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.requel.assistant.core.definition.ProjectOrganizations;

/**
 * Issue #370: projects and their organizations from the project model, for the organization layer
 * of assistant definitions.
 */
@Repository
@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
public class JpaProjectOrganizations implements ProjectOrganizations {

	@PersistenceContext
	private EntityManager entityManager;

	@Override
	public Long organizationOf(Long projectId) {
		List<Long> ids = entityManager.createQuery("select o.id from ProjectImpl p"
				+ " join p.organization o where p.id = :id", Long.class)
				.setParameter("id", projectId).getResultList();
		return ids.isEmpty() ? null : ids.get(0);
	}

	@Override
	public List<ProjectRef> projectsIn(Long organizationId) {
		return entityManager.createQuery("select p.id, p.name from ProjectImpl p"
				+ " where p.organization.id = :id order by p.name", Object[].class)
				.setParameter("id", organizationId).getResultList().stream()
				.map(row -> new ProjectRef((Long) row[0], (String) row[1])).toList();
	}
}
