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
package com.rreganjr.requel.project;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Issue #260: the assistant definitions a project owns, as far as the project side needs to know
 * them: deleting a project deletes them. Implemented in assistant-core.
 *
 * <p>Issue #264: and authoring them. A project can fork a bundled definition (a project row with
 * the bundled key, which overrides it there), edit that copy, revert it (the row goes, so the
 * bundled definition is back exactly), and create and delete definitions of its own. Every write
 * is validated like a bundled definition, plus the project-only rules; a broken rule throws
 * {@link InvalidDefinitionException} naming the field, and a stale {@code lockVersion} throws
 * {@code EntityLockException}. Callers check the {@code AssistantDefinition[Edit]} permission.
 */
public interface ProjectAssistantDefinitions {

	/** Delete every definition {@code projectId} owns; returns how many. */
	int deleteForProject(Long projectId);

	/** A finding type a definition may report. */
	record Vocabulary(String type, String description, String category) {
	}

	/**
	 * What a project author writes. {@code kind} (REVIEW, POLICY or CORPUS) is read only on
	 * create; the task type and output schema follow from it. {@code executorBean} is here only so
	 * a write naming one is refused with a field error rather than silently dropped.
	 */
	record Draft(String kind, String key, String displayName, Set<String> scope,
			List<String> contextProviders, Map<String, Integer> contextBudgets,
			String instructions, List<Vocabulary> vocabulary, boolean localOnly,
			String executorBean) {

		/**
		 * Copies, so the draft can't change under a write. A null name in the scope or the context
		 * is dropped; a null vocabulary entry is kept, so validation reports it.
		 */
		public Draft {
			scope = scope == null ? Set.of()
					: Set.copyOf(scope.stream().filter(java.util.Objects::nonNull).toList());
			contextProviders = contextProviders == null ? List.of()
					: contextProviders.stream().filter(java.util.Objects::nonNull).toList();
			contextBudgets = contextBudgets == null ? Map.of()
					: java.util.Collections.unmodifiableMap(new java.util.LinkedHashMap<>(
							contextBudgets));
			vocabulary = vocabulary == null ? List.of()
					: java.util.Collections.unmodifiableList(new java.util.ArrayList<>(vocabulary));
		}
	}

	/**
	 * A definition as a project (or, #370, an organization) sees it.
	 *
	 * @param source BUNDLED, ORGANIZATION (#370) or PROJECT
	 * @param version the content version (bumped by every saved edit; recorded on each run)
	 * @param forkedFromVersion the version of the layer below a customization was made from, or
	 *        null
	 * @param bundledVersion the current bundled version of the key, or null when nothing is
	 *        bundled under it
	 * @param lockVersion the optimistic-lock version a write must send back (0 for a definition
	 *        the reader can't write)
	 * @param inEffectFor the entity types (or set kinds) this definition covers in the project,
	 *        after a specific definition beats the fallback; every type for a policy with an empty
	 *        scope
	 * @param organizationVersion #370: the project's organization's version of the key, or null
	 * @param forkedFromSource #370: the layer a customization copied, BUNDLED or ORGANIZATION;
	 *        when that layer's version is above {@code forkedFromVersion} it has moved on
	 */
	record View(String key, String displayName, String kind, String taskType, Set<String> scope,
			List<String> contextProviders, Map<String, Integer> contextBudgets,
			String instructions, List<Vocabulary> vocabulary, boolean localOnly, String source,
			int version, Integer forkedFromVersion, Integer bundledVersion, int lockVersion,
			List<String> inEffectFor, Integer organizationVersion, String forkedFromSource) {

		/** A view with no organization layer (before #370). */
		public View(String key, String displayName, String kind, String taskType,
				Set<String> scope, List<String> contextProviders,
				Map<String, Integer> contextBudgets, String instructions,
				List<Vocabulary> vocabulary, boolean localOnly, String source, int version,
				Integer forkedFromVersion, Integer bundledVersion, int lockVersion,
				List<String> inEffectFor) {
			this(key, displayName, kind, taskType, scope, contextProviders, contextBudgets,
					instructions, vocabulary, localOnly, source, version, forkedFromVersion,
					bundledVersion, lockVersion, inEffectFor, null,
					forkedFromVersion == null ? null : "BUNDLED");
		}
	}

