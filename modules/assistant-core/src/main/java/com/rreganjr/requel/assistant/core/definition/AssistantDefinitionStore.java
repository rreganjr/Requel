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
package com.rreganjr.requel.assistant.core.definition;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.assistant.core.context.ContextProviderRegistry;
import com.rreganjr.requel.assistant.core.persistence.AssistantDefinitionEntity;
import com.rreganjr.requel.assistant.core.persistence.AssistantDefinitionRepository;
import com.rreganjr.requel.project.InvalidDefinitionException.Problem;
import com.rreganjr.requel.project.ProjectAssistantDefinitions;

/**
 * Issue #260: where assistant definitions are read and written. Reads are cached per project
 * (bundled, its organization's and the project's own, one query to fill), and every write
 * evicts, so a bulk review reads the definitions once and an edit takes effect on the next run.
 *
 * <p>Issue #370: three layers, each overriding the one below by key: bundled, the project's
 * organization's, the project's own. A customization copies the layer directly below it, and
 * reverting it restores that layer.
 */
@Component
public class AssistantDefinitionStore implements ProjectAssistantDefinitions {

	private static final Logger log = LoggerFactory.getLogger(AssistantDefinitionStore.class);

	/** Cache key for "no project": the bundled definitions alone. */
	private static final long NO_PROJECT = -1L;

	private final AssistantDefinitionRepository repository;
	private final ObjectMapper objectMapper;
	private final AssistantDefinitionValidator validator;
	private final Clock clock;
	private final Map<Long, List<AssistantDefinition>> cache = new ConcurrentHashMap<>();

	/** Issue #264: the most definitions one project may own. */
	static final int DEFAULT_MAX_PER_PROJECT = 50;

	private int maxPerProject = DEFAULT_MAX_PER_PROJECT;
	/** Issue #370: the most definitions one organization may own (default: as a project). */
	private int maxPerOrganization = DEFAULT_MAX_PER_PROJECT;
	private ObjectProvider<com.rreganjr.requel.assistant.api.RequelAssistant<?>> beanAssistants;
	private ProjectOrganizations organizations;

	@Autowired
	public AssistantDefinitionStore(AssistantDefinitionRepository repository,
			ObjectMapper objectMapper, Environment environment,
			ObjectProvider<ContextProviderRegistry> providers) {
		this(repository, objectMapper, new AssistantDefinitionValidator(maxInputTokens(environment),
				providerIds(providers.getIfAvailable())), Clock.systemUTC());
		this.maxPerProject = environment == null ? DEFAULT_MAX_PER_PROJECT
				: Binder.get(environment).bind("requel.ai.definitions.max-per-project",
						Integer.class).orElse(DEFAULT_MAX_PER_PROJECT);
		this.maxPerOrganization = environment == null ? maxPerProject
				: Binder.get(environment).bind("requel.ai.definitions.max-per-organization",
						Integer.class).orElse(maxPerProject);
	}

	/** Issue #370: a project's organization; without it no project sees an organization layer. */
	@Autowired(required = false)
	public void setOrganizations(ProjectOrganizations organizations) {
		this.organizations = organizations;
	}

	/**
	 * Issue #264: the bean assistants, whose ids a project definition can't take. Read lazily: some
	 * of them are built from this store.
	 */
	@Autowired(required = false)
	public void setBeanAssistants(
			ObjectProvider<com.rreganjr.requel.assistant.api.RequelAssistant<?>> beanAssistants) {
		this.beanAssistants = beanAssistants;
	}

	void setMaxPerProject(int maxPerProject) {
		this.maxPerProject = maxPerProject;
	}

	void setMaxPerOrganization(int maxPerOrganization) {
		this.maxPerOrganization = maxPerOrganization;
	}

	/** #261: the registered provider ids, or the built-in set without a registry. */
	private static Set<String> providerIds(ContextProviderRegistry registry) {
		return registry == null ? AssistantDefinitionValidator.CONTEXT_PROVIDERS : registry.ids();
	}

	AssistantDefinitionStore(AssistantDefinitionRepository repository, ObjectMapper objectMapper,
			AssistantDefinitionValidator validator, Clock clock) {
		this.repository = Objects.requireNonNull(repository, "repository");
		this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper");
		this.validator = Objects.requireNonNull(validator, "validator");
		this.clock = Objects.requireNonNull(clock, "clock");
	}

	/** {@code requel.ai.max-input-tokens} (relaxed binding, as {@code AiProperties} reads it). */
	static int maxInputTokens(Environment environment) {
		if (environment == null) {
			return 16000;
		}
		return Binder.get(environment).bind("requel.ai.max-input-tokens", Integer.class)
				.orElse(16000);
	}

	public AssistantDefinitionValidator validator() {
		return validator;
	}

	/**
	 * Every definition {@code projectId} can see - bundled, overridden by its own - that serves
	 * {@code taskType}, enabled or not. Cached.
	 */
	@Transactional(readOnly = true)
	public List<AssistantDefinition> definitionsFor(Long projectId, String taskType) {
		List<AssistantDefinition> matching = new ArrayList<AssistantDefinition>();
		for (AssistantDefinition definition : visibleTo(projectId)) {
			if (Objects.equals(taskType, definition.taskType())) {
				matching.add(definition);
			}
		}
		return List.copyOf(matching);
	}

	/**
	 * Issue #264: every definition {@code projectId} can see, any task type - bundled, overridden by
	 * its own, then its own new ones. Cached.
	 */
	@Transactional(readOnly = true)
	public List<AssistantDefinition> visible(Long projectId) {
		return visibleTo(projectId);
	}

