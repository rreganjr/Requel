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

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Issue #580: a project in the compact shape an agent building a model from it needs. Each
 * entity has its own id (the write tools take ids) and key; relations name the related entity by
 * key and name, never by id. No annotations, versions or stakeholders: {@code getProjectContent}
 * and {@code getAnnotations} still have those. Lists are in creation order, and a list left out by
 * {@code entityTypes} is null. Null and empty values are left out of the JSON to keep it small.
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ProjectModelDto(
        ProjectModel project,
        int characters,
        int maxCharacters,
        List<GoalModel> goals,
        List<ActorModel> actors,
        List<StoryModel> stories,
        List<UseCaseModel> useCases,
        List<ScenarioModel> scenarios,
        List<TermModel> glossary,
        /** #582: in tree order, each with its parent by key and name. */
        List<SolutionElementModel> solutionElements,
        /** #583: by from name, then to name. */
        List<RelationshipModel> relationships
) {

    /** Without the #583 relationships. */
    public ProjectModelDto(ProjectModel project, int characters, int maxCharacters,
            List<GoalModel> goals, List<ActorModel> actors, List<StoryModel> stories,
            List<UseCaseModel> useCases, List<ScenarioModel> scenarios, List<TermModel> glossary,
            List<SolutionElementModel> solutionElements) {
        this(project, characters, maxCharacters, goals, actors, stories, useCases, scenarios,
                glossary, solutionElements, null);
    }

    /** #583: an arrow, its ends and use cases by key and name. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record RelationshipModel(Long id, String key, String text, List<String> tags,
            Ref from, Ref to, String technology, List<Ref> useCases) {
    }

    /** Without the #582 solution elements. */
    public ProjectModelDto(ProjectModel project, int characters, int maxCharacters,
            List<GoalModel> goals, List<ActorModel> actors, List<StoryModel> stories,
            List<UseCaseModel> useCases, List<ScenarioModel> scenarios, List<TermModel> glossary) {
        this(project, characters, maxCharacters, goals, actors, stories, useCases, scenarios,
                glossary, null, null);
    }

    /** #582: {@code external} is given only when true. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record SolutionElementModel(Long id, String key, String name, String text,
            List<String> tags, String kind, Ref parent, String technology, Boolean external) {
    }

    /** A related entity by key and name; the key is null for an entity that has none. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record Ref(String key, String name) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record ProjectModel(String name, String text) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record GoalRelationModel(String type, String key, String name) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record GoalModel(Long id, String key, String name, String text, List<String> tags,
            List<GoalRelationModel> relations) {
    }

    /** #611: {@code kind} is given only when SYSTEM; an actor without one is a person. */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record ActorModel(Long id, String key, String name, String text, List<String> tags,
            List<Ref> goals, String kind) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record StoryModel(Long id, String key, String name, String text, List<String> tags,
            String storyType, List<Ref> goals, List<Ref> actors, List<Ref> scenarios) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record UseCaseModel(Long id, String key, String name, String text, List<String> tags,
            Ref primaryActor, Ref primaryScenario, List<Ref> additionalScenarios, List<Ref> goals,
            List<Ref> actors, List<Ref> stories) {
    }

    /**
     * A step in its scenario, in order: its role, the actor a NAMED role names, and how it reads
     * with the actor filled in. A sub-scenario used as a step has {@code scenario} set to it and is
     * listed in full under scenarios. {@code reads}, the step with its actor filled in, is
     * given for a PRIMARY_ACTOR step only: a NAMED step has its actor, a SYSTEM step reads "the
     * system", and a step with no role reads as its name.
     */
    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record StepModel(String key, String name, String role, Ref actor, String reads,
            Ref scenario) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record ScenarioModel(Long id, String key, String name, String text, List<String> tags,
            String scenarioType, String role, Ref actor, List<StepModel> steps) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record TermModel(Long id, String key, String name, String text, List<String> tags,
            Ref canonicalTerm) {
    }
}
