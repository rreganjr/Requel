/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025, 2026 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.imports.annotation;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

public class PositionImportDraft {
    private final String externalId;
    private final String createdByExternalId;
    private final String text;
    private final String positionType;
    private final String proposedWord;
    private final String proposedName;
    private final String expectedName;
    private final String expectedSecondName;
    /** #613: a mergeAllStepsPosition's merges, in order. */
    private final java.util.List<MergeDraft> merges;
    /** #468: setStepActorPosition's role, and its or addActorToUseCasePosition's actor. */
    private final String actorRole;
    private final String actorName;
    /** #468: addActorToUseCasePosition's use case. */
    private final String useCaseName;
    /** #515: applyDomainOptionPosition's domain, version and option. */
    private final String domainKey;
    private final Integer domainVersion;
    private final String optionRef;
    /** #581: useDomainStepsPosition's domain scenario (with domainKey and domainVersion). */
    private final String domainScenarioName;
    /** #647: answerDomainQuestionPosition's question, what its answer fills and the item it filled. */
    private final String questionRef;
    private final String fills;
    private final String itemKey;
    private final Set<String> argumentExternalIds;
    private final java.util.List<ArgumentDraft> arguments;

    private PositionImportDraft(Builder builder) {
        this.externalId = builder.externalId;
        this.createdByExternalId = builder.createdByExternalId;
        this.text = builder.text;
        this.positionType = builder.positionType;
        this.proposedWord = builder.proposedWord;
        this.proposedName = builder.proposedName;
        this.expectedName = builder.expectedName;
        this.expectedSecondName = builder.expectedSecondName;
        this.merges = java.util.List.copyOf(builder.merges);
        this.actorRole = builder.actorRole;
        this.actorName = builder.actorName;
        this.useCaseName = builder.useCaseName;
        this.domainKey = builder.domainKey;
        this.domainVersion = builder.domainVersion;
        this.optionRef = builder.optionRef;
        this.domainScenarioName = builder.domainScenarioName;
        this.questionRef = builder.questionRef;
        this.fills = builder.fills;
        this.itemKey = builder.itemKey;
        this.argumentExternalIds = Collections.unmodifiableSet(new HashSet<>(builder.argumentExternalIds));
        this.arguments = java.util.List.copyOf(builder.arguments);
    }

    public String getExternalId() {
        return externalId;
    }

    public String getCreatedByExternalId() {
        return createdByExternalId;
    }

    public String getText() {
        return text;
    }

    /**
     * XML element/local-name that identifies the specific position subclass
     * (e.g. addActorPosition, addGlossaryTermPosition). May be null for the
     * generic base position.
     */
    public String getPositionType() {
        return positionType;
    }

    public String getProposedWord() {
        return proposedWord;
    }

    /** #459: a rewriteNamePosition's new name. */
    public String getProposedName() {
        return proposedName;
    }

    /** #459: the name a rewriteNamePosition was built from. */
    public String getExpectedName() {
        return expectedName;
    }

    /** #472: the second step's name a mergeStepsPosition was built from. */
    public String getExpectedSecondName() {
        return expectedSecondName;
    }

    public java.util.List<MergeDraft> getMerges() {
        return merges;
    }

    public String getActorRole() {
        return actorRole;
    }

    public String getActorName() {
        return actorName;
    }

    public String getUseCaseName() {
        return useCaseName;
    }

    public String getDomainKey() {
        return domainKey;
    }

    public Integer getDomainVersion() {
        return domainVersion;
    }

    public String getOptionRef() {
        return optionRef;
    }

    public String getDomainScenarioName() {
        return domainScenarioName;
    }

    public String getQuestionRef() {
        return questionRef;
    }

    public String getFills() {
        return fills;
    }

    public String getItemKey() {
        return itemKey;
    }

    public Set<String> getArgumentExternalIds() {
        return argumentExternalIds;
    }

