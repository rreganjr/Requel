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
 * Actor DTO. The list view omits goals and referencedBy for efficiency;
 * the detail view includes them.
 *
 * @param id                   actor id
 * @param version              optimistic lock version
 * @param name                 actor name
 * @param text                 actor description/body text
 * @param createdBy            display name of creator
 * @param goals                associated goals (detail view only)
 * @param referencedByUseCases use cases this actor is in, as primary or additional actor (detail view only)
 * @param referencedByStories  stories this actor is in, as primary or additional actor (detail view only)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ActorDto(
        Long id,
        int version,
        String name,
        String text,
        String createdBy,
        List<EntityReferenceDto> goals,
        List<EntityReferenceDto> referencedByUseCases,
        List<EntityReferenceDto> referencedByStories,
        /** #501: the review status and approval; absent where a DTO is built without it. */
        ReviewDto review,
        /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
        String entityKey,
        /** #611: PERSON or SYSTEM. */
        String kind,
        /** #630: the use cases, then the stories, it takes part in, with its role in each (detail only). */
        List<ActorUseDto> uses,
        /** #630: how many use cases it is in, on the list and the detail read. */
        Integer useCaseCount,
        /** #630: how many stories it is in, on the list and the detail read. */
        Integer storyCount
) {
    /** Without the #630 uses. */
    public ActorDto(Long id, int version, String name, String text, String createdBy, List<EntityReferenceDto> goals, List<EntityReferenceDto> referencedByUseCases, List<EntityReferenceDto> referencedByStories, ReviewDto review, String entityKey, String kind) {
        this(id, version, name, text, createdBy, goals, referencedByUseCases, referencedByStories, review, entityKey, kind, null, null, null);
    }

    /** Without the #611 kind. */
    public ActorDto(Long id, int version, String name, String text, String createdBy, List<EntityReferenceDto> goals, List<EntityReferenceDto> referencedByUseCases, List<EntityReferenceDto> referencedByStories, ReviewDto review, String entityKey) {
        this(id, version, name, text, createdBy, goals, referencedByUseCases, referencedByStories, review, entityKey, null);
    }

    /** Without the #542 key. */
    public ActorDto(Long id, int version, String name, String text, String createdBy, List<EntityReferenceDto> goals, List<EntityReferenceDto> referencedByUseCases, List<EntityReferenceDto> referencedByStories, ReviewDto review) {
        this(id, version, name, text, createdBy, goals, referencedByUseCases, referencedByStories, review, null);
    }

    /** Without the review status (#501): the builders that don't need it. */
    public ActorDto(Long id, int version, String name, String text, String createdBy, List<EntityReferenceDto> goals, List<EntityReferenceDto> referencedByUseCases, List<EntityReferenceDto> referencedByStories) {
        this(id, version, name, text, createdBy, goals, referencedByUseCases, referencedByStories, null);
    }

}
