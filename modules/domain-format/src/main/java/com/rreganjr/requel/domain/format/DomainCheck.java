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
package com.rreganjr.requel.domain.format;

import java.util.List;

/**
 * The result of checking a domain file (#517).
 *
 * @param key
 *            the domain's key, or null if the file doesn't give one
 * @param version
 *            the domain's version, or null if the file doesn't give one
 * @param problems
 *            every problem found, by line
 */
public record DomainCheck(String key, Integer version, List<DomainProblem> problems) {

	public DomainCheck {
		problems = List.copyOf(problems);
	}

	/**
	 * @return true if the file has no problems
	 */
	public boolean valid() {
		return problems.isEmpty();
	}
}
