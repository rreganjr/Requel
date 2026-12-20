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
 * #516: what adding a domain to a project did.
 *
 * @param previousVersion
 *            the version the project had before, or null when it had none
 * @param created
 *            the entities the base set created
 * @param linked
 *            the project's entities the base set matched by name
 * @param questionsRaised
 *            the first questions raised as issues (one raised before is not raised again)
 */
public record DomainAddResult(String key, String name, int version, Integer previousVersion,
		Outcome outcome, int created, int linked, int questionsRaised) {

	public enum Outcome {
		/** The project didn't have the domain; it has it now. */
		ADDED,
		/** The project had an earlier version; the loaded one was applied. */
		UPDATED,
		/** The project has the loaded version already; nothing changed. */
		UNCHANGED
	}
}
