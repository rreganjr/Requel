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

import com.rreganjr.platform.identity.User;

/**
 * #503: a document being imported into a project: its text, the candidates the AI provider
 * extracted from it, and the reviewer's decisions. Keyed by project id (no foreign key), like
 * baselines; DeleteProject removes a project's sessions through {@link DocumentImportStore}.
 */
public interface DocumentImportSession {

	Long getId();

	Long getProjectId();

	/** The document's title: the source's external id when it is applied. */
	String getSourceTitle();

	/** The uploaded file's name, or null for pasted text. */
	String getFileName();

	/** #511: whether the run extracts from a document or proposes from an idea. */
	ImportMode getMode();

	/** {@code text/plain} or {@code text/markdown}. */
	String getMediaType();

	String getText();

	DocumentImportStatus getStatus();

	/** The extraction run, once queued. */
	String getRunId();

	/** Why extraction failed, for a {@code FAILED} session. */
	String getErrorSummary();

	/** The model's warnings about the document, as a JSON array of strings, or null. */
	String getWarningsJson();

	/** Who started it (null if that user was removed). */
	User getCreatedBy();

	Date getDateCreated();

	Date getDateUpdated();

	/** The candidates, in the order they were extracted. */
	List<DocumentImportCandidate> getCandidates();
}
