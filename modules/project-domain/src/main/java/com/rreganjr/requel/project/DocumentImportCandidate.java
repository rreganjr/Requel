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

/**
 * #503: one requirement the AI provider extracted from an imported document. The payload is the
 * extraction's JSON for it (name, text, the type's own fields); an edit the reviewer made is kept
 * beside it rather than over it.
 */
public interface DocumentImportCandidate {

	Long getId();

	Long getSessionId();

	/** Its position in the session. */
	int getOrdinal();

	/** {@code Goal}, {@code Story}, {@code Actor}, {@code UseCase} or {@code GlossaryTerm}. */
	String getEntityType();

	String getPayloadJson();

	/** The reviewer's edited payload, or null. */
	String getEditedPayloadJson();

	/** {@code <type>:<normalized name>}: the source link's fragment. */
	String getFragment();

	/** The document's words it came from; empty for a proposal the model inferred (#511). */
	String getFragmentText();

	/** #511: for an inferred proposal, the assumption the model made; otherwise null. */
	String getAssumption();

	/** The existing entity of its type with its name, when there is one. */
	Long getMatchedEntityId();

	ImportCandidateDecision getDecision();

	/** The apply's outcome: CREATED, UPDATED, UNCHANGED, CONFLICT, AMBIGUOUS, REFUSED or FAILED. */
	String getApplyStatus();

	/** Why the apply refused or failed it. */
	String getApplyMessage();

	/** The entity the apply created or updated. */
	Long getAppliedEntityId();
}
