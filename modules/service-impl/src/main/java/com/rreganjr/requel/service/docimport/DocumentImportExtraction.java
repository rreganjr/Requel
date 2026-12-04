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
package com.rreganjr.requel.service.docimport;

import java.util.Optional;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.Project;

/**
 * #503: the AI side of a document import, implemented where the assistant runs live
 * (requel-app). Without an implementation, imports are off.
 */
public interface DocumentImportExtraction {

	/** The state of an extraction run, as the assistant run records it. */
	record RunState(String status, String errorSummary) {
	}

	/** Null when an extraction can run in {@code project}; otherwise why not, for the user. */
	String unavailableReason(Project project);

	/**
	 * Queue the extraction of {@code session} on behalf of {@code user}. The run starts when the
	 * caller's transaction commits.
	 *
	 * @return the run's id, or null when it could not be queued
	 */
	String start(DocumentImportSession session, User user);

	/** The latest extraction run of the session, if there is one. */
	Optional<RunState> runState(Long sessionId);
}
