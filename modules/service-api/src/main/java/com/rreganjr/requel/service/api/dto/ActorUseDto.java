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
package com.rreganjr.requel.service.api.dto;

/**
 * #630: a use case or story an actor takes part in, and how. When both are true it is one use, and
 * removing the additional actor leaves the primary one.
 *
 * @param entityType {@code UseCase} or {@code Story}
 * @param entityKey  the key it is cited by, such as UC-7Q2K9M
 * @param primary    the actor is its primary actor
 * @param additional the actor is one of its additional actors
 */
public record ActorUseDto(
        String entityType,
        Long id,
        String name,
        String entityKey,
        boolean primary,
        boolean additional
) {
}
