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

import java.util.List;
import java.util.Set;

import com.rreganjr.platform.identity.User;

/**
 * #516: adds domains to projects, and hides them.
 */
public interface DomainApplier {

	/**
	 * Add the loaded domain to the project: copy its base set (matching by name and filling gaps,
	 * as choosing an option does), raise its first questions, and record it. The version the
	 * project has already changes nothing; an earlier one is brought up to the loaded one.
	 *
	 * @param expectedVersion
	 *            the version the user reviewed, or null to add whichever version is loaded (#644)
	 * @throws IllegalArgumentException
	 *             when no domain has the key, or it is hidden
	 * @throws DomainVersionChangedException
	 *             when the loaded version isn't {@code expectedVersion}
	 */
	DomainAddResult add(Project project, String domainKey, Integer expectedVersion, User by)
			throws Exception;

	/**
	 * The entity types adding the domain may create, for an authorization check made before it
	 * runs; empty when no domain has the key.
	 */
	Set<Class<?>> typesAddedBy(String domainKey);

	/** The domains the project has, by name. */
	List<AppliedDomain> appliedDomains(Project project);

	/** Record a domain on the project as it was (import), whether or not the server has it. */
	void restore(Project project, AppliedDomain applied);

	/**
	 * Hide or show a domain.
	 *
	 * @return true when the flag changed
	 * @throws IllegalArgumentException
	 *             when no domain has the key
	 */
	boolean setHidden(String domainKey, boolean hidden);
}
