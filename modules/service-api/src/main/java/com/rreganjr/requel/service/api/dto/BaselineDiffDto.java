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

import java.util.Date;
import java.util.List;

/**
 * #500: what changed between two baselines of a project, or between a baseline and the project as
 * it is now.
 *
 * <p>
 * Entities are matched by type and id, so the result is keyed the way a later delta emit (and
 * stable requirement keys, #542) can use. Entities are listed by type (Goal, Story, Actor, UseCase,
 * Scenario, Step, GlossaryTerm, Stakeholder), then by id; an entity is listed only if something
 * about it changed.
 *
 * @param from     the older side
 * @param to       the newer side; null for "now"
 * @param entities the entities added, removed or changed
 * @param issues   the issues opened, resolved, reopened or removed
 */
public record BaselineDiffDto(
        BaselineRefDto from,
        BaselineRefDto to,
        List<EntityChangeDto> entities,
        List<IssueChangeDto> issues
) {

    /** One side of the comparison. */
    public record BaselineRefDto(Long id, String name, Date createdAt) {
    }

    /**
     * One entity's changes.
     *
     * @param type             Goal, Story, Actor, UseCase, Scenario, Step, GlossaryTerm or
     *                         Stakeholder
     * @param name             the name on the newer side (the older side for a removed entity)
     * @param change           ADDED, REMOVED or CHANGED
     * @param nameDiff         word-level change of the name; empty when unchanged or not CHANGED
     * @param textDiff         word-level change of the text; empty when unchanged or not CHANGED
     * @param linksAdded       references added (goals, actors, stories, scenarios, steps, the
     *                         primary actor, goal relations)
     * @param linksRemoved     references removed
     * @param reviewStatusFrom the review status before (#501), when it changed
     * @param reviewStatusTo   the review status after, when it changed
     * @param entityKey        #648: the entity's key, for the link to it; null when the export has none
     */
    public record EntityChangeDto(
            String type,
            Long id,
            String name,
            String change,
            List<TextSegmentDto> nameDiff,
            List<TextSegmentDto> textDiff,
            List<EntityReferenceDto> linksAdded,
            List<EntityReferenceDto> linksRemoved,
            String reviewStatusFrom,
            String reviewStatusTo,
            String entityKey
    ) {
    }

    /** A run of words that is the same on both sides (EQUAL), or only on one (ADDED, REMOVED). */
    public record TextSegmentDto(String op, String text) {
    }

    /**
     * One issue's change.
     *
     * @param change OPENED, RESOLVED, REOPENED or REMOVED
     * @param on     the entities the issue is attached to
     */
    public record IssueChangeDto(
            Long id,
            String text,
            String change,
            List<EntityReferenceDto> on
    ) {
    }
}
