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
 * Lightweight cross-entity pointer. Reused wherever entities reference other
 * entities — goals, actors, stories, containers, referers, etc.
 *
 * @param entityType  simple type name (e.g. "Goal", "Story", "Actor", "Project")
 * @param id          entity id
 * @param name        display name
 */
public record EntityReferenceDto(
        String entityType,
        Long id,
        String name,
        /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
        String entityKey
) {
    /** Without the #542 key. */
    public EntityReferenceDto(String entityType, Long id, String name) {
        this(entityType, id, name, null);
    }

}
