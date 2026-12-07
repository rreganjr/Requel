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

/**
 * One answer to a domain question (#514): the entities it adds (its bundle) and the questions it
 * raises.
 */
public interface DomainOption {

	Long getId();

	DomainQuestion getQuestion();

	/**
	 * @return the option's place among its question's options, from 0
	 */
	int getOrdinal();

	String getText();

	/**
	 * #515: the option's name across versions: its {@code id} in the file, or its place in the file
	 * ({@code q1/o2/q1/o1}, counting from 1) when it has none. An id can't contain a slash, so the
	 * two never collide.
	 *
	 * @return the ref, or null for a row loaded before #515 that the loader hasn't filled yet
	 */
	String getOptionRef();

	/**
	 * @return the domain entities the option adds
	 */
	Set<DomainBundleMember> getBundle();

	/**
	 * @return the questions the option raises, in file order
	 */
	List<DomainQuestion> getRaisedQuestions();
}
