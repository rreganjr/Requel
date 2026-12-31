/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.imports.project;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Format-agnostic representation of a scenario or step import payload.
 */
public class ScenarioImportDraft {
    /** #501: the review status and approval, or null for a draft / an older export. */
    private final ReviewImportState review;
    /** #542: the key the export recorded, or null for an older export. */
    private final String entityKey;
    private final String externalId;
    private final String createdByExternalId;
    private final String name;
    private final String description;
    private final String scenarioType;
    /** #468: the step's actor role as written, or null. */
    private final String actorRole;
    /** #468: the external id of the actor a NAMED step names, or null. */
    private final String actorExternalId;
    /** In scenario order (#263: a set lost the order of every imported scenario's steps). */
    private final List<String> stepRefs;
    private final Set<String> annotationExternalIds;
    /** #688: the glossary terms the item is linked to. */
    private final Set<String> glossaryTermExternalIds;
    private final boolean scenarioElement;

    private ScenarioImportDraft(Builder builder) {
        this.review = builder.review;
        this.entityKey = builder.entityKey;
        this.externalId = builder.externalId;
        this.createdByExternalId = builder.createdByExternalId;
        this.name = builder.name;
        this.description = builder.description;
        this.scenarioType = builder.scenarioType;
        this.actorRole = builder.actorRole;
        this.actorExternalId = builder.actorExternalId;
        this.stepRefs = Collections.unmodifiableList(new ArrayList<>(builder.stepRefs));
        this.annotationExternalIds =
                Collections.unmodifiableSet(new HashSet<>(builder.annotationExternalIds));
        this.glossaryTermExternalIds =
                Collections.unmodifiableSet(new HashSet<>(builder.glossaryTermExternalIds));
        this.scenarioElement = builder.scenarioElement;
    }

    public String getExternalId() {
        return externalId;
    }

    public String getCreatedByExternalId() {
        return createdByExternalId;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public String getScenarioType() { return scenarioType; }

    public String getActorRole() { return actorRole; }

    public String getActorExternalId() { return actorExternalId; }

    public List<String> getStepRefs() {
        return stepRefs;
    }

    public Set<String> getAnnotationExternalIds() {
        return annotationExternalIds;
    }

    /** #688: the glossary terms the item is linked to. */
    public Set<String> getGlossaryTermExternalIds() {
        return glossaryTermExternalIds;
    }

    public boolean isScenarioElement() {
        return scenarioElement;
    }

    /** #501: null when the export recorded no review status (a draft). */
    public ReviewImportState getReview() {
        return review;
    }

    /** #542: null when the export recorded no key. */
    public String getEntityKey() {
        return entityKey;
    }

    public static Builder builder() {
        return new Builder();
    }

    public static final class Builder {
        private ReviewImportState review;

        /** #501 */
        public Builder review(ReviewImportState review) {
            this.review = review;
            return this;
        }

        private String entityKey;

        /** #542 */
        public Builder entityKey(String entityKey) {
            this.entityKey = entityKey;
            return this;
        }

        private String externalId;
        private String createdByExternalId;
        private String name;
        private String description;
        private String scenarioType;
        private String actorRole;
        private String actorExternalId;
        private List<String> stepRefs = new ArrayList<>();
        private Set<String> annotationExternalIds = new HashSet<>();
        private Set<String> glossaryTermExternalIds = new HashSet<>();
        private boolean scenarioElement = true;

        public Builder externalId(String externalId) {
            this.externalId = externalId;
            return this;
        }

        public Builder createdByExternalId(String createdByExternalId) {
            this.createdByExternalId = createdByExternalId;
            return this;
        }

        public Builder name(String name) {
            this.name = name;
            return this;
        }

        public Builder description(String description) {
            this.description = description;
            return this;
        }

        public Builder scenarioType(String scenarioType) {
            this.scenarioType = scenarioType;
            return this;
        }

        public Builder actorRole(String actorRole) {
            this.actorRole = actorRole;
            return this;
        }

        public Builder actorExternalId(String actorExternalId) {
            this.actorExternalId = actorExternalId;
            return this;
        }

        public Builder stepRefs(List<String> stepRefs) {
            if (stepRefs != null) {
                this.stepRefs.addAll(stepRefs);
            }
            return this;
        }

        public Builder annotationExternalIds(Set<String> annotationExternalIds) {
            if (annotationExternalIds != null) {
                this.annotationExternalIds.addAll(annotationExternalIds);
            }
            return this;
        }

        /** #688 */
        public Builder glossaryTermExternalIds(Set<String> glossaryTermExternalIds) {
            if (glossaryTermExternalIds != null) {
                this.glossaryTermExternalIds.addAll(glossaryTermExternalIds);
            }
            return this;
        }

        public Builder scenarioElement(boolean scenarioElement) {
            this.scenarioElement = scenarioElement;
            return this;
        }

        public ScenarioImportDraft build() {
            Objects.requireNonNull(name, "scenario name is required");
            Objects.requireNonNull(scenarioType, "scenario type is required");
            return new ScenarioImportDraft(this);
        }
    }
}
