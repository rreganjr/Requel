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

import java.util.Locale;

/**
 * #611: what an actor is. It changes how the actor is drawn in the C4 views and exports, not what
 * it can do: either kind can act in steps and use cases.
 */
public enum ActorKind {

	/** Someone who uses the solution; a person in C4. */
	PERSON,
	/** Another system or organization the solution works with; an external software system in C4. */
	SYSTEM;

	/** The kind for a name, any case. */
	public static ActorKind parse(String text) {
		if (text != null && !text.isBlank()) {
			try {
				return valueOf(text.strip().toUpperCase(Locale.ROOT));
			} catch (IllegalArgumentException e) {
				// reported below
			}
		}
		throw new IllegalArgumentException("Unknown actor kind " + text + ": expected PERSON or SYSTEM");
	}
}
