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

import com.rreganjr.platform.identity.User;

/**
 * Loads a domain file (#514): validates it, then stores it, replaces an older version, or leaves
 * the loaded one alone.
 */
public interface DomainLoader {

	/**
	 * @param xml
	 *            the domain file
	 * @param loadedBy
	 *            the user the domain's entities are created by
	 * @return what the load did
	 * @throws InvalidDomainFileException
	 *             if the file is invalid; nothing is stored
	 */
	DomainLoadResult load(byte[] xml, User loadedBy);
}