	/** The bundled definitions (cached), for the assistant toggles. */
	@Transactional(readOnly = true)
	public List<AssistantDefinition> bundled() {
		return visibleTo(null);
	}

	/**
	 * Validate {@code definition} against the definitions it would sit beside, then insert or
	 * replace it (same key and owner) and evict the cache.
	 *
	 * @param by the username making the change, or null for the system
	 * @throws InvalidAssistantDefinitionException when it breaks a rule
	 */
	@Transactional
	public AssistantDefinition save(AssistantDefinition definition, String by) {
		validator.validate(definition, neighbours(definition));
		AssistantDefinitionEntity entity = find(definition.key(), definition.projectId());
		if (entity == null) {
			entity = new AssistantDefinitionEntity(definition.key(), definition.projectId(),
					clock.instant());
			entity.setCreatedBy(by);
		}
		copy(definition, entity);
		entity.setUpdatedBy(by);
		entity.setUpdatedAt(clock.instant());
		repository.save(entity);
		evict(definition.projectId());
		return definition;
	}

	/**
	 * Seed a bundled definition: insert it if missing, replace the stored row when the stored
	 * version is lower, otherwise leave it (an operator's change to the same version stands).
	 * Never touches project rows.
	 *
	 * @return true when the row was inserted or replaced
	 */
	@Transactional
	public boolean seedBundled(AssistantDefinition definition) {
		if (definition.source() != DefinitionSource.BUNDLED || definition.projectId() != null) {
			throw new IllegalArgumentException("only bundled definitions are seeded: "
					+ definition.key());
		}
		AssistantDefinitionEntity entity = find(definition.key(), null);
		// #263: a dev override (see overrideBundled) never outlives its directory; the shipped
		// file replaces it on the next start without the override.
		boolean devOverride = entity != null && DEV_OVERRIDE.equals(entity.getUpdatedBy());
		if (entity != null && !devOverride && entity.getDefinitionVersion() >= definition.version()) {
			return false;
		}
		if (entity == null) {
			entity = new AssistantDefinitionEntity(definition.key(), null, clock.instant());
		} else if (devOverride) {
			log.info("Replacing the dev override of bundled assistant definition {} with the"
					+ " shipped version {}", definition.key(), definition.version());
		} else {
			log.info("Upgrading bundled assistant definition {} from version {} to {}",
					definition.key(), entity.getDefinitionVersion(), definition.version());
		}
		copy(definition, entity);
		entity.setUpdatedBy(null);
		entity.setUpdatedAt(clock.instant());
		repository.save(entity);
		evict(null);
		return true;
	}

	/** {@code updated_by} of a bundled row written by {@link #overrideBundled}. */
	static final String DEV_OVERRIDE = "dev-override";

	/**
	 * Issue #263, dev only: replace the bundled row for {@code definition}'s key whatever the
	 * versions, so a definition can be tuned without a rebuild. The row is marked, and the next
	 * start without the override directory reseeds the shipped file over it.
	 */
	@Transactional
	public void overrideBundled(AssistantDefinition definition) {
		if (definition.source() != DefinitionSource.BUNDLED || definition.projectId() != null) {
			throw new IllegalArgumentException("only bundled definitions are overridden: "
					+ definition.key());
		}
		AssistantDefinitionEntity entity = find(definition.key(), null);
		if (entity == null) {
			entity = new AssistantDefinitionEntity(definition.key(), null, clock.instant());
		}
		copy(definition, entity);
		entity.setUpdatedBy(DEV_OVERRIDE);
		entity.setUpdatedAt(clock.instant());
		repository.save(entity);
		evict(null);
	}

	/** Delete the project's own definitions (bundled ones are untouched) and evict its reads. */
	@Override
	@Transactional
	public int deleteForProject(Long projectId) {
		if (projectId == null) {
			return 0;
		}
		int deleted = repository.deleteByProjectId(projectId);
		evict(projectId);
		return deleted;
	}

	// ---- #264: project authoring (ProjectAssistantDefinitions) --------------------------------

	@Override
	@Transactional(readOnly = true)
	public List<ProjectAssistantDefinitions.View> effective(Long projectId) {
		Objects.requireNonNull(projectId, "projectId");
		return views(layers(projectId), false);
	}

	@Override
	@Transactional(readOnly = true)
	public java.util.Optional<ProjectAssistantDefinitions.View> find(Long projectId, String key) {
		return effective(projectId).stream().filter(v -> v.key().equals(key)).findFirst();
	}

	@Override
	@Transactional(readOnly = true)
	public java.util.Optional<ProjectAssistantDefinitions.View> revertTarget(Long projectId,
			String key) {
		Objects.requireNonNull(projectId, "projectId");
		Layers layers = layers(projectId);
		return revertTarget(layers, layers.project, key, false);
	}

	@Override
	@Transactional(readOnly = true)
	public java.util.Optional<ProjectAssistantDefinitions.View> organizationRevertTarget(
			Long organizationId, String key) {
		Objects.requireNonNull(organizationId, "organizationId");
		Layers layers = organizationLayers(organizationId);
		return revertTarget(layers, layers.organization, key, true);
	}