	/** Every definition in effect in {@code projectId}: bundled, overridden by its own. */
	default List<View> effective(Long projectId) {
		return List.of();
	}

	/** The definition {@code key} as {@code projectId} sees it, or empty. */
	default Optional<View> find(Long projectId, String key) {
		return Optional.empty();
	}

	/**
	 * Issue #638: what would apply in {@code projectId} if it reverted its copy of {@code key},
	 * with what it would then be in effect for. That can differ from the layer the copy was made
	 * from: a copy of a bundled definition reverts to the organization's once there is one. Empty
	 * when the project has no copy of it, or nothing is below the copy.
	 */
	default Optional<View> revertTarget(Long projectId, String key) {
		return Optional.empty();
	}

	/** Issue #638: {@link #revertTarget(Long, String)} for an organization's copy. */
	default Optional<View> organizationRevertTarget(Long organizationId, String key) {
		return Optional.empty();
	}

	/** The bundled definition {@code key} (the baseline a fork came from), or empty. */
	default Optional<View> bundled(String key) {
		return Optional.empty();
	}

	/**
	 * #371: the definitions {@code projectId} owns - its customized copies of bundled definitions
	 * and its own keys - as a project export writes them. Bundled definitions aren't included.
	 */
	default List<View> own(Long projectId) {
		return List.of();
	}

	/**
	 * #371: write one definition from an imported project file into {@code projectId}, through
	 * the checks a create or a customize meets. The key of a definition bundled with this install
	 * becomes a customized copy of it, recording {@code forkedFromVersion} (the file's, else the
	 * bundled version); any other key becomes the project's own definition.
	 *
	 * @return the problems, in which case nothing was written; empty when it was written. An
	 *         invalid definition is reported here, never thrown, so it can't roll back the import
	 *         it is part of.
	 */
	default List<String> importDefinition(Long projectId, Draft draft, Integer forkedFromVersion,
			String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** A new project-only definition. */
	default View create(Long projectId, Draft draft, String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Change the project's own definition {@code key}. */
	default View edit(Long projectId, String key, int lockVersion, Draft draft, String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Copy the bundled definition {@code key} into the project, to edit. */
	default View fork(Long projectId, String key, String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Drop the project's copy of a bundled definition: the bundled one is back exactly. */
	default void revert(Long projectId, String key, int lockVersion) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Delete a definition the project created. */
	default void delete(Long projectId, String key, int lockVersion) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	// ---- #370: the organization layer (SystemAdmin) -----------------------------------------

	/**
	 * Every definition in effect in {@code organizationId}: bundled, overridden by the
	 * organization's own. What each of its projects starts from.
	 */
	default List<View> organizationEffective(Long organizationId) {
		return List.of();
	}

	/** The definition {@code key} as {@code organizationId} sees it, or empty. */
	default Optional<View> organizationFind(Long organizationId, String key) {
		return Optional.empty();
	}

	/**
	 * A new organization-only definition. Refused for a bundled key, and for a key a project of
	 * the organization has as its own.
	 */
	default View organizationCreate(Long organizationId, Draft draft, String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Change the organization's definition {@code key}. */
	default View organizationEdit(Long organizationId, String key, int lockVersion, Draft draft,
			String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Copy the bundled definition {@code key} into the organization, to edit. */
	default View organizationFork(Long organizationId, String key, String by) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** Drop the organization's copy of a bundled definition: the bundled one is back. */
	default void organizationRevert(Long organizationId, String key, int lockVersion) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/**
	 * Delete a definition the organization created. Projects that customized it keep their copy
	 * as their own.
	 */
	default void organizationDelete(Long organizationId, String key, int lockVersion) {
		throw new UnsupportedOperationException("authoring is not available");
	}

	/** {@code projectId} moved to another organization (or none): forget what it resolved. */
	default void organizationChanged(Long projectId) {
	}
}
