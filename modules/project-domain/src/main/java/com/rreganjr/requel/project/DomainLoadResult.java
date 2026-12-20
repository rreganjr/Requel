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
 * What loading a domain file did (#514).
 *
 * @param key
 *            the domain's key
 * @param version
 *            the version in the file
 * @param outcome
 *            what happened
 * @param previousVersion
 *            the version that was loaded before, or null if none was
 */
public record DomainLoadResult(String key, int version, Outcome outcome, Integer previousVersion) {

	public enum Outcome {
		/** No domain had the key; the file's is stored. */
		LOADED,
		/** An older version had the key; it is removed and the file's stored. */
		REPLACED,
		/** The same version is loaded; nothing changed. */
		UNCHANGED,
		/** A newer version is loaded; nothing changed. */
		OLDER
	}
}
