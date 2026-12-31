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
package com.rreganjr.requel.service.baseline;

/**
 * #649: the archive is of a project with another name, and the caller didn't say that's intended.
 * A 409 with its own code, so the app can ask and send it again.
 */
public class OtherProjectArchiveException extends RuntimeException {

	private static final long serialVersionUID = 1L;

	/** The {@code error} code of the 409. */
	public static final String CODE = "OTHER_PROJECT";

	OtherProjectArchiveException(String archiveProject, String project) {
		super("This is the baseline history of \"" + archiveProject + "\", not \"" + project + "\".");
	}
}