	/**
	 * Issue #638: drop {@code key} from {@code own}, the layer the reader writes, and read what is
	 * in effect then, the way {@link #views} reads what is in effect now.
	 */
	private java.util.Optional<ProjectAssistantDefinitions.View> revertTarget(Layers layers,
			Map<String, AssistantDefinitionEntity> own, String key, boolean organizationScope) {
		if (key == null || own.remove(key) == null) {
			return java.util.Optional.empty();
		}
		return views(layers, organizationScope).stream().filter(v -> v.key().equals(key))
				.findFirst();
	}

	@Override
	@Transactional(readOnly = true)
	public java.util.Optional<ProjectAssistantDefinitions.View> bundled(String key) {
		AssistantDefinitionEntity row = find(key, null);
		if (row == null) {
			return java.util.Optional.empty();
		}
		AssistantDefinition definition = toDefinition(row);
		return java.util.Optional.of(view(definition, row, definition.version(), null, 0,
				List.of()));
	}

	@Override
	@Transactional
	public ProjectAssistantDefinitions.View create(Long projectId,
			ProjectAssistantDefinitions.Draft draft, String by) {
		Objects.requireNonNull(projectId, "projectId");
		List<Problem> problems = new ArrayList<>();
		DefinitionKind kind = kind(draft.kind(), problems);
		String key = draft.key() == null ? null : draft.key().strip();
		Layers layers = layers(projectId);
		AssistantDefinitionEntity below = key == null ? null : layers.below(key);
		if (below != null) {
			problems.add(new Problem("key", "key " + key + " is " + layerName(below)
					+ " definition's; customize (fork) it instead"));
		} else if (key != null && layers.project.containsKey(key)) {
			problems.add(new Problem("key", "the project already has a definition " + key));
		}
		AssistantDefinition definition = fromDraft(key, kind, taskType(kind),
				outputSchema(kind), outputSchemaVersion(kind), draft, 1, projectId, null, true,
				DefinitionSource.PROJECT);
		problems.addAll(AssistantDefinitionValidator.projectProblems(definition, null, null,
				reservedKeys(), projectCount(projectId), maxPerProject, draft.executorBean()));
		return write(definition, null, problems, by, null, null);
	}

	@Override
	@Transactional(readOnly = true)
	public List<ProjectAssistantDefinitions.View> own(Long projectId) {
		Objects.requireNonNull(projectId, "projectId");
		List<ProjectAssistantDefinitions.View> views = new ArrayList<>();
		Layers layers = layers(projectId);
		for (AssistantDefinitionEntity row : layers.project.values()) {
			views.add(view(toDefinition(row), row, layers.version(layers.bundled, row),
					layers.version(layers.organization, row), row.getLockVersion(), List.of()));
		}
		return views;
	}

	/**
	 * #371. Every check runs before anything is written, and an invalid definition comes back as
	 * problems: an exception leaving this transactional method would mark the import's transaction
	 * rollback-only.
	 */
	@Override
	@Transactional
	public List<String> importDefinition(Long projectId, ProjectAssistantDefinitions.Draft draft,
			Integer forkedFromVersion, String by) {
		Objects.requireNonNull(projectId, "projectId");
		List<Problem> problems = new ArrayList<>();
		DefinitionKind kind = kind(draft.kind(), problems);
		String key = draft.key() == null ? null : draft.key().strip();
		Layers layers = layers(projectId);
		// #370: a customization is of the destination's layer below: its organization's, else
		// the bundled definition
		AssistantDefinitionEntity belowRow = key == null ? null : layers.below(key);
		AssistantDefinition below = belowRow == null ? null : toDefinition(belowRow);
		if (key != null && layers.project.containsKey(key)) {
			problems.add(new Problem("key", "the project already has a definition " + key));
		}
		AssistantDefinition definition;
		if (below != null) {
			// A customized copy: the layer below's task and output schema, the file's content.
			if (kind != null && kind != below.kind()) {
				problems.add(new Problem("kind", "a customized " + key + " must be a "
						+ below.kind() + " definition, as " + layerName(belowRow) + " one is"));
			}
			boolean bundledBelow = below.source() == DefinitionSource.BUNDLED;
			definition = fromDraft(key, below.kind(), below.taskType(),
					below.outputSchemaName(), below.outputSchemaVersion(), draft, 1, projectId,
					forkedFromVersion == null || !bundledBelow ? below.version()
							: forkedFromVersion,
					below.enabled(), DefinitionSource.PROJECT);
		} else {
			// Decision 5: a copy of a definition this install doesn't bundle is the project's own.
			definition = fromDraft(key, kind, taskType(kind), outputSchema(kind),
					outputSchemaVersion(kind), draft, 1, projectId, null, true,
					DefinitionSource.PROJECT);
		}
		problems.addAll(AssistantDefinitionValidator.projectProblems(definition, null, below,
				reservedKeys(), projectCount(projectId), maxPerProject, draft.executorBean()));
		try {
			validator.validate(definition, neighbours(definition), problems);
		} catch (InvalidAssistantDefinitionException e) {
			return e.fieldProblems().stream()
					.map(problem -> problem.field() + ": " + problem.message()).toList();
		}
		write(definition, null, List.of(), by, null,
				belowRow == null ? null : below.source().name());
		return List.of();
	}

