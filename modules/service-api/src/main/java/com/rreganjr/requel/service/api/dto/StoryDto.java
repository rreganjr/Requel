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

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * Story DTO. The list view omits goals and actors for efficiency;
 * the detail view includes them.
 *
 * @param id                story id
 * @param version           optimistic lock version
 * @param name              story name
 * @param text              story body text
 * @param storyType         "Success" or "Exception"
 * @param createdBy         display name of creator
 * @param primaryActorName  name of the primary actor, or null if none
 * @param goals             associated goals (detail view only)
 * @param actors            additional actors (detail view only)
 * @param referencedBy      containers that reference this story (detail view only)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record StoryDto(
        Long id,
        int version,
        String name,
        String text,
        String storyType,
        String createdBy,
        String primaryActorName,
        List<EntityReferenceDto> goals,
        List<EntityReferenceDto> actors,
        List<EntityReferenceDto> referencedBy,
        /** #501: the review status and approval; absent where a DTO is built without it. */
        ReviewDto review,
        /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
        String entityKey,
        /**
         * #578: the scenarios that realize the story (its acceptance criteria), in their order;
         * absent where a DTO is built without them.
         */
        List<EntityReferenceDto> scenarios
) {
    /** Without the #578 scenarios. */
    public StoryDto(Long id, int version, String name, String text, String storyType, String createdBy, String primaryActorName, List<EntityReferenceDto> goals, List<EntityReferenceDto> actors, List<EntityReferenceDto> referencedBy, ReviewDto review, String entityKey) {
        this(id, version, name, text, storyType, createdBy, primaryActorName, goals, actors, referencedBy, review, entityKey, null);
    }

    /** Without the #542 key. */
    public StoryDto(Long id, int version, String name, String text, String storyType, String createdBy, String primaryActorName, List<EntityReferenceDto> goals, List<EntityReferenceDto> actors, List<EntityReferenceDto> referencedBy, ReviewDto review) {
        this(id, version, name, text, storyType, createdBy, primaryActorName, goals, actors, referencedBy, review, null);
    }

    /** Without the review status (#501): the builders that don't need it. */
    public StoryDto(Long id, int version, String name, String text, String storyType, String createdBy, String primaryActorName, List<EntityReferenceDto> goals, List<EntityReferenceDto> actors, List<EntityReferenceDto> referencedBy) {
        this(id, version, name, text, storyType, createdBy, primaryActorName, goals, actors, referencedBy, null);
    }

}
