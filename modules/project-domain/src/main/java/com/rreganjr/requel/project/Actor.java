/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import java.util.Set;

/**
 * @author ron
 */
public interface Actor extends Reviewable, Keyed, GoalContainer, Comparable<Actor> {

	/**
	 * @return The referers/users of the actor.
	 */
	public Set<ActorContainer> getReferers();

	/**
	 * @return #611: whether the actor is a person or another system; a person until someone says
	 *         otherwise.
	 */
	public ActorKind getKind();

	/**
	 * @return #611: the kind someone (or a domain) chose, or null when nobody has. A domain update
	 *         fills in only a kind nobody chose, so a deliberate "person" is kept.
	 */
	public ActorKind getChosenKind();

}
