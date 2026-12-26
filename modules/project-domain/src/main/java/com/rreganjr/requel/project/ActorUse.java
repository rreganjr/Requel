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
 * #630: one use case or story an actor takes part in, and how. An actor can be both its primary actor
 * and one of its additional actors, and is still one use.
 *
 * @param entityType {@link #USE_CASE} or {@link #STORY}; the two number their items separately, so an
 *                   id alone doesn't say which item it is
 * @param primary    it is the item's primary actor
 * @param additional it is one of the item's additional actors
 */
public record ActorUse(Long actorId, String entityType, Long id, String name, String entityKey,
		boolean primary, boolean additional) {

	public static final String USE_CASE = "UseCase";
	public static final String STORY = "Story";
}
