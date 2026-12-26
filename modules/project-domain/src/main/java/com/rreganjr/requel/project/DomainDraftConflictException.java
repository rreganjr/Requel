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
 * #646: a domain draft can't be saved or published as things are now, and the author has to look at
 * something first. Nothing has changed. A 409 with its own code, so the editor can say what.
 */
public class DomainDraftConflictException extends RuntimeException {
	private static final long serialVersionUID = 1L;

	/** Another version of the domain was loaded since the draft started. */
	public static final String OUTDATED = "DOMAIN_DRAFT_OUTDATED";

	/** Projects have open questions about an answer the draft changes, and nobody said what becomes of them. */
	public static final String UNDECIDED = "DOMAIN_DRAFT_UNDECIDED";

	private final String code;

	private DomainDraftConflictException(String code, String message) {
		super(message);
		this.code = code;
	}

	public static DomainDraftConflictException outdated(String domainName, int baseVersion, int loadedVersion) {
		return new DomainDraftConflictException(OUTDATED, "\"" + domainName + "\" is now version " + loadedVersion
				+ ", and these changes were made to version " + baseVersion + ".");
	}

	public static DomainDraftConflictException undecided(String answer) {
		return new DomainDraftConflictException(UNDECIDED, "Projects have an open question about the answer \"" + answer
				+ "\". Say what happens to it, then publish again.");
	}

	public String getCode() {
		return code;
	}
}
