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
package com.rreganjr.requel.project.impl.repository.jpa;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.impl.DomainImpl;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * Reads domains (#514). Bundle members are looked up through the entity manager rather than
 * {@code ProjectRepository.findById}, which refuses an entity a domain owns.
 */
@Repository("domainRepository")
@Scope("singleton")
@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
public class JpaDomainRepository implements DomainRepository {

	@PersistenceContext
	private EntityManager entityManager;

	@Override
	public List<Domain> findDomains() {
		return new ArrayList<>(entityManager
				.createQuery("select d from DomainImpl d order by lower(d.name)", Domain.class)
				.getResultList());
	}

	@Override
	public Optional<Domain> findDomainByKey(String key) {
		if (key == null) {
			return Optional.empty();
		}
		return entityManager
				.createQuery("select d from DomainImpl d where d.domainKey = :key", Domain.class)
				.setParameter("key", key).getResultStream().findFirst();
	}

	@Override
	public Optional<ProjectOrDomainEntity> findBundleMember(Domain domain, DomainBundleMember member) {
		String entityName = member.entityType().entityClass().getSimpleName() + "Impl";
		return entityManager
				.createQuery("select e from " + entityName
						+ " e where e.id = :id and e.projectOrDomain = :domain",
						ProjectOrDomainEntity.class)
				.setParameter("id", member.entityId()).setParameter("domain", domain)
				.getResultStream().findFirst();
	}

	@Override
	public Optional<DomainOption> findOption(String key, String optionRef) {
		if (key == null || optionRef == null) {
			return Optional.empty();
		}
		return entityManager.createQuery("select o from DomainOptionImpl o join o.question q"
				+ " join q.domain d where d.domainKey = :key and o.optionRef = :ref", DomainOption.class)
				.setParameter("key", key).setParameter("ref", optionRef).getResultStream().findFirst();
	}

	@Override
	public java.util.Set<DomainBundleMember.DomainEntityType> findOptionBundleTypes(String key,
			String optionRef) {
		if (key == null || optionRef == null) {
			return java.util.Set.of();
		}
		return new java.util.LinkedHashSet<>(entityManager.createQuery(
				"select distinct e.entityType from DomainOptionImpl o join o.bundleEntries e"
						+ " join o.question q join q.domain d"
						+ " where d.domainKey = :key and o.optionRef = :ref",
				DomainBundleMember.DomainEntityType.class)
				.setParameter("key", key).setParameter("ref", optionRef).getResultList());
	}
}
