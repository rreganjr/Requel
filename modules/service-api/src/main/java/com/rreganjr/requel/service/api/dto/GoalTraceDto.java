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

import java.util.List;

/**
 * #497: one goal's row in the traceability matrix. Each list is sorted by name.
 *
 * @param realized whether a story or a use case references the goal; stakeholders and actors
 *                 referencing it don't realize it
 * @param status   #609: {@link #REALIZED}, {@link #THROUGH_REFINING_GOALS} (no story or use case of
 *                 its own, but a goal refining it is realized), {@link #CONSTRAINT} (tagged
 *                 constraint: it constrains the whole system rather than being realized), or
 *                 {@link #NOT_REALIZED}, the only one that is a gap
 */
public record GoalTraceDto(
        Long id,
        String name,
        boolean realized,
        List<EntityReferenceDto> stakeholders,
        List<EntityReferenceDto> actors,
        List<EntityReferenceDto> stories,
        List<EntityReferenceDto> useCases,
        /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
        String entityKey,
        /** #586: the solution elements at either end of a relationship citing one of the goal's use cases. */
        List<EntityReferenceDto> elements,
        /** #586: the relationships citing one of the goal's use cases. */
        List<EntityReferenceDto> relationships,
        String status
) {
    public static final String REALIZED = "REALIZED";
    public static final String THROUGH_REFINING_GOALS = "THROUGH_REFINING_GOALS";
    public static final String CONSTRAINT = "CONSTRAINT";
    public static final String NOT_REALIZED = "NOT_REALIZED";

    /** Without the #609 status: realized or not realized. */
    public GoalTraceDto(Long id, String name, boolean realized, List<EntityReferenceDto> stakeholders,
            List<EntityReferenceDto> actors, List<EntityReferenceDto> stories, List<EntityReferenceDto> useCases,
            String entityKey, List<EntityReferenceDto> elements, List<EntityReferenceDto> relationships) {
        this(id, name, realized, stakeholders, actors, stories, useCases, entityKey, elements, relationships,
                realized ? REALIZED : NOT_REALIZED);
    }

    /** Without the #542 key or the #586 model columns. */
    public GoalTraceDto(Long id, String name, boolean realized, List<EntityReferenceDto> stakeholders, List<EntityReferenceDto> actors, List<EntityReferenceDto> stories, List<EntityReferenceDto> useCases) {
        this(id, name, realized, stakeholders, actors, stories, useCases, null);
    }

    /** Without the #586 model columns. */
    public GoalTraceDto(Long id, String name, boolean realized, List<EntityReferenceDto> stakeholders, List<EntityReferenceDto> actors, List<EntityReferenceDto> stories, List<EntityReferenceDto> useCases, String entityKey) {
        this(id, name, realized, stakeholders, actors, stories, useCases, entityKey, List.of(), List.of());
    }

}
