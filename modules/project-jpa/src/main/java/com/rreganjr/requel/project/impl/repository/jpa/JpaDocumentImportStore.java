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
import java.util.Date;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.ImportCandidateDecision;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.impl.DocumentImportCandidateImpl;
import com.rreganjr.requel.project.impl.DocumentImportSessionImpl;

/**
 * #503: JPA-backed {@link DocumentImportStore}.
 */
@Repository("documentImportStore")
@Scope("singleton")
@Transactional(propagation = Propagation.REQUIRED)
public class JpaDocumentImportStore implements DocumentImportStore {

	@PersistenceContext
	private EntityManager entityManager;

	@Override
	public DocumentImportSession create(Long projectId, ImportMode mode, String sourceTitle,
			String fileName, String mediaType, String text, User createdBy) {
		DocumentImportSessionImpl session = new DocumentImportSessionImpl(projectId, mode,
				sourceTitle, fileName, mediaType, text, createdBy);
		entityManager.persist(session);
		entityManager.flush();
		return session;
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Optional<DocumentImportSession> find(Long sessionId) {
		return findImpl(sessionId).map(DocumentImportSession.class::cast);
	}

	private Optional<DocumentImportSessionImpl> findImpl(Long sessionId) {
		return sessionId == null ? Optional.empty()
				: Optional.ofNullable(entityManager.find(DocumentImportSessionImpl.class, sessionId));
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public List<DocumentImportSession> list(Long projectId) {
		if (projectId == null) {
			return Collections.emptyList();
		}
		return List.copyOf(entityManager.createQuery(
				"select s from DocumentImportSessionImpl s where s.projectId = :projectId "
						+ "order by s.dateCreated desc, s.id desc",
				DocumentImportSessionImpl.class).setParameter("projectId", projectId)
				.getResultList());
	}

	@Override
	public void setRunId(Long sessionId, String runId) {
		findImpl(sessionId).ifPresent(s -> s.setRunId(runId));
	}

	@Override
	public void ready(Long sessionId, List<CandidateSpec> candidates, String warningsJson) {
		DocumentImportSessionImpl session = findImpl(sessionId).orElse(null);
		if (session == null) {
			return;
		}
		session.getCandidateImpls().clear();
		entityManager.flush();
		int ordinal = 0;
		for (CandidateSpec spec : candidates) {
			session.getCandidateImpls().add(new DocumentImportCandidateImpl(session, ordinal++,
					spec.entityType(), spec.payloadJson(), spec.fragment(), spec.fragmentText(),
					spec.matchedEntityId(), truncate(spec.assumption(), 2000)));
		}
		session.setErrorSummary(null);
		session.setWarningsJson(warningsJson);
		session.changeStatus(DocumentImportStatus.READY);
		entityManager.flush();
	}

	@Override
	public void fail(Long sessionId, String errorSummary) {
		findImpl(sessionId).ifPresent(s -> {
			s.setErrorSummary(errorSummary == null || errorSummary.length() <= 1000 ? errorSummary
					: errorSummary.substring(0, 997) + "...");
			s.changeStatus(DocumentImportStatus.FAILED);
		});
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Optional<DocumentImportCandidate> findCandidate(Long candidateId) {
		return candidateId == null ? Optional.empty()
				: Optional.ofNullable(entityManager.find(DocumentImportCandidateImpl.class,
						candidateId));
	}

	@Override
	public Optional<DocumentImportCandidate> decide(Long candidateId,
			ImportCandidateDecision decision, String editedPayloadJson) {
		DocumentImportCandidateImpl candidate = candidateId == null ? null
				: entityManager.find(DocumentImportCandidateImpl.class, candidateId);
		if (candidate == null) {
			return Optional.empty();
		}
		candidate.setDecision(decision);
		if (editedPayloadJson != null) {
			candidate.setEditedPayloadJson(editedPayloadJson);
		}
		candidate.getSession().touch();
		return Optional.of(candidate);
	}

	@Override
	public void recordApply(Long candidateId, String applyStatus, String applyMessage,
			Long appliedEntityId) {
		DocumentImportCandidateImpl candidate = candidateId == null ? null
				: entityManager.find(DocumentImportCandidateImpl.class, candidateId);
		if (candidate != null) {
			candidate.setApplyStatus(applyStatus);
			candidate.setApplyMessage(applyMessage == null || applyMessage.length() <= 1000
					? applyMessage : applyMessage.substring(0, 997) + "...");
			candidate.setAppliedEntityId(appliedEntityId);
		}
	}

	@Override
	public void markApplied(Long candidateId) {
		DocumentImportCandidateImpl candidate = candidateId == null ? null
				: entityManager.find(DocumentImportCandidateImpl.class, candidateId);
		if (candidate != null) {
			candidate.setDecision(ImportCandidateDecision.APPLIED);
			candidate.getSession().touch();
		}
	}

	@Override
	public void setStatus(Long sessionId, DocumentImportStatus status) {
		findImpl(sessionId).ifPresent(s -> s.changeStatus(status));
	}

	@Override
	public boolean delete(Long sessionId) {
		Optional<DocumentImportSessionImpl> found = findImpl(sessionId);
		found.ifPresent(entityManager::remove);
		return found.isPresent();
	}

	@Override
	public int deleteForProject(Long projectId) {
		if (projectId == null) {
			return 0;
		}
		return deleteAll(entityManager.createQuery(
				"select s from DocumentImportSessionImpl s where s.projectId = :projectId",
				DocumentImportSessionImpl.class).setParameter("projectId", projectId)
				.getResultList());
	}

	@Override
	public int deleteUpdatedBefore(Date cutoff) {
		return deleteAll(entityManager.createQuery(
				"select s from DocumentImportSessionImpl s where s.dateUpdated < :cutoff",
				DocumentImportSessionImpl.class).setParameter("cutoff", cutoff).getResultList());
	}

	private static String truncate(String value, int max) {
		return value == null || value.length() <= max ? value : value.substring(0, max - 3) + "...";
	}

	/** Through the entity manager, so the candidates go with each session. */
	private int deleteAll(List<DocumentImportSessionImpl> sessions) {
		sessions.forEach(entityManager::remove);
		entityManager.flush();
		return sessions.size();
	}
}
