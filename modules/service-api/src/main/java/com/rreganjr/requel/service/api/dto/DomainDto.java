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
 * #514: a domain, browse-only: its base set and its question tree.
 *
 * @param base      the entities in no option's bundle, by type
 * @param questions the questions no option raises, in file order
 */
public record DomainDto(
        String key,
        String name,
        String description,
        int version,
        DomainEntitiesDto base,
        List<DomainQuestionDto> questions
) {

    /**
     * Domain entities by type. Each list is by name.
     */
    public record DomainEntitiesDto(
            List<DomainEntityDto> goals,
            List<DomainEntityDto> actors,
            List<DomainEntityDto> stories,
            List<DomainEntityDto> useCases,
            List<DomainEntityDto> scenarios,
            List<DomainEntityDto> glossaryTerms
    ) {
    }

    /**
     * A domain entity.
     *
     * @param type GOAL, ACTOR, STORY, USE_CASE, SCENARIO or GLOSSARY_TERM
     * @param tags its tags, as category:value or value (a goal tagged constraint is a constraint)
     * @param steps a scenario's steps, in order; empty for the other types
     */
    public record DomainEntityDto(
            Long id,
            String type,
            String name,
            String text,
            List<String> tags,
            List<String> steps
    ) {
    }

    /**
     * A question and its options.
     *
     * @param severity LOW, MEDIUM or HIGH
     */
    public record DomainQuestionDto(
            Long id,
            String text,
            String severity,
            List<DomainOptionDto> options
    ) {
    }

    /**
     * An option: what it adds and the questions it raises.
     */
    public record DomainOptionDto(
            Long id,
            String text,
            DomainEntitiesDto adds,
            List<DomainQuestionDto> questions,
            /** #609: the option's id in the domain file, as a source fragment names it. */
            String ref
    ) {
        /** Without the #609 ref. */
        public DomainOptionDto(Long id, String text, DomainEntitiesDto adds, List<DomainQuestionDto> questions) {
            this(id, text, adds, questions, null);
        }
    }
}
