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

/**
 * A domain file that can't be loaded (#514): it fails {@code domain.xsd}, or names an entity it
 * doesn't define. Nothing from the file is stored.
 */
public class InvalidDomainFileException extends IllegalArgumentException {
	private static final long serialVersionUID = 1L;

	private final List<String> problems;

	public InvalidDomainFileException(List<String> problems) {
		super("The domain file is invalid: " + String.join("; ", problems));
		this.problems = List.copyOf(problems);
	}

	/**
	 * @return every problem found, in file order
	 */
	public List<String> problems() {
		return problems;
	}
}
