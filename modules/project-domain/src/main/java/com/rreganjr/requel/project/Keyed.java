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
 * #542: an entity a commit, test, task list or emitted spec can cite by a short key, such as
 * {@code GO-7Q2K9M}. The key is set when the entity is first saved and never changes after that.
 *
 * @see EntityKeys
 */
public interface Keyed {

	/**
	 * @return the entity's key, a two-letter type prefix, a hyphen and six Crockford base32
	 *         characters; null only before the entity is first saved.
	 */
	String getEntityKey();
}
