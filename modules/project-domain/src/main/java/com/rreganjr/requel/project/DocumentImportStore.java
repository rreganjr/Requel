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

import java.util.Date;
import java.util.List;
import java.util.Optional;

import com.rreganjr.platform.identity.User;

/**
 * #503: the document import sessions of each project. The interface is in the domain so the
 * import service (service-impl), the extraction's result handler (requel-app) and DeleteProject
 * (project-jpa) share it.
 */
public interface DocumentImportStore {

	/** A candidate to store, from the extraction. */
	record CandidateSpec(String entityType, String payloadJson, String fragment,
			String fragmentText, Long matchedEntityId, String assumption) {

		/** An extracted candidate (#503): no assumption. */
		public CandidateSpec(String entityType, String payloadJson, String fragment,
				String fragmentText, Long matchedEntityId) {
			this(entityType, payloadJson, fragment, fragmentText, matchedEntityId, null);
		}
	}

	/** Start a session, {@code EXTRACTING}. */
	DocumentImportSession create(Long projectId, ImportMode mode, String sourceTitle,
			String fileName, String mediaType, String text, User createdBy);

	Optional<DocumentImportSession> find(Long sessionId);

	/** The project's sessions, newest first. */
	List<DocumentImportSession> list(Long projectId);

	/** Record the extraction run's id. */
	void setRunId(Long sessionId, String runId);

	/**
	 * Replace the session's candidates with the extraction's and make it {@code READY}.
	 *
	 * @param warningsJson the model's warnings, a JSON array of strings, or null
	 */
	void ready(Long sessionId, List<CandidateSpec> candidates, String warningsJson);

	/** Mark the session {@code FAILED}, with why. */
	void fail(Long sessionId, String errorSummary);

	Optional<DocumentImportCandidate> findCandidate(Long candidateId);

	/** Record a decision, and the reviewer's edited payload (null keeps the current one). */
	Optional<DocumentImportCandidate> decide(Long candidateId, ImportCandidateDecision decision,
			String editedPayloadJson);

	/** Record a candidate's apply outcome. */
	void recordApply(Long candidateId, String applyStatus, String applyMessage,
			Long appliedEntityId);

	/** #619: mark a candidate {@code APPLIED}, so a later apply of its session leaves it alone. */
	void markApplied(Long candidateId);

	void setStatus(Long sessionId, DocumentImportStatus status);

	/** @return true if the session was deleted. */
	boolean delete(Long sessionId);

	/** Delete every session of a project, when the project is deleted. */
	int deleteForProject(Long projectId);

	/** Delete the sessions last updated before {@code cutoff}: the retention job. */
	int deleteUpdatedBefore(Date cutoff);
}