	@Override
	@Transactional
	public ProjectAssistantDefinitions.View edit(Long projectId, String key, int lockVersion,
			ProjectAssistantDefinitions.Draft draft, String by) {
		AssistantDefinitionEntity row = projectRow(projectId, key);
		checkLock(row, lockVersion);
		AssistantDefinition stored = toDefinition(row);
		DefinitionKind kind = stored.kind();
		List<Problem> problems = new ArrayList<>();
		if (draft.kind() != null && !draft.kind().isBlank()) {
			kind = kind(draft.kind(), problems);
		}
		AssistantDefinition definition = fromDraft(key, kind == null ? stored.kind() : kind,
				stored.taskType(), stored.outputSchemaName(), stored.outputSchemaVersion(), draft,
				stored.version() + 1, projectId, stored.forkedFromVersion(), stored.enabled(),
				DefinitionSource.PROJECT);
		problems.addAll(AssistantDefinitionValidator.projectProblems(definition, stored,
				null, reservedKeys(), 0, maxPerProject, draft.executorBean()));
		return write(definition, row, problems, by, null, null);
	}

	@Override
	@Transactional
	public ProjectAssistantDefinitions.View fork(Long projectId, String key, String by) {
		Objects.requireNonNull(projectId, "projectId");
		Layers layers = layers(projectId);
		AssistantDefinitionEntity belowRow = key == null ? null : layers.below(key);
		if (belowRow == null) {
			throw invalid(key, "key", "there is no bundled or organization definition " + key);
		}
		if (layers.project.containsKey(key)) {
			throw invalid(key, "key", "the project has already customized " + key);
		}
		AssistantDefinition definition = copyOf(toDefinition(belowRow), DefinitionSource.PROJECT,
				projectId);
		List<Problem> problems = new ArrayList<>(AssistantDefinitionValidator.projectProblems(
				definition, null, toDefinition(belowRow), reservedKeys(), projectCount(projectId),
				maxPerProject, null));
		return write(definition, null, problems, by, null, sourceOf(belowRow).name());
	}

	@Override
	@Transactional
	public void revert(Long projectId, String key, int lockVersion) {
		AssistantDefinitionEntity row = projectRow(projectId, key);
		if (layers(projectId).below(key) == null) {
			throw invalid(key, "key", key + " is the project's own definition; delete it instead");
		}
		checkLock(row, lockVersion);
		repository.delete(row);
		evict(projectId);
	}

	@Override
	@Transactional
	public void delete(Long projectId, String key, int lockVersion) {
		AssistantDefinitionEntity row = projectRow(projectId, key);
		AssistantDefinitionEntity below = layers(projectId).below(key);
		if (below != null) {
			throw invalid(key, "key", key + " customizes " + layerName(below)
					+ " definition; revert it instead");
		}
		checkLock(row, lockVersion);
		repository.delete(row);
		evict(projectId);
	}

	@Override
	public void organizationChanged(Long projectId) {
		if (projectId != null) {
			evict(projectId);
		}
	}

	// ---- #370: organization authoring --------------------------------------------------------

	@Override
	@Transactional(readOnly = true)
	public List<ProjectAssistantDefinitions.View> organizationEffective(Long organizationId) {
		Objects.requireNonNull(organizationId, "organizationId");
		return views(organizationLayers(organizationId), true);
	}

	@Override
	@Transactional(readOnly = true)
	public java.util.Optional<ProjectAssistantDefinitions.View> organizationFind(
			Long organizationId, String key) {
		return organizationEffective(organizationId).stream().filter(v -> v.key().equals(key))
				.findFirst();
	}

	@Override
	@Transactional
	public ProjectAssistantDefinitions.View organizationCreate(Long organizationId,
			ProjectAssistantDefinitions.Draft draft, String by) {
		Objects.requireNonNull(organizationId, "organizationId");
		List<Problem> problems = new ArrayList<>();
		DefinitionKind kind = kind(draft.kind(), problems);
		String key = draft.key() == null ? null : draft.key().strip();
		Layers layers = organizationLayers(organizationId);
		if (key != null && layers.bundled.containsKey(key)) {
			problems.add(new Problem("key", "key " + key + " is a bundled definition's; customize"
					+ " (fork) it instead"));
		} else if (key != null && layers.organization.containsKey(key)) {
			problems.add(new Problem("key", "the organization already has a definition " + key));
		} else if (key != null) {
			List<String> owners = projectsOwning(organizationId, key);
			if (!owners.isEmpty()) {
				problems.add(new Problem("key", "project" + (owners.size() == 1 ? " " : "s ")
						+ String.join(", ", owners) + (owners.size() == 1 ? " has" : " have")
						+ " its own definition " + key + "; rename it there first, or pick"
						+ " another key"));
			}
		}
		AssistantDefinition definition = fromDraft(key, kind, taskType(kind),
				outputSchema(kind), outputSchemaVersion(kind), draft, 1, null, null, true,
				DefinitionSource.ORGANIZATION);
		problems.addAll(organizationProblems(definition, null, null, organizationId,
				draft.executorBean()));
		return write(definition, null, problems, by, organizationId, null);
	}

	@Override
	@Transactional
	public ProjectAssistantDefinitions.View organizationEdit(Long organizationId, String key,
			int lockVersion, ProjectAssistantDefinitions.Draft draft, String by) {
		AssistantDefinitionEntity row = organizationRow(organizationId, key);
		checkLock(row, lockVersion);
		AssistantDefinition stored = toDefinition(row);
		DefinitionKind kind = stored.kind();
		List<Problem> problems = new ArrayList<>();
		if (draft.kind() != null && !draft.kind().isBlank()) {
			kind = kind(draft.kind(), problems);
		}
		AssistantDefinition definition = fromDraft(key, kind == null ? stored.kind() : kind,
				stored.taskType(), stored.outputSchemaName(), stored.outputSchemaVersion(), draft,
				stored.version() + 1, null, stored.forkedFromVersion(), stored.enabled(),
				DefinitionSource.ORGANIZATION);
		problems.addAll(organizationProblems(definition, stored, null, null,
				draft.executorBean()));
		return write(definition, row, problems, by, organizationId, null);
	}

