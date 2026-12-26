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
 * A starter (#513, #514): goals, actors, stories, use cases with scenarios, glossary terms,
 * stakeholders without accounts, solution elements and their relationships (#645),
 * plus a tree of questions whose options each name a bundle of those entities. A domain is
 * written as a file and loaded, or edited in the app as a draft of that file (#646); it has no users, teams,
 * permissions or organization, and no project read, list or command returns it or its entities.
 */
public interface Domain extends ProjectOrDomain {

	/**
	 * @return the key the domain is known by, unique among domains, e.g. {@code web-application}
	 */
	String getKey();

	/**
	 * @return the version of the domain's content, from its file; a newer one replaces it
	 */
	int getDomainVersion();

	/**
	 * @return every question in the domain, the ones options raise included, in no set order
	 */
	List<DomainQuestion> getQuestions();

	/**
	 * @return the questions no option raises, in file order
	 */
	List<DomainQuestion> getTopLevelQuestions();

	/**
	 * #516: the base set, what every project the domain is added to gets: the domain's entities in
	 * no option's bundle, steps left out (a scenario brings its steps).
	 */
	java.util.Set<DomainBundleMember> getBaseSet();

	/**
	 * #516: a hidden domain is no longer offered for adding to a project; projects that have it,
	 * and their questions, keep working. Only a system administrator hides one.
	 */
	boolean isHidden();
}
