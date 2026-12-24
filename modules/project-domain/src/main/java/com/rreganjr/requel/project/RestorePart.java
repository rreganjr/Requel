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
 * #610: the project settings a restore over the project replaces only when asked to. The
 * requirements content is always restored whole; without one of these the project keeps what it
 * has now.
 */
public enum RestorePart {
	/** Stakeholders, their teams and their project permissions: who can open the project. */
	STAKEHOLDERS,
	/** The organization the project belongs to. */
	ORGANIZATION,
	/** The project's own AI definitions (its overrides of the bundled ones, and its additions). */
	AI_DEFINITIONS,
	/** The words added to the project's dictionary. */
	DICTIONARY,
	/** The assistant findings someone chose to ignore. */
	IGNORED_FINDINGS
}