	@Override
	@Transactional
	public ProjectAssistantDefinitions.View organizationFork(Long organizationId, String key,
			String by) {
		Objects.requireNonNull(organizationId, "organizationId");
		AssistantDefinitionEntity bundledRow = key == null ? null : find(key, null);
		if (bundledRow == null) {
			throw invalid(key, "key", "there is no bundled definition " + key);
		}
		if (organizationRowOrNull(organizationId, key) != null) {
			throw invalid(key, "key", "the organization has already customized " + key);
		}
		AssistantDefinition bundled = toDefinition(bundledRow);
		AssistantDefinition definition = copyOf(bundled, DefinitionSource.ORGANIZATION, null);
		return write(definition, null, organizationProblems(definition, null, bundled,
				organizationId, null), by, organizationId, DefinitionSource.BUNDLED.name());
	}

	@Override
	@Transactional
	public void organizationRevert(Long organizationId, String key, int lockVersion) {
		AssistantDefinitionEntity row = organizationRow(organizationId, key);
		if (find(key, null) == null) {
			throw invalid(key, "key", key
					+ " is the organization's own definition; delete it instead");
		}
		checkLock(row, lockVersion);
		repository.delete(row);
		cache.clear();
	}

	@Override
	@Transactional
	public void organizationDelete(Long organizationId, String key, int lockVersion) {
		AssistantDefinitionEntity row = organizationRow(organizationId, key);
		if (find(key, null) != null) {
			throw invalid(key, "key", key + " customizes a bundled definition; revert it instead");
		}
		checkLock(row, lockVersion);
		repository.delete(row);
		// the projects' customizations of it have nothing below them now: they're their own
		List<Long> projectIds = projectIdsIn(organizationId);
		if (!projectIds.isEmpty()) {
			for (AssistantDefinitionEntity custom : repository
					.findByDefinitionKeyAndForkedFromSourceAndProjectIdIn(key,
							DefinitionSource.ORGANIZATION.name(), projectIds)) {
				custom.setForkedFromSource(null);
				custom.setForkedFromVersion(null);
				repository.save(custom);
			}
		}
		cache.clear();
	}

	/** The validator's authoring checks, with the organization's limit in place of a project's. */
	private List<Problem> organizationProblems(AssistantDefinition definition,
			AssistantDefinition stored, AssistantDefinition bundled, Long newIn,
			String requestedExecutorBean) {
		List<Problem> problems = new ArrayList<>(AssistantDefinitionValidator.projectProblems(
				definition, stored, bundled, reservedKeys(), 0, Integer.MAX_VALUE,
				requestedExecutorBean));
		if (newIn != null) {
			long count = repository.countByOrganizationId(newIn);
			if (count >= maxPerOrganization) {
				problems.add(new Problem("key", "the organization already has " + count
						+ " definitions; the limit is " + maxPerOrganization
						+ " (requel.ai.definitions.max-per-organization)"));
			}
		}
		return problems;
	}

	private AssistantDefinitionEntity organizationRow(Long organizationId, String key) {
		Objects.requireNonNull(organizationId, "organizationId");
		AssistantDefinitionEntity row = organizationRowOrNull(organizationId, key);
		if (row == null) {
			throw invalid(key, "key", "the organization has no definition " + key
					+ (key != null && find(key, null) != null ? "; customize the bundled one first"
							: ""));
		}
		return row;
	}

	private AssistantDefinitionEntity organizationRowOrNull(Long organizationId, String key) {
		return key == null ? null
				: repository.findByDefinitionKeyAndOrganizationId(key, organizationId).orElse(null);
	}

	private List<Long> projectIdsIn(Long organizationId) {
		return organizations == null ? List.of()
				: organizations.projectsIn(organizationId).stream()
						.map(ProjectOrganizations.ProjectRef::id).toList();
	}

	/** The names of the organization's projects with their own definition {@code key}. */
	private List<String> projectsOwning(Long organizationId, String key) {
		if (organizations == null) {
			return List.of();
		}
		Map<Long, String> names = new LinkedHashMap<>();
		for (ProjectOrganizations.ProjectRef project : organizations.projectsIn(organizationId)) {
			names.put(project.id(), project.name());
		}
		if (names.isEmpty()) {
			return List.of();
		}
		return repository.findByDefinitionKeyAndProjectIdIn(key, names.keySet()).stream()
				.map(row -> names.get(row.getProjectId())).sorted().toList();
	}

	/** {@code from}, copied for a new owner at version 1, remembering the version it copied. */
	private static AssistantDefinition copyOf(AssistantDefinition from, DefinitionSource source,
			Long projectId) {
		return new AssistantDefinition(from.key(), from.displayName(), from.kind(),
				from.taskType(), from.scope(), from.contextProviders(), from.instructions(),
				from.vocabulary(), from.outputSchemaName(), from.outputSchemaVersion(),
				from.enabled(), 1, source, projectId, from.version(), from.executorBean(),
				from.contextBudgets(), from.localOnly());
	}

	// ---- #370: layers -------------------------------------------------------------------------

