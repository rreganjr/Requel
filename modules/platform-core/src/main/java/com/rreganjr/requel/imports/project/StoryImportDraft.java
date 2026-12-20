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
 * Format-agnostic representation of a story import payload.
 */
public class StoryImportDraft {
    /** #501: the review status and approval, or null for a draft / an older export. */
    private final ReviewImportState review;
    /** #542: the key the export recorded, or null for an older export. */
    private final String entityKey;
    private final String externalId;
    private final String createdByExternalId;
    private final String name;
    private final String description;
    private final String storyType;
    private final String primaryActorExternalId;
    private final Set<String> goalExternalIds;
    /** #578: the scenarios that realize the story, in order. */
    private final java.util.List<String> scenarioExternalIds;
    private final Set<String> actorExternalIds;
    private final Set<String> annotationExternalIds;
    private final Set<String> glossaryTermExternalIds;

    private StoryImportDraft(Builder builder) {
        this.review = builder.review;
        this.entityKey = builder.entityKey;
        this.externalId = builder.externalId;
        this.createdByExternalId = builder.createdByExternalId;
        this.name = builder.name;
        this.description = builder.description;
        this.storyType = builder.storyType;
        this.primaryActorExternalId = builder.primaryActorExternalId;
        this.goalExternalIds = Collections.unmodifiableSet(new HashSet<>(builder.goalExternalIds));
        this.scenarioExternalIds = java.util.List.copyOf(builder.scenarioExternalIds);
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

    public String getStoryType() { return storyType; }

    public String getPrimaryActorExternalId() {
        return primaryActorExternalId;
    }

    public Set<String> getGoalExternalIds() {
        return goalExternalIds;
    }

    public java.util.List<String> getScenarioExternalIds() {
        return scenarioExternalIds;
    }

    public Set<String> getActorExternalIds() {
        return actorExternalIds;
    }

    public Set<String> getAnnotationExternalIds() {
        return annotationExternalIds;
    }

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
        private String storyType;
        private String primaryActorExternalId;
        private Set<String> goalExternalIds = new HashSet<>();
        private java.util.List<String> scenarioExternalIds = new java.util.ArrayList<>();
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

        public Builder storyType(String storyType) {
            this.storyType = storyType;
            return this;
        }

        public Builder primaryActorExternalId(String primaryActorExternalId) {
            this.primaryActorExternalId = primaryActorExternalId;
            return this;
        }

        public Builder scenarioExternalIds(java.util.List<String> scenarioExternalIds) {
            if (scenarioExternalIds != null) {
                this.scenarioExternalIds.addAll(scenarioExternalIds);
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

        public Builder glossaryTermExternalIds(Set<String> glossaryTermExternalIds) {
            if (glossaryTermExternalIds != null) {
                this.glossaryTermExternalIds.addAll(glossaryTermExternalIds);
            }
            return this;
        }

        public StoryImportDraft build() {
            Objects.requireNonNull(name, "story name is required");
            Objects.requireNonNull(storyType, "story type is required");
            return new StoryImportDraft(this);
        }
    }
}
