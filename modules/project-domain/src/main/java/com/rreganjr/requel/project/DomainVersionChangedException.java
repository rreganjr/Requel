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
 * #644: the domain was reviewed at one version and the server now has another, so it isn't added
 * until the new one has been reviewed. Nothing has changed in the project. A 409 with its own code,
 * so the app can ask for that review.
 */
public class DomainVersionChangedException extends RuntimeException {
	private static final long serialVersionUID = 1L;

	/** The {@code error} code of the 409. */
	public static final String CODE = "DOMAIN_VERSION_CHANGED";

	public DomainVersionChangedException(String domainName, int expectedVersion, int version) {
		super("\"" + domainName + "\" is now version " + version + ", not the version "
				+ expectedVersion + " that was reviewed. Review it again before adding it.");
	}
}