	/**
	 * The rows a project (or an organization) sees, by layer and key. {@code project} is empty for
	 * an organization's.
	 */
	private record Layers(Map<String, AssistantDefinitionEntity> bundled,
			Map<String, AssistantDefinitionEntity> organization,
			Map<String, AssistantDefinitionEntity> project) {

		/** The row a customization of {@code key} copies: the organization's, else the bundled. */
		AssistantDefinitionEntity below(String key) {
			AssistantDefinitionEntity row = organization.get(key);
			return row != null ? row : bundled.get(key);
		}

		/** Every key, bundled first, then the organization's, then the project's. */
		Set<String> keys() {
			Set<String> keys = new java.util.LinkedHashSet<>(bundled.keySet());
			keys.addAll(organization.keySet());
			keys.addAll(project.keySet());
			return keys;
		}

		AssistantDefinitionEntity effective(String key) {
			AssistantDefinitionEntity row = project.get(key);
			return row != null ? row : below(key);
		}

		Integer version(Map<String, AssistantDefinitionEntity> layer,
				AssistantDefinitionEntity row) {
			AssistantDefinitionEntity other = layer.get(row.getDefinitionKey());
			return other == null ? null : other.getDefinitionVersion();
		}
	}

	private Layers layers(Long projectId) {
		Long organizationId = organizationOf(projectId);
		return split(repository.findVisibleTo(projectId, organizationId));
	}

	private Layers organizationLayers(Long organizationId) {
		return split(repository.findVisibleToOrganization(organizationId));
	}

	private static Layers split(List<AssistantDefinitionEntity> rows) {
		Map<String, AssistantDefinitionEntity> bundled = new LinkedHashMap<>();
		Map<String, AssistantDefinitionEntity> organization = new LinkedHashMap<>();
		Map<String, AssistantDefinitionEntity> project = new LinkedHashMap<>();
		for (AssistantDefinitionEntity row : rows) {
			(row.getProjectId() != null ? project
					: row.getOrganizationId() != null ? organization : bundled)
					.put(row.getDefinitionKey(), row);
		}
		return new Layers(bundled, organization, project);
	}

	private Long organizationOf(Long projectId) {
		return projectId == null || organizations == null ? null
				: organizations.organizationOf(projectId);
	}

	private static DefinitionSource sourceOf(AssistantDefinitionEntity row) {
		return row.getProjectId() != null ? DefinitionSource.PROJECT
				: row.getOrganizationId() != null ? DefinitionSource.ORGANIZATION
						: DefinitionSource.BUNDLED;
	}

	/** "a bundled" or "the organization's", for messages. */
	private static String layerName(AssistantDefinitionEntity row) {
		return sourceOf(row) == DefinitionSource.ORGANIZATION ? "the organization's"
				: "a bundled";
	}

	private List<AssistantDefinition> definitions(Layers layers) {
		List<AssistantDefinition> definitions = new ArrayList<>();
		for (String key : layers.keys()) {
			definitions.add(toDefinition(layers.effective(key)));
		}
		return definitions;
	}

	/**
	 * Each key's definition in effect as a view; the rows of the layer the reader writes (the
	 * project's, or the organization's for {@code organizationScope}) carry their lock.
	 */
	private List<ProjectAssistantDefinitions.View> views(Layers layers,
			boolean organizationScope) {
		List<AssistantDefinition> effective = definitions(layers);
		List<ProjectAssistantDefinitions.View> views = new ArrayList<>();
		for (String key : layers.keys()) {
			AssistantDefinitionEntity row = layers.effective(key);
			DefinitionSource source = sourceOf(row);
			boolean writable = source == DefinitionSource.PROJECT
					|| (organizationScope && source == DefinitionSource.ORGANIZATION);
			AssistantDefinition definition = toDefinition(row);
			views.add(view(definition, row, layers.version(layers.bundled, row),
					layers.version(layers.organization, row), writable ? row.getLockVersion() : 0,
					inEffectFor(definition, effective)));
		}
		views.sort(java.util.Comparator.comparing(ProjectAssistantDefinitions.View::taskType)
				.thenComparing(ProjectAssistantDefinitions.View::key));
		return List.copyOf(views);
	}

	/**
	 * Validate and write a project's definition, or (#370) an organization's when
	 * {@code organizationId} is set. A new row records {@code forkedFromSource}, the layer it
	 * copied; an existing row keeps its own.
	 */
	private ProjectAssistantDefinitions.View write(AssistantDefinition definition,
			AssistantDefinitionEntity row, List<Problem> problems, String by,
			Long organizationId, String forkedFromSource) {
		Collection<AssistantDefinition> neighbours = organizationId == null
				? neighbours(definition) : definitions(organizationLayers(organizationId));
		validator.validate(definition, neighbours, problems);
		AssistantDefinitionEntity entity = row;
		if (entity == null) {
			entity = new AssistantDefinitionEntity(definition.key(), definition.projectId(),
					clock.instant());
			entity.setCreatedBy(by);
			entity.setOrganizationId(organizationId);
			entity.setForkedFromSource(forkedFromSource);
		}
		copy(definition, entity);
		entity.setUpdatedBy(by);
		entity.setUpdatedAt(clock.instant());
		AssistantDefinitionEntity saved = repository.saveAndFlush(entity);
		if (organizationId != null) {
			cache.clear(); // every project of the organization resolves through it
		} else {
			evict(definition.projectId());
		}
		Layers layers = organizationId != null ? organizationLayers(organizationId)
				: layers(definition.projectId());
		return view(definition, saved, layers.version(layers.bundled, saved),
				layers.version(layers.organization, saved), saved.getLockVersion(),
				inEffectFor(definition, definitions(layers)));
	}

