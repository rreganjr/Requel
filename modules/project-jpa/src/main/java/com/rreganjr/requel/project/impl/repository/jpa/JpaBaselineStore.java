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

import java.util.Collections;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.impl.BaselineContentImpl;
import com.rreganjr.requel.project.impl.BaselineImpl;

/**
 * #500: the JPA {@link BaselineStore}.
 */
@Repository("baselineStore")
@Scope("singleton")
@Transactional(propagation = Propagation.REQUIRED)
public class JpaBaselineStore implements BaselineStore {

	@PersistenceContext
	private EntityManager entityManager;

	@Override
	public Baseline save(Long projectId, String name, BaselineTrigger trigger, User createdBy,
			String contentFingerprint, String exportSha256, byte[] xmlGz) {
		BaselineImpl baseline = new BaselineImpl(projectId, name, trigger, createdBy,
				contentFingerprint, exportSha256, xmlGz.length);
		entityManager.persist(baseline);
		entityManager.flush();
		entityManager.persist(new BaselineContentImpl(baseline.getId(), xmlGz));
		return baseline;
	}

	@Override
	public Baseline importBaseline(Long projectId, ImportedBaseline imported) {
		BaselineImpl baseline = new BaselineImpl(projectId, imported);
		entityManager.persist(baseline);
		entityManager.flush();
		BaselineContentImpl content = new BaselineContentImpl(baseline.getId(), imported.xmlGz());
		entityManager.persist(content);
		entityManager.flush();
		// An import stores many; let go of each one's bytes.
		entityManager.detach(content);
		return baseline;
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Optional<Baseline> find(Long projectId, Long id) {
		return findImpl(projectId, id).map(Baseline.class::cast);
	}

	private Optional<BaselineImpl> findImpl(Long projectId, Long id) {
		if (projectId == null || id == null) {
			return Optional.empty();
		}
		BaselineImpl found = entityManager.find(BaselineImpl.class, id);
		return (found != null && projectId.equals(found.getProjectId())) ? Optional.of(found)
				: Optional.empty();
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public List<Baseline> list(Long projectId) {
		if (projectId == null) {
			return Collections.emptyList();
		}
		return List.copyOf(entityManager.createQuery(
				"select b from BaselineImpl b where b.projectId = :projectId "
						+ "order by b.dateCreated desc, b.id desc",
				BaselineImpl.class).setParameter("projectId", projectId).getResultList());
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Optional<Baseline> latest(Long projectId) {
		if (projectId == null) {
			return Optional.empty();
		}
		return entityManager.createQuery(
				"select b from BaselineImpl b where b.projectId = :projectId "
						+ "order by b.dateCreated desc, b.id desc",
				BaselineImpl.class).setParameter("projectId", projectId).setMaxResults(1)
				.getResultList().stream().findFirst().map(Baseline.class::cast);
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Optional<byte[]> readXmlGz(Long projectId, Long id) {
		if (findImpl(projectId, id).isEmpty()) {
			return Optional.empty();
		}
		// The bytes and not the entity, which would stay in memory: exporting the history reads all.
		return entityManager.createQuery(
				"select c.xmlGz from BaselineContentImpl c where c.baselineId = :id", byte[].class)
				.setParameter("id", id).getResultList().stream().findFirst();
	}

	@Override
	public Optional<Baseline> rename(Long projectId, Long id, String name) {
		Optional<BaselineImpl> found = findImpl(projectId, id);
		found.ifPresent(b -> b.setName(name));
		return found.map(Baseline.class::cast);
	}

	@Override
	public boolean delete(Long projectId, Long id) {
		Optional<BaselineImpl> found = findImpl(projectId, id);
		if (found.isEmpty()) {
			return false;
		}
		deleteByIds(List.of(id));
		return true;
	}

	@Override
	public int pruneAutomatic(Long projectId, int keep, Long justTaken) {
		if (projectId == null) {
			return 0;
		}
		List<Long> automatic = entityManager.createQuery(
				"select b.id from BaselineImpl b where b.projectId = :projectId and b.name is null "
						+ "order by b.dateCreated desc, b.id desc",
				Long.class).setParameter("projectId", projectId).getResultList();
		if (automatic.size() <= Math.max(keep, 0)) {
			return 0;
		}
		List<Long> doomed = automatic.subList(Math.max(keep, 0), automatic.size()).stream()
				.filter(id -> !id.equals(justTaken)).toList();
		return doomed.isEmpty() ? 0 : deleteByIds(doomed);
	}

	@Override
	public int deleteForProject(Long projectId) {
		if (projectId == null) {
			return 0;
		}
		List<Long> ids = entityManager.createQuery(
				"select b.id from BaselineImpl b where b.projectId = :projectId", Long.class)
				.setParameter("projectId", projectId).getResultList();
		return ids.isEmpty() ? 0 : deleteByIds(ids);
	}

	/** Contents first: on MySQL they carry the foreign key to the baseline. */
	private int deleteByIds(List<Long> ids) {
		entityManager.createQuery("delete from BaselineContentImpl c where c.baselineId in :ids")
				.setParameter("ids", ids).executeUpdate();
		return entityManager.createQuery("delete from BaselineImpl b where b.id in :ids")
				.setParameter("ids", ids).executeUpdate();
	}
}
