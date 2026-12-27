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

import java.util.Collections;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/**
 * Format-agnostic representation of a use case import payload.
 */
public class UseCaseImportDraft {
    /** #501: the review status and approval, or null for a draft / an older export. */
    private final ReviewImportState review;
    /** #542: the key the export recorded, or null for an older export. */
    private final String entityKey;
    private final String externalId;
    private final String createdByExternalId;
    private final String name;
    private final String description;
    private final String primaryActorExternalId;
    private final String scenarioExternalId;
    private final java.util.List<String> additionalScenarioExternalIds;
    private final Set<String> storyExternalIds;
    private final Set<String> goalExternalIds;
    private final Set<String> actorExternalIds;
    private final Set<String> annotationExternalIds;
    /** #688: the glossary terms the item is linked to. */
    private final Set<String> glossaryTermExternalIds;

    private UseCaseImportDraft(Builder builder) {
        this.review = builder.review;
        this.entityKey = builder.entityKey;
        this.externalId = builder.externalId;
        this.createdByExternalId = builder.createdByExternalId;
        this.name = builder.name;
        this.description = builder.description;
        this.primaryActorExternalId = builder.primaryActorExternalId;
        this.scenarioExternalId = builder.scenarioExternalId;
        this.additionalScenarioExternalIds =
                java.util.List.copyOf(builder.additionalScenarioExternalIds);
        this.storyExternalIds = Collections.unmodifiableSet(new HashSet<>(builder.storyExternalIds));
        this.goalExternalIds = Collections.unmodifiableSet(new HashSet<>(builder.goalExternalIds));
        this.actorExternalIds = Collections.unmodifiableSet(new HashSet<>(builder.actorExternalIds));
        this.annotationExternalIds =
                Collections.unmodifiableSet(new HashSet<>(builder.annotationExternalIds));
        this.glossaryTermExternalIds =
                Collections.unmodifiableSet(new HashSet<>(builder.glossaryTermExternalIds));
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

    public String getPrimaryActorExternalId() {
        return primaryActorExternalId;
    }

    public String getScenarioExternalId() {
        return scenarioExternalId;
    }

    /** Issue #275: the use case's additional scenarios, in export order. */
    public java.util.List<String> getAdditionalScenarioExternalIds() {
        return additionalScenarioExternalIds;
    }

    public Set<String> getStoryExternalIds() {
        return storyExternalIds;
    }

    public Set<String> getGoalExternalIds() {
        return goalExternalIds;
    }

    public Set<String> getActorExternalIds() {
        return actorExternalIds;
    }

    public Set<String> getAnnotationExternalIds() {
        return annotationExternalIds;
    }

    /** #688: the glossary terms the item is linked to. */
    public Set<String> getGlossaryTermExternalIds() {
        return glossaryTermExternalIds;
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
        private String primaryActorExternalId;
        private String scenarioExternalId;
        private final java.util.List<String> additionalScenarioExternalIds = new java.util.ArrayList<>();
        private Set<String> storyExternalIds = new HashSet<>();
        private Set<String> goalExternalIds = new HashSet<>();
        private Set<String> actorExternalIds = new HashSet<>();
        private Set<String> annotationExternalIds = new HashSet<>();
        private Set<String> glossaryTermExternalIds = new HashSet<>();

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

        public Builder primaryActorExternalId(String primaryActorExternalId) {
            this.primaryActorExternalId = primaryActorExternalId;
            return this;
        }

        public Builder additionalScenarioExternalIds(java.util.List<String> ids) {
            if (ids != null) {
                this.additionalScenarioExternalIds.addAll(ids);
            }
            return this;
        }

        public Builder scenarioExternalId(String scenarioExternalId) {
            this.scenarioExternalId = scenarioExternalId;
            return this;
        }

        public Builder storyExternalIds(Set<String> storyExternalIds) {
            if (storyExternalIds != null) {
                this.storyExternalIds.addAll(storyExternalIds);
            }
            return this;
        }

        public Builder goalExternalIds(Set<String> goalExternalIds) {
            if (goalExternalIds != null) {
                this.goalExternalIds.addAll(goalExternalIds);
            }
            return this;
        }

        public Builder actorExternalIds(Set<String> actorExternalIds) {
            if (actorExternalIds != null) {
                this.actorExternalIds.addAll(actorExternalIds);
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

        public UseCaseImportDraft build() {
            Objects.requireNonNull(name, "use case name is required");
            return new UseCaseImportDraft(this);
        }
    }
}
