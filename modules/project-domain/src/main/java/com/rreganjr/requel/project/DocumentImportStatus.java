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
 * #503: where a document import stands. Sessions that are applied cleanly or discarded are
 * deleted, so {@code APPLIED} is only seen on one an apply left with a candidate to resolve. A
 * session kept because candidates are still to review (#619) stays {@code READY}.
 */
public enum DocumentImportStatus {
	/** The AI provider is extracting candidates from the document. */
	EXTRACTING,
	/** Candidates are ready for review. */
	READY,
	/** Extraction failed; the error summary says why. */
	FAILED,
	/** Applied, with at least one candidate left in conflict or ambiguous. */
	APPLIED
}
