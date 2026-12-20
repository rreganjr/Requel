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
public interface Story extends Reviewable, Keyed, GoalContainer, ActorContainer, Comparable<Story> {

	/**
	 * @return the primary actor for this story, or null if none is set
	 */
	Actor getPrimaryActor();

	/**
	 * Set the primary actor for this story.
	 *
	 * @param actor the actor to set as primary, or null to clear
	 */
	void setPrimaryActor(Actor actor);

	/**
	 * Return the project entities that have a direct reference to this story.
	 * 
	 * @return
	 */
	public Set<StoryContainer> getReferers();

	/**
	 * #578: the scenarios that realize this story, in the order they were added: its acceptance
	 * criteria.
	 */
	public java.util.List<Scenario> getScenarios();

	/**
	 * @return The type of story: Success or Exceptional
	 */
	public StoryType getStoryType();

	/**
	 * Set the type of story.
	 * 
	 * @param storyType
	 */
	public void setStoryType(StoryType storyType);

}
