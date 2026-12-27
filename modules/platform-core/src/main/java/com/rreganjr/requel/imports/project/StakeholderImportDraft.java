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

/**
 * Minimal stakeholder draft linking a user into a project.
 */
public class StakeholderImportDraft {
    private final String externalId;
    private final String createdByExternalId;
    private final String userExternalId;
    private final java.util.Set<String> annotationExternalIds;
    private final String type;
    private final String name;
    private final String text;
    private final java.util.Set<String> permissionKeys;
    private final String entityKey;
    private final java.util.Set<String> goalExternalIds;
    private final java.util.Set<String> glossaryTermExternalIds;

    public StakeholderImportDraft(String externalId, String createdByExternalId, String userExternalId,
                                  java.util.Set<String> annotationExternalIds) {
        this(externalId, createdByExternalId, userExternalId, annotationExternalIds, null);
    }

    /**
     * A user stakeholder with its project permissions (#398), as permission keys:
     * {@code entityType[permissionType]}, e.g. {@code com.rreganjr.requel.project.Goal[Edit]}.
     */
    public StakeholderImportDraft(String externalId, String createdByExternalId, String userExternalId,
                                  java.util.Set<String> annotationExternalIds, java.util.Set<String> permissionKeys) {
        this.permissionKeys = permissionKeys != null
                ? java.util.Collections.unmodifiableSet(new java.util.LinkedHashSet<>(permissionKeys))
                : java.util.Collections.emptySet();
        this.entityKey = null;
        this.goalExternalIds = java.util.Set.of();
        this.glossaryTermExternalIds = java.util.Set.of();
        this.externalId = externalId;
        this.createdByExternalId = createdByExternalId;
        this.userExternalId = userExternalId;
        this.annotationExternalIds = annotationExternalIds != null
                ? java.util.Collections.unmodifiableSet(new java.util.HashSet<>(annotationExternalIds))
                : java.util.Collections.emptySet();
        this.type = "USER";
        this.name = null;
        this.text = null;
    }

    public StakeholderImportDraft(String externalId, String createdByExternalId,
                                  java.util.Set<String> annotationExternalIds) {
        this.entityKey = null;
        this.goalExternalIds = java.util.Set.of();
        this.glossaryTermExternalIds = java.util.Set.of();
        this.externalId = externalId;
        this.createdByExternalId = createdByExternalId;
        this.userExternalId = null;
        this.annotationExternalIds = annotationExternalIds != null
                ? java.util.Collections.unmodifiableSet(new java.util.HashSet<>(annotationExternalIds))
                : java.util.Collections.emptySet();
        this.type = "NON_USER";
        this.permissionKeys = java.util.Collections.emptySet();
        this.name = null;
        this.text = null;
    }

    public StakeholderImportDraft(String externalId, String createdByExternalId,
                                  String name, String text, java.util.Set<String> annotationExternalIds) {
        this.entityKey = null;
        this.goalExternalIds = java.util.Set.of();
        this.glossaryTermExternalIds = java.util.Set.of();
        this.externalId = externalId;
        this.createdByExternalId = createdByExternalId;
        this.userExternalId = null;
        this.annotationExternalIds = annotationExternalIds != null
                ? java.util.Collections.unmodifiableSet(new java.util.HashSet<>(annotationExternalIds))
                : java.util.Collections.emptySet();
        this.type = "NON_USER";
        this.permissionKeys = java.util.Collections.emptySet();
        this.name = name;
        this.text = text;
    }

    private StakeholderImportDraft(StakeholderImportDraft draft, String entityKey,
                                   java.util.Collection<String> goalExternalIds,
                                   java.util.Collection<String> glossaryTermExternalIds) {
        this.externalId = draft.externalId;
        this.createdByExternalId = draft.createdByExternalId;
        this.userExternalId = draft.userExternalId;
        this.annotationExternalIds = draft.annotationExternalIds;
        this.type = draft.type;
        this.name = draft.name;
        this.text = draft.text;
        this.permissionKeys = draft.permissionKeys;
        this.entityKey = entityKey;
        this.goalExternalIds = java.util.Collections.unmodifiableSet(new java.util.LinkedHashSet<>(goalExternalIds));
        this.glossaryTermExternalIds =
                java.util.Collections.unmodifiableSet(new java.util.LinkedHashSet<>(glossaryTermExternalIds));
    }

    /** #648: the same stakeholder with the key the export carried; null draws a new one. */
    public StakeholderImportDraft withEntityKey(String entityKey) {
        return new StakeholderImportDraft(this, entityKey, goalExternalIds, glossaryTermExternalIds);
    }

    /** #610: the same stakeholder with the goals the export linked it to. */
    public StakeholderImportDraft withGoals(java.util.Collection<String> goalExternalIds) {
        return new StakeholderImportDraft(this, entityKey, goalExternalIds, glossaryTermExternalIds);
    }

    /** #688: the same stakeholder with the glossary terms the export linked it to. */
    public StakeholderImportDraft withGlossaryTerms(java.util.Collection<String> glossaryTermExternalIds) {
        return new StakeholderImportDraft(this, entityKey, goalExternalIds, glossaryTermExternalIds);
    }

    /** #688: the glossary terms the stakeholder is linked to. */
    public java.util.Set<String> getGlossaryTermExternalIds() {
        return glossaryTermExternalIds;
    }

    /** #610: the stakeholder's goals, which the import used to drop. */
    public java.util.Set<String> getGoalExternalIds() {
        return goalExternalIds;
    }

    /** #648: the key the export carried, or null to draw a new one. */
    public String getEntityKey() {
        return entityKey;
    }

    public String getExternalId() {
        return externalId;
    }

    public String getCreatedByExternalId() {
        return createdByExternalId;
    }

    public String getUserExternalId() {
        return userExternalId;
    }

    public java.util.Set<String> getAnnotationExternalIds() {
        return annotationExternalIds;
    }

    public boolean isUserStakeholder() {
        return "USER".equals(type);
    }

    public boolean isNonUserStakeholder() {
        return "NON_USER".equals(type);
    }

    public String getName() {
        return name;
    }

    public String getText() {
        return text;
    }

    /** The project permission keys of a user stakeholder; empty for a non-user one. */
    public java.util.Set<String> getPermissionKeys() {
        return permissionKeys;
    }
}
