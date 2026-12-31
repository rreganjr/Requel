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
package com.rreganjr.requel.ai;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.spi.AnnotationFreshness;
import com.rreganjr.requel.assistant.ai.AiProperties;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.SimpleAssistantRegistry;
import com.rreganjr.requel.assistant.core.corpus.CorpusCandidateFinder;
import com.rreganjr.requel.assistant.core.corpus.CorpusFinderAssistant;
import com.rreganjr.requel.assistant.core.corpus.CorpusMembers;
import com.rreganjr.requel.assistant.core.corpus.CorpusMembers.SetKind;
import com.rreganjr.requel.assistant.core.corpus.CorpusPackBuilder;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunEntity;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunReadService;
import com.rreganjr.requel.assistant.core.persistence.JpaAssistantRunStore;
import com.rreganjr.requel.command.AnalysisRequestDispatcher;
import com.rreganjr.requel.project.EntityKeys;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.StakeholderAuthorizationChecker;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.service.api.dto.AiReviewAvailabilityDto;
import com.rreganjr.requel.service.api.dto.CorpusRunDto;
import com.rreganjr.requel.service.api.dto.CorpusScopeDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * Issue #266: explicit corpus runs over a set of entities, a project or a goal or use case with
 * what hangs off it. {@code CANDIDATES} is "Scan wording" (the non-AI finder);
 * {@code ANALYSIS} is "Review with AI". Nothing else ever dispatches these task types, so a
 * corpus run never follows an edit. #639: users know it as the Consistency review.
 *
 * <p>Reading needs access to the project; a run writes issues, so it needs
 * {@code Annotation[Edit]} (#639).
 */
@Service
public class CorpusAnalysisService {

	/** What to run. */
	public enum Mode {
		CANDIDATES(CorpusFinderAssistant.TASK_TYPE), ANALYSIS(CORPUS_REVIEW);

		private final String taskType;

		Mode(String taskType) {
			this.taskType = taskType;
		}

		public String taskType() {
			return taskType;
		}

		static Mode parse(String value) {
			try {
				return Mode.valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
			} catch (RuntimeException e) {
				throw new IllegalArgumentException("Unknown corpus mode: " + value
						+ " (known: CANDIDATES, ANALYSIS)");
			}
		}

		static Mode ofTask(String taskType) {
			return CORPUS_REVIEW.equals(taskType) ? ANALYSIS : CANDIDATES;
		}
	}

	/** The AI consistency review's task. */
	public static final String CORPUS_REVIEW = "CORPUS_REVIEW";

	private static final Map<String, Class<? extends ProjectOrDomainEntity>> ROOT_TYPES = Map.of(
			"GOAL", Goal.class, "USE_CASE", UseCase.class);

	/** #639: the scope preview's groups, in reading order. */
	private static final List<String> SCOPE_TYPES = List.of("Goal", "Story", "Actor", "UseCase",
			"Scenario", "Step", "GlossaryTerm");

	/** #639: an assistant's id and the exception's class in front of a failed run's message. */
	private static final Pattern FAILURE_PREFIX = Pattern
			.compile("(^|; )[\\w.-]+ (?:apply )?failed: (?:(?:\\w+\\.)+\\w+: )?");

	private final ProjectRepository projectRepository;
	private final CurrentUserResolver currentUserResolver;
	private final AnalysisRequestDispatcher dispatcher;
	private final AssistantRunReadService runReadService;
	private final AnnotationRepository annotationRepository;
	private final AnnotationFreshness freshness;
	private final TransactionTemplate readTransaction;
	private AiProperties aiProperties;
	private SimpleAssistantRegistry registry;

	/** Issue #486: the AI review needs a corpus definition in effect. */
	static final String CORPUS_OFF = "AI consistency review is switched off for this project.";

	@Autowired
	public CorpusAnalysisService(ProjectRepository projectRepository,
			CurrentUserResolver currentUserResolver, AnalysisRequestDispatcher dispatcher,
			AssistantRunReadService runReadService, AnnotationRepository annotationRepository,
			AnnotationFreshness freshness, PlatformTransactionManager transactionManager) {
		this.projectRepository = projectRepository;
		this.currentUserResolver = currentUserResolver;
		this.dispatcher = dispatcher;
		this.runReadService = runReadService;
		this.annotationRepository = annotationRepository;
		this.freshness = freshness;
		this.readTransaction = new TransactionTemplate(transactionManager);
		this.readTransaction.setReadOnly(true);
	}

	/** Issue #486: without AI properties (AI off at build time) an AI analysis can never run. */
	@Autowired(required = false)
	public void setAiProperties(AiProperties aiProperties) {
		this.aiProperties = aiProperties;
	}

	/** Issue #486: which corpus definitions are in effect; without it, none is. */
	@Autowired(required = false)
	public void setRegistry(SimpleAssistantRegistry registry) {
		this.registry = registry;
	}

	/**
	 * Issue #486: whether an AI review ({@code ANALYSIS}) of {@code projectId} can run, and why
	 * not: AI off on the server, the project not on the allowlist, or no corpus definition in
	 * effect after the project's switches. The page asks this before it offers "Review with AI",
	 * the way the editors do (#387). Needs access to the project.
	 *
	 * @param set #639: the kind of set the review is for, or null for any
	 */
	public AiReviewAvailabilityDto availability(Long projectId, String set) {
		User user = currentUserResolver.resolve();
		SetKind kind = set == null ? null : setKind(set);
		readTransaction.execute(status -> project(projectId, user));
		String reason = analysisUnavailableReason(projectId, kind);
		return new AiReviewAvailabilityDto(reason == null, reason);
	}

	private String analysisUnavailableReason(Long projectId, SetKind kind) {
		if (aiProperties == null || !aiProperties.isEnabled()) {
			return AiReviewService.AI_OFF;
		}
		List<String> allowlist = aiProperties.getProjectAllowlist();
		if (allowlist != null && !allowlist.isEmpty() && !allowlist.contains(String.valueOf(projectId))) {
			return AiReviewService.NOT_ALLOWLISTED;
		}
		if (registry == null || !registry.anyCorpusReview(projectId)) {
			return CORPUS_OFF;
		}
		if (kind != null && !registry.corpusReviewCovers(projectId, kind)) {
			return "This project's AI consistency review doesn't cover " + switch (kind) {
				case PROJECT -> "the whole project";
				case GOAL -> "goals";
				case USE_CASE -> "use cases";
			} + ".";
		}
		return null;
	}

	/**
	 * Dispatch a corpus run over the set {@code set} ({@code PROJECT}, {@code GOAL} or
	 * {@code USE_CASE}; the latter two with {@code root}, an id or a key) of {@code projectId}.
	 *
	 * @return #639: the id of the run queued, or null when it could not be queued
	 * @throws IllegalArgumentException for an unknown set or mode, a missing root, or a root in
	 *             another project
	 * @throws com.rreganjr.platform.exception.NoSuchEntityException if the project or root does
	 *             not exist
	 * @throws AuthorizationException without access to the project, or (#639) without
	 *             {@code Annotation[Edit]} on it
	 * @throws AiReviewUnavailableException for an AI review that can't run (#486)
	 */
	public String request(Long projectId, String set, String root, String mode) {
		Mode parsed = Mode.parse(mode);
		User user = currentUserResolver.resolve();
		SetKind kind = setKind(set);
		EntityRef target = readTransaction.execute(status -> {
			Project project = project(projectId, user);
			StakeholderAuthorizationChecker.require(project, user, Annotation.class, "Edit");
			return ref(root(project, kind, root));
		});
		if (parsed == Mode.ANALYSIS) {
			// #486: refuse an AI review that can't run, rather than queue one that is skipped.
			String reason = analysisUnavailableReason(projectId, kind);
			if (reason != null) {
				throw new AiReviewUnavailableException(reason);
			}
		}
		return dispatcher.dispatchCorpus(target, projectId, user, parsed.taskType());
	}

	/**
	 * The latest run of {@code mode} over the set, or empty. The checks of {@link #request},
	 * without the permission to run one.
	 */
	public Optional<AssistantRunReadService.RunView> latest(Long projectId, String set,
			String root, String mode) {
		Mode parsed = Mode.parse(mode);
		User user = currentUserResolver.resolve();
		SetKind kind = setKind(set);
		EntityRef target = readTransaction.execute(status ->
				ref(root(project(projectId, user), kind, root)));
		return runReadService.latestRun(target.entityType(), target.entityId(), parsed.taskType());
	}

	/** Issue #639: the items a run over the set would compare. The checks of {@link #latest}. */
	public CorpusScopeDto scope(Long projectId, String set, String root) {
		User user = currentUserResolver.resolve();
		SetKind kind = setKind(set);
		return readTransaction.execute(status -> {
			Project project = project(projectId, user);
			Object rootEntity = root(project, kind, root);
			EntityRef rootRef = ref(rootEntity);
			Map<EntityRef, ProjectOrDomainEntity> entities = entities(project);
			Map<String, List<EntityReferenceDto>> byType = new HashMap<>();
			List<CorpusCandidateFinder.Member> members = CorpusMembers.of(rootEntity, project).members();
			for (CorpusCandidateFinder.Member member : members) {
				List<EntityReferenceDto> group = byType.computeIfAbsent(member.ref().entityType(),
						type -> new ArrayList<>());
				EntityReferenceDto item = reference(member.ref(), entities.get(member.ref()));
				if (member.ref().equals(rootRef)) {
					group.add(0, item);
				} else {
					group.add(item);
				}
			}
			// the root's own type first, then the others in reading order
			List<CorpusScopeDto.Group> groups = SCOPE_TYPES.stream().filter(byType::containsKey)
					.sorted(Comparator.comparing(type -> !type.equals(rootRef.entityType())))
					.map(type -> new CorpusScopeDto.Group(type, byType.get(type))).toList();
			return new CorpusScopeDto(kind.name(), rootReference(project, rootRef, rootEntity),
					members.size(), groups);
		});
	}

	/**
	 * Issue #639: one run of this project by its id, with the issues it reported as they are now.
	 *
	 * @throws com.rreganjr.platform.exception.NoSuchEntityException if the project does not exist
	 *             or has no such corpus run
	 * @throws AuthorizationException without access to the project
	 */
	public CorpusRunDto run(Long projectId, String runId) {
		User user = currentUserResolver.resolve();
		return readTransaction.execute(status -> {
			Project project = project(projectId, user);
			return runReadService.corpusRun(runId).filter(run -> projectId.equals(run.projectId()))
					.map(run -> results(project, run)).orElseThrow(() -> NoSuchEntityException
							.byQuery(AssistantRunEntity.class, "id", runId));
		});
	}

	/** Issue #639: {@link #run} for the latest run of {@code mode} over the set, or empty. */
	public Optional<CorpusRunDto> latestResults(Long projectId, String set, String root,
			String mode) {
		return latest(projectId, set, root, mode).map(latest -> run(projectId, latest.runId()));
	}

	/** The findings by issue: a finding has a row for each item it involves, sharing the issue. */
	private CorpusRunDto results(Project project, AssistantRunReadService.CorpusRun corpusRun) {
		AssistantRunReadService.RunView run = corpusRun.run();
		Map<Long, List<AssistantRunReadService.FindingView>> byIssue = new LinkedHashMap<>();
		for (AssistantRunReadService.FindingView finding : run.findings()) {
			if (finding.annotationId() != null) {
				byIssue.computeIfAbsent(finding.annotationId(), id -> new ArrayList<>()).add(finding);
			}
		}
		Map<Long, Issue> live = new HashMap<>();
		Map<EntityRef, ProjectOrDomainEntity> items = new HashMap<>();
		for (Long id : byIssue.keySet()) {
			if (annotationRepository.findAnnotationById(id) instanceof Issue issue) {
				live.put(id, issue);
				for (Annotatable annotatable : issue.getAnnotatables()) {
					EntityRef item = CorpusMembers.ref(annotatable);
					if (item != null) {
						items.put(item, (ProjectOrDomainEntity) annotatable);
					}
				}
			}
		}
		AnnotationFreshness.StaleAnnotations stale = freshness.staleAnnotations(items.values());
		List<CorpusRunDto.Issue> issues = new ArrayList<>();
		byIssue.forEach((id, findings) -> {
			Issue issue = live.get(id);
			if (issue == null) {
				return; // deleted since, which the number found still counts
			}
			// by item: a run can report the same issue twice for one, as two kinds of finding (#703)
			Map<EntityRef, EntityReferenceDto> involved = new LinkedHashMap<>();
			boolean anyStale = false;
			findings.sort(Comparator.comparing(AssistantRunReadService.FindingView::targetType)
					.thenComparing(AssistantRunReadService.FindingView::targetId));
			for (AssistantRunReadService.FindingView finding : findings) {
				EntityRef item = EntityRef.of(finding.targetType(), finding.targetId());
				ProjectOrDomainEntity entity = items.get(item);
				involved.putIfAbsent(item, reference(item, entity));
				anyStale |= entity != null && stale.isStale(entity, issue);
			}
			issues.add(new CorpusRunDto.Issue(id, findings.get(0).findingType(),
					issue.getSeverity() == null ? null : issue.getSeverity().name(), issue.getText(),
					issue.isMustBeResolved(), issue.isResolved(), anyStale, List.copyOf(involved.values())));
		});
		// open ones first, the most severe before the rest, and otherwise as the run raised them
		issues.sort(Comparator.comparing(CorpusRunDto.Issue::resolved)
				.thenComparing(issue -> live.get(issue.id()).getSeverity(),
						Comparator.nullsLast(Comparator.reverseOrder()))
				.thenComparing(CorpusRunDto.Issue::id));
		Integer found = corpusRun.reported() != null ? Integer.valueOf(
				Math.max(corpusRun.reported(), byIssue.size())) : byIssue.isEmpty() ? null : byIssue.size();
		int open = (int) issues.stream().filter(issue -> !issue.resolved()).count();
		EntityRef root = EntityRef.of(corpusRun.targetType(), corpusRun.targetId());
		SetKind kind = "Goal".equals(root.entityType()) ? SetKind.GOAL
				: "UseCase".equals(root.entityType()) ? SetKind.USE_CASE : SetKind.PROJECT;
		String reason = run.errorSummary() == null ? null
				: FAILURE_PREFIX.matcher(run.errorSummary()).replaceAll("$1");
		return new CorpusRunDto(run.runId(), kind.name(),
				rootReference(project, root, kind == SetKind.PROJECT ? null
						: roots(project, kind).stream().filter(e -> root.entityId().equals(e.getId()))
								.findFirst().orElse(null)),
				Mode.ofTask(corpusRun.taskType()).name(), run.status(), run.createdAt(),
				run.completedAt(), run.resultSummary(), reason,
				JpaAssistantRunStore.PARTIAL.equals(run.errorKind()),
				reason != null && "FAILED".equals(run.status())
						&& reason.contains(CorpusPackBuilder.LIMIT_PROPERTY),
				found, open, List.copyOf(issues));
	}

	private static EntityReferenceDto rootReference(Project project, EntityRef ref, Object root) {
		return "Project".equals(ref.entityType())
				? new EntityReferenceDto("Project", project.getId(), project.getName())
				: reference(ref, (ProjectOrDomainEntity) root);
	}

	/** An item as a reference with its key; one that no longer exists has neither name nor key. */
	private static EntityReferenceDto reference(EntityRef ref, ProjectOrDomainEntity entity) {
		String name = entity instanceof Step step ? StepNames.display(step)
				: entity == null ? null : entity.getName();
		return new EntityReferenceDto(ref.entityType(), ref.entityId(), name,
				entity instanceof Keyed keyed ? keyed.getEntityKey() : null);
	}

	/** Everything a set can hold, by reference. */
	private static Map<EntityRef, ProjectOrDomainEntity> entities(Project project) {
		Map<EntityRef, ProjectOrDomainEntity> entities = new HashMap<>();
		List<ProjectOrDomainEntity> all = new ArrayList<>();
		all.addAll(project.getGoals());
		all.addAll(project.getStories());
		all.addAll(project.getActors());
		all.addAll(project.getUseCases());
		all.addAll(project.getGlossaryTerms());
		for (Scenario scenario : project.getScenarios()) {
			all.add(scenario);
			all.addAll(scenario.getSteps());
		}
		all.forEach(entity -> entities.put(CorpusMembers.ref(entity), entity));
		return entities;
	}

	private Project project(Long projectId, User user) {
		Project project = projectRepository.findById(Project.class, projectId);
		requireProjectAccess(project, user);
		return project;
	}

	private static SetKind setKind(String set) {
		if (set == null) {
			return SetKind.PROJECT;
		}
		try {
			return SetKind.valueOf(set.trim().toUpperCase(java.util.Locale.ROOT));
		} catch (IllegalArgumentException e) {
			throw new IllegalArgumentException("Unknown corpus set: " + set
					+ " (known: PROJECT, GOAL, USE_CASE)");
		}
	}

	private static Collection<? extends ProjectOrDomainEntity> roots(Project project, SetKind kind) {
		return kind == SetKind.GOAL ? project.getGoals() : project.getUseCases();
	}

	/** The project itself, or the goal or use case of it that {@code root}, an id or a key, names. */
	private Object root(Project project, SetKind kind, String root) {
		if (kind == SetKind.PROJECT) {
			return project;
		}
		if (root == null || root.isBlank()) {
			throw new IllegalArgumentException("A " + kind + " set needs rootId");
		}
		Class<? extends ProjectOrDomainEntity> type = ROOT_TYPES.get(kind.name());
		Optional<Long> id = EntityKeys.idOf(root);
		if (id.isEmpty()) {
			// #639: by key, as the pages address items (#648)
			String key = EntityKeys.normalize(root).orElseThrow(() -> new IllegalArgumentException(
					"rootId is the id or the key of a " + (kind == SetKind.GOAL ? "goal" : "use case")
							+ ", not " + root));
			return roots(project, kind).stream()
					.filter(e -> e instanceof Keyed keyed && key.equals(keyed.getEntityKey()))
					.findFirst().orElseThrow(() -> NoSuchEntityException.byQuery(type, "entityKey", key));
		}
		ProjectOrDomainEntity entity = projectRepository.findById(type, id.get());
		if (entity.getProjectOrDomain() == null
				|| !project.getId().equals(entity.getProjectOrDomain().getId())) {
			throw new IllegalArgumentException(type.getSimpleName() + " " + root
					+ " is not in project " + project.getId());
		}
		return entity;
	}

	private static EntityRef ref(Object root) {
		return root instanceof Project project ? EntityRef.of("Project", project.getId())
				: EntityRef.of((root instanceof Goal ? Goal.class : UseCase.class).getSimpleName(),
						((ProjectOrDomainEntity) root).getId());
	}

	private static void requireProjectAccess(ProjectOrDomain project, User user) {
		if (user.hasRole(SystemAdminUserRole.class)) {
			return;
		}
		for (Stakeholder stakeholder : project.getStakeholders()) {
			if (stakeholder.matchesUser(user) && stakeholder instanceof UserStakeholder) {
				return;
			}
		}
		throw new AuthorizationException("You do not have access to this project.");
	}
}
