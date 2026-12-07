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
import java.util.Optional;

/**
 * Reads domains (#514). Loading and replacing them is the domain loader's job.
 */
public interface DomainRepository {

	/**
	 * @return every domain, by name
	 */
	List<Domain> findDomains();

	/**
	 * @return the domain with the key, if one is loaded
	 */
	Optional<Domain> findDomainByKey(String key);

	/**
	 * @return the domain entity a bundle member names, or empty if it is gone
	 */
	Optional<ProjectOrDomainEntity> findBundleMember(Domain domain, DomainBundleMember member);

	/**
	 * #515: the option of the loaded domain with the key that has the ref.
	 *
	 * @return the option, or empty when no domain has the key or its loaded version has no such
	 *         option
	 */
	Optional<DomainOption> findOption(String key, String optionRef);

	/**
	 * #515: the entity types in that option's bundle, read without loading the option, for an
	 * authorization check that may run outside a transaction.
	 */
	java.util.Set<DomainBundleMember.DomainEntityType> findOptionBundleTypes(String key,
			String optionRef);
}