    public java.util.List<ArgumentDraft> getArguments() {
        return arguments;
    }

    public static Builder builder() { return new Builder(); }

    public static final class Builder {
        private String externalId;
        private String createdByExternalId;
        private String text;
        private String positionType;
        private String proposedWord;
        private String proposedName;
        private String expectedName;
        private String expectedSecondName;
        private java.util.List<MergeDraft> merges = java.util.List.of();
        private String actorRole;
        private String actorName;
        private String useCaseName;
        private String domainKey;
        private Integer domainVersion;
        private String optionRef;
        private String domainScenarioName;
        private String questionRef;
        private String fills;
        private String itemKey;
        private Set<String> argumentExternalIds = new HashSet<>();
        private java.util.List<ArgumentDraft> arguments = new java.util.ArrayList<>();

        public Builder externalId(String externalId) {
            this.externalId = externalId; return this;
        }
        public Builder createdByExternalId(String createdByExternalId) {
            this.createdByExternalId = createdByExternalId; return this;
        }
        public Builder text(String text) {
            this.text = text; return this;
        }
        public Builder positionType(String positionType) {
            this.positionType = positionType; return this;
        }
        public Builder proposedWord(String proposedWord) {
            this.proposedWord = proposedWord; return this;
        }
        public Builder proposedName(String proposedName) {
            this.proposedName = proposedName; return this;
        }
        public Builder expectedName(String expectedName) {
            this.expectedName = expectedName; return this;
        }
        public Builder expectedSecondName(String expectedSecondName) {
            this.expectedSecondName = expectedSecondName; return this;
        }
        public Builder merges(java.util.List<MergeDraft> merges) {
            this.merges = merges; return this;
        }
        public Builder actorRole(String actorRole) {
            this.actorRole = actorRole; return this;
        }
        public Builder actorName(String actorName) {
            this.actorName = actorName; return this;
        }
        public Builder useCaseName(String useCaseName) {
            this.useCaseName = useCaseName; return this;
        }
        public Builder domainKey(String domainKey) {
            this.domainKey = domainKey; return this;
        }
        public Builder domainVersion(Integer domainVersion) {
            this.domainVersion = domainVersion; return this;
        }
        public Builder optionRef(String optionRef) {
            this.optionRef = optionRef; return this;
        }
        public Builder domainScenarioName(String domainScenarioName) {
            this.domainScenarioName = domainScenarioName; return this;
        }

        public Builder questionRef(String questionRef) {
            this.questionRef = questionRef; return this;
        }

        public Builder fills(String fills) {
            this.fills = fills; return this;
        }

        public Builder itemKey(String itemKey) {
            this.itemKey = itemKey; return this;
        }
        public Builder argumentExternalIds(Set<String> ids) {
            if (ids != null) this.argumentExternalIds.addAll(ids);
            return this;
        }

        public Builder arguments(java.util.List<ArgumentDraft> arguments) {
            if (arguments != null) {
                this.arguments.addAll(arguments);
            }
            return this;
        }

        public Builder addArgument(ArgumentDraft argument) {
            if (argument != null) {
                this.arguments.add(argument);
            }
            return this;
        }
        public PositionImportDraft build() {
            return new PositionImportDraft(this);
        }
    }

    /** #613: one merge of two steps, by name. */
    public record MergeDraft(String proposedName, String expectedName, String expectedSecondName) {
    }

    public static class ArgumentDraft {
        private final String externalId;
        private final String createdByExternalId;
        private final String text;
        private final String supportLevel;

        public ArgumentDraft(String externalId, String createdByExternalId, String text, String supportLevel) {
            this.externalId = externalId;
            this.createdByExternalId = createdByExternalId;
            this.text = text;
            this.supportLevel = supportLevel;
        }

        public String getExternalId() { return externalId; }
        public String getCreatedByExternalId() { return createdByExternalId; }
        public String getText() { return text; }
        public String getSupportLevel() { return supportLevel; }
    }
}
