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
            List<DomainEntityDto> glossaryTerms,
            /** #645: people and organizations without an account. */
            List<DomainEntityDto> stakeholders,
            /** #645: systems, containers, components and modules. */
            List<DomainEntityDto> solutionElements,
            /** #645: the arrows between actors and solution elements, each named "from → to". */
            List<DomainEntityDto> modelRelationships
    ) {
        /** A server from before #645 sends no list for its types; read that as none. */
        public DomainEntitiesDto {
            stakeholders = stakeholders == null ? List.of() : stakeholders;
            solutionElements = solutionElements == null ? List.of() : solutionElements;
            modelRelationships = modelRelationships == null ? List.of() : modelRelationships;
        }

        /** Without the #645 types. */
        public DomainEntitiesDto(List<DomainEntityDto> goals, List<DomainEntityDto> actors,
                List<DomainEntityDto> stories, List<DomainEntityDto> useCases,
                List<DomainEntityDto> scenarios, List<DomainEntityDto> glossaryTerms) {
            this(goals, actors, stories, useCases, scenarios, glossaryTerms, List.of(), List.of(), List.of());
        }
    }

    /**
     * A domain entity.
     *
     * @param type GOAL, ACTOR, STORY, USE_CASE, SCENARIO, GLOSSARY_TERM, STAKEHOLDER,
     *        SOLUTION_ELEMENT or MODEL_RELATIONSHIP
     * @param tags its tags, as category:value or value (a goal tagged constraint is a constraint)
     * @param steps a scenario's steps, in order; empty for the other types
     * @param kind #645: a solution element's SYSTEM, CONTAINER, COMPONENT or MODULE, or an actor's
     *        PERSON or SYSTEM when the domain says; else null
     * @param technology #645: a solution element's or relationship's, or null
     * @param parent #645: the name of the solution element it sits in, or null
     * @param scenarios #720: a use case's scenarios, its main one first and then the others by name;
     *        empty for the other types
     */
    public record DomainEntityDto(
            Long id,
            String type,
            String name,
            String text,
            List<String> tags,
            List<String> steps,
            String kind,
            String technology,
            String parent,
            List<String> scenarios
    ) {
        /** A server from before #720 sends no scenarios; read that as none. */
        public DomainEntityDto {
            scenarios = scenarios == null ? List.of() : scenarios;
        }

        /** Without the #720 scenarios. */
        public DomainEntityDto(Long id, String type, String name, String text, List<String> tags,
                List<String> steps, String kind, String technology, String parent) {
            this(id, type, name, text, tags, steps, kind, technology, parent, List.of());
        }

        /** Without the #645 details. */
        public DomainEntityDto(Long id, String type, String name, String text, List<String> tags,
                List<String> steps) {
            this(id, type, name, text, tags, steps, null, null, null);
        }
    }

    /**
     * A question and its options.
     *
     * @param severity LOW, MEDIUM or HIGH
     * @param openText whether it is answered in writing instead, with no options (#647)
     * @param fills    what a written answer fills in an item offered for review: STAKEHOLDER_NAME, or
     *                 null when it is only kept with the question
     */
    public record DomainQuestionDto(
            Long id,
            String text,
            String severity,
            List<DomainOptionDto> options,
            boolean openText,
            String fills
    ) {
        /** One answered with an option. */
        public DomainQuestionDto(Long id, String text, String severity, List<DomainOptionDto> options) {
            this(id, text, severity, options, false, null);
        }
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