	private AssistantDefinitionEntity projectRow(Long projectId, String key) {
		Objects.requireNonNull(projectId, "projectId");
		AssistantDefinitionEntity row = key == null ? null : find(key, projectId);
		if (row == null) {
			AssistantDefinitionEntity below = key == null ? null : layers(projectId).below(key);
			throw invalid(key, "key", "the project has no definition " + key
					+ (below != null ? "; customize " + layerName(below).replace("a bundled",
							"the bundled") + " one first" : ""));
		}
		return row;
	}

	private static void checkLock(AssistantDefinitionEntity row, int lockVersion) {
		if (row.getLockVersion() != lockVersion) {
			throw com.rreganjr.platform.exception.EntityLockException.staleEntity(
					com.rreganjr.requel.project.AssistantDefinition.class, null,
					com.rreganjr.platform.exception.EntityExceptionActionType.Updating);
		}
	}

	private static InvalidAssistantDefinitionException invalid(String key, String field,
			String message) {
		return new InvalidAssistantDefinitionException(key, List.of(new Problem(field, message)));
	}

	private int projectCount(Long projectId) {
		return (int) repository.countByProjectId(projectId);
	}

	private Set<String> reservedKeys() {
		Set<String> keys = new java.util.HashSet<>();
		if (beanAssistants != null) {
			beanAssistants.forEach(assistant -> keys.add(assistant.assistantId()));
		}
		return keys;
	}

	private static DefinitionKind kind(String value, List<Problem> problems) {
		try {
			return DefinitionKind.valueOf(value == null ? "" : value.strip().toUpperCase(
					java.util.Locale.ROOT));
		} catch (IllegalArgumentException e) {
			problems.add(new Problem("kind", "kind must be one of REVIEW, POLICY, CORPUS, EXTRACT, PROPOSE"));
			return null;
		}
	}

	/** The task type a new definition of {@code kind} serves. */
	static String taskType(DefinitionKind kind) {
		if (kind == DefinitionKind.POLICY) {
			return AssistantDefinition.POLICY_REVIEW;
		}
		if (kind == DefinitionKind.EXTRACT) {
			return AssistantDefinition.REQUIREMENTS_EXTRACT;
		}
		if (kind == DefinitionKind.PROPOSE) {
			return AssistantDefinition.REQUIREMENTS_PROPOSE;
		}
		return kind == DefinitionKind.CORPUS ? AssistantDefinition.CORPUS_REVIEW
				: REQUIREMENTS_REVIEW;
	}

	/** The review task (#255); a REVIEW definition serves it. */
	static final String REQUIREMENTS_REVIEW = "REQUIREMENTS_REVIEW";

	private static String outputSchema(DefinitionKind kind) {
		if (kind == DefinitionKind.POLICY) {
			return AssistantDefinition.POLICY_OUTPUT_SCHEMA;
		}
		if (kind == DefinitionKind.EXTRACT) {
			return AssistantDefinition.EXTRACT_OUTPUT_SCHEMA;
		}
		if (kind == DefinitionKind.PROPOSE) {
			return AssistantDefinition.PROPOSE_OUTPUT_SCHEMA;
		}
		return kind == DefinitionKind.CORPUS ? AssistantDefinition.CORPUS_OUTPUT_SCHEMA
				: "RequirementsReviewOutput";
	}

	private static String outputSchemaVersion(DefinitionKind kind) {
		return kind == DefinitionKind.REVIEW || kind == null ? "2" : "1";
	}

	private static AssistantDefinition fromDraft(String key, DefinitionKind kind, String taskType,
			String schema, String schemaVersion, ProjectAssistantDefinitions.Draft draft,
			int version, Long projectId, Integer forkedFromVersion, boolean enabled,
			DefinitionSource source) {
		List<VocabularyEntry> vocabulary = new ArrayList<>();
		for (ProjectAssistantDefinitions.Vocabulary entry : draft.vocabulary()) {
			// a missing entry becomes a typeless one, which validation reports
			vocabulary.add(entry == null ? new VocabularyEntry(null, null, null)
					: new VocabularyEntry(strip(entry.type()), strip(entry.description()),
							strip(entry.category())));
		}
		return new AssistantDefinition(key, strip(draft.displayName()),
				kind == null ? DefinitionKind.REVIEW : kind, taskType, draft.scope(),
				draft.contextProviders(), draft.instructions(), vocabulary, schema, schemaVersion,
				enabled, version, source, projectId, forkedFromVersion, null,
				draft.contextBudgets(), draft.localOnly());
	}

	private static String strip(String value) {
		return value == null ? null : value.strip();
	}

	/**
	 * The entity types (or set kinds) {@code definition} covers among {@code effective}, the
	 * definitions in effect in its project: a specific definition beats the fallback for its
	 * types (as {@code SimpleAssistantRegistry} decides it), and a policy with an empty scope
	 * covers every type.
	 */
	static List<String> inEffectFor(AssistantDefinition definition,
			Collection<AssistantDefinition> effective) {
		Set<String> types = definition.isCorpus() ? AssistantDefinition.CORPUS_SET_KINDS
				: definition.isImport() ? AssistantDefinition.EXTRACT_TARGETS
						: AssistantDefinitionValidator.REVIEWABLE_TYPES;
		Set<String> covered = new java.util.TreeSet<>();
		if (definition.isPolicy() || !definition.isFallback()) {
			for (String type : types) {
				if (definition.appliesTo(type)) {
					covered.add(type);
				}
			}
			return List.copyOf(covered);
		}
		covered.addAll(types);
		for (AssistantDefinition other : effective) {
			if (Objects.equals(other.taskType(), definition.taskType())) {
				covered.removeAll(other.scope());
			}
		}
		return List.copyOf(covered);
	}

	private static ProjectAssistantDefinitions.View view(AssistantDefinition definition,
			AssistantDefinitionEntity row, Integer bundledVersion, Integer organizationVersion,
			int lockVersion, List<String> inEffectFor) {
		List<ProjectAssistantDefinitions.Vocabulary> vocabulary = new ArrayList<>();
		for (VocabularyEntry entry : definition.vocabulary()) {
			vocabulary.add(new ProjectAssistantDefinitions.Vocabulary(entry.type(),
					entry.description(), entry.category()));
		}
		return new ProjectAssistantDefinitions.View(definition.key(), definition.displayName(),
				definition.kind().name(), definition.taskType(),
				new java.util.TreeSet<>(definition.scope()), definition.contextProviders(),
				definition.contextBudgets(), definition.instructions(), List.copyOf(vocabulary),
				definition.localOnly(), definition.source().name(), definition.version(),
				definition.forkedFromVersion(), bundledVersion,
				definition.source() == DefinitionSource.BUNDLED ? 0 : lockVersion, inEffectFor,
				organizationVersion, row == null ? null : row.getForkedFromSource());
	}

	/** Drop every cached read. */
	public void evictAll() {
		cache.clear();
	}

	private void evict(Long projectId) {
		if (projectId == null) {
			cache.clear();
		} else {
			cache.remove(projectId);
		}
	}

	private List<AssistantDefinition> visibleTo(Long projectId) {
		long cacheKey = projectId == null ? NO_PROJECT : projectId;
		return cache.computeIfAbsent(cacheKey, k -> load(projectId));
	}

	private List<AssistantDefinition> load(Long projectId) {
		// #370: bundled, overridden by the organization's, overridden by the project's own
		Layers layers = projectId == null
				? split(repository.findByProjectIdIsNullAndOrganizationIdIsNull())
				: layers(projectId);
		return List.copyOf(definitions(layers));
	}

	private Collection<AssistantDefinition> neighbours(AssistantDefinition definition) {
		return visibleTo(definition.projectId());
	}

	private AssistantDefinitionEntity find(String key, Long projectId) {
		return (projectId == null
				? repository.findByDefinitionKeyAndProjectIdIsNullAndOrganizationIdIsNull(key)
				: repository.findByDefinitionKeyAndProjectId(key, projectId)).orElse(null);
	}

	private void copy(AssistantDefinition definition, AssistantDefinitionEntity entity) {
		entity.setDisplayName(definition.displayName());
		entity.setKind(definition.kind().name());
		entity.setTaskType(definition.taskType());
		entity.setScopeJson(json(new java.util.TreeSet<String>(definition.scope())));
		entity.setContextProvidersJson(json(definition.contextProviders()));
		entity.setContextBudgetsJson(definition.contextBudgets().isEmpty() ? null
				: json(new java.util.TreeMap<String, Integer>(definition.contextBudgets())));
		entity.setInstructions(definition.instructions());
		entity.setVocabularyJson(json(definition.vocabulary()));
		entity.setOutputSchemaName(definition.outputSchemaName());
		entity.setOutputSchemaVersion(definition.outputSchemaVersion());
		entity.setEnabled(definition.enabled());
		entity.setDefinitionVersion(definition.version());
		entity.setSource(definition.source().name());
		entity.setForkedFromVersion(definition.forkedFromVersion());
		entity.setExecutorBean(definition.executorBean());
		entity.setLocalOnly(definition.localOnly());
	}

	AssistantDefinition toDefinition(AssistantDefinitionEntity row) {
		return new AssistantDefinition(row.getDefinitionKey(), row.getDisplayName(),
				DefinitionKind.valueOf(row.getKind()), row.getTaskType(),
				read(row.getScopeJson(), new TypeReference<Set<String>>() {
				}), read(row.getContextProvidersJson(), new TypeReference<List<String>>() {
				}), row.getInstructions(),
				read(row.getVocabularyJson(), new TypeReference<List<VocabularyEntry>>() {
				}), row.getOutputSchemaName(), row.getOutputSchemaVersion(), row.isEnabled(),
				row.getDefinitionVersion(), DefinitionSource.valueOf(row.getSource()),
				row.getProjectId(), row.getForkedFromVersion(), row.getExecutorBean(),
				row.getContextBudgetsJson() == null ? Map.of()
						: read(row.getContextBudgetsJson(), new TypeReference<Map<String, Integer>>() {
						}), row.isLocalOnly());
	}

	private String json(Object value) {
		try {
			return objectMapper.writeValueAsString(value);
		} catch (JsonProcessingException e) {
			throw new IllegalStateException("could not write assistant definition JSON", e);
		}
	}

	private <T> T read(String json, TypeReference<T> type) {
		try {
			return objectMapper.readValue(json == null || json.isBlank() ? "[]" : json, type);
		} catch (JsonProcessingException e) {
			throw new IllegalStateException("could not read assistant definition JSON: " + json, e);
		}
	}
}
