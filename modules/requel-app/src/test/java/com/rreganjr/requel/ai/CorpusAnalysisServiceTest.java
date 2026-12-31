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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.withSettings;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.annotation.spi.AnnotationFreshness;
import com.rreganjr.requel.assistant.ai.AiProperties;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.SimpleAssistantRegistry;
import com.rreganjr.requel.assistant.core.corpus.CorpusFinderAssistant;
import com.rreganjr.requel.assistant.core.corpus.CorpusMembers.SetKind;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunReadService;
import com.rreganjr.requel.command.AnalysisRequestDispatcher;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.StakeholderPermission;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.service.api.dto.AiReviewAvailabilityDto;
import com.rreganjr.requel.service.api.dto.CorpusRunDto;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/** Issue #266: validating a corpus run's set, mode and access before it is dispatched or read. */
class CorpusAnalysisServiceTest {

	private final ProjectRepository projects = mock(ProjectRepository.class);
	private final CurrentUserResolver users = mock(CurrentUserResolver.class);
	private final AnalysisRequestDispatcher dispatcher = mock(AnalysisRequestDispatcher.class);
	private final AssistantRunReadService runs = mock(AssistantRunReadService.class);
	private final User member = mock(User.class);
	private final SimpleAssistantRegistry registry = mock(SimpleAssistantRegistry.class);
	private final AnnotationRepository annotations = mock(AnnotationRepository.class);
	private final UserStakeholder stakeholder = mock(UserStakeholder.class);
	private Project project;
	private CorpusAnalysisService service;

	@BeforeEach
	void setUp() {
		project = project(7L);
		when(stakeholder.matchesUser(member)).thenReturn(true);
		StakeholderPermission edit = mock(StakeholderPermission.class);
		when(edit.getPermissionKey()).thenReturn(Annotation.class.getName() + "[Edit]");
		when(stakeholder.getStakeholderPermissions()).thenReturn(Set.of(edit));
		when(project.getUserStakeholder(member)).thenReturn(stakeholder);
		when(project.getStakeholders()).thenReturn(Set.of(stakeholder));
		when(users.resolve()).thenReturn(member);
		service = new CorpusAnalysisService(projects, users, dispatcher, runs, annotations,
				AnnotationFreshness.NONE, mock(PlatformTransactionManager.class));
		service.setAiProperties(aiOn());
		when(registry.anyCorpusReview(7L)).thenReturn(true);
		when(registry.corpusReviewCovers(eq(7L), any())).thenReturn(true);
		service.setRegistry(registry);
	}

	private static AiProperties aiOn() {
		AiProperties properties = new AiProperties();
		properties.setEnabled(true);
		return properties;
	}

	/** #486: with AI off an AI analysis is refused naming why, and nothing is queued. */
	@Test
	void anAiReviewIsRefusedWhenAiIsOffAndAWordingScanStillRuns() {
		service.setAiProperties(null);

		assertThat(service.availability(7L, null))
				.isEqualTo(new AiReviewAvailabilityDto(false, AiReviewService.AI_OFF));
		assertThatThrownBy(() -> service.request(7L, null, null, "ANALYSIS"))
				.isInstanceOf(AiReviewUnavailableException.class)
				.hasMessage(AiReviewService.AI_OFF);
		verify(dispatcher, never()).dispatchCorpus(any(), any(), any(),
				eq(CorpusAnalysisService.CORPUS_REVIEW));

		service.request(7L, null, null, "CANDIDATES");
		verify(dispatcher).dispatchCorpus(EntityRef.of("Project", 7L), 7L, member,
				CorpusFinderAssistant.TASK_TYPE);
	}

	/** #486: a project off the allowlist can't have an AI analysis either. */
	@Test
	void anAiAnalysisIsRefusedForAProjectOffTheAllowlist() {
		AiProperties properties = aiOn();
		properties.setProjectAllowlist(List.of("12"));
		service.setAiProperties(properties);

		assertThat(service.availability(7L, null))
				.isEqualTo(new AiReviewAvailabilityDto(false, AiReviewService.NOT_ALLOWLISTED));
		properties.setProjectAllowlist(List.of("7"));
		assertThat(service.availability(7L, null)).isEqualTo(new AiReviewAvailabilityDto(true, null));
	}

	/** #486: with every corpus definition switched off, there is no AI analysis to run. */
	@Test
	void anAiAnalysisIsRefusedWithNoCorpusDefinitionInEffect() {
		when(registry.anyCorpusReview(7L)).thenReturn(false);

		assertThat(service.availability(7L, null)).isEqualTo(
				new AiReviewAvailabilityDto(false, CorpusAnalysisService.CORPUS_OFF));
		assertThatThrownBy(() -> service.request(7L, null, null, "ANALYSIS"))
				.isInstanceOf(AiReviewUnavailableException.class)
				.hasMessage(CorpusAnalysisService.CORPUS_OFF);
		service.setRegistry(null);
		assertThat(service.availability(7L, null).available()).isFalse();
	}

	private Project project(Long id) {
		Project project = mock(Project.class);
		when(project.getId()).thenReturn(id);
		when(projects.findById(Project.class, id)).thenReturn(project);
		return project;
	}

	@Test
	void aProjectSetIsTheDefault() {
		service.request(7L, null, null, "candidates");
		service.request(7L, " project ", "99", "ANALYSIS");

		verify(dispatcher).dispatchCorpus(EntityRef.of("Project", 7L), 7L, member,
				CorpusFinderAssistant.TASK_TYPE);
		verify(dispatcher).dispatchCorpus(EntityRef.of("Project", 7L), 7L, member,
				CorpusAnalysisService.CORPUS_REVIEW);
	}

	@Test
	void aGoalOrUseCaseOfTheProjectRootsItsSet() {
		Goal goal = mock(Goal.class);
		when(goal.getId()).thenReturn(3L);
		when(goal.getProjectOrDomain()).thenReturn(project);
		when(projects.findById(Goal.class, 3L)).thenReturn(goal);
		UseCase useCase = mock(UseCase.class);
		when(useCase.getId()).thenReturn(4L);
		when(useCase.getProjectOrDomain()).thenReturn(project);
		when(projects.findById(UseCase.class, 4L)).thenReturn(useCase);

		service.request(7L, "goal", "3", "CANDIDATES");
		service.request(7L, "USE_CASE", "4", "CANDIDATES");

		verify(dispatcher).dispatchCorpus(EntityRef.of("Goal", 3L), 7L, member,
				CorpusFinderAssistant.TASK_TYPE);
		verify(dispatcher).dispatchCorpus(EntityRef.of("UseCase", 4L), 7L, member,
				CorpusFinderAssistant.TASK_TYPE);
	}

	@Test
	void aBadModeOrSetOrRootIsRefused() {
		assertThatThrownBy(() -> service.request(7L, "PROJECT", null, "everything"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessage("Unknown corpus mode: everything (known: CANDIDATES, ANALYSIS)");
		assertThatThrownBy(() -> service.request(7L, "PROJECT", null, null))
				.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> service.request(7L, "STORY", "1", "CANDIDATES"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessageStartingWith("Unknown corpus set: STORY");
		assertThatThrownBy(() -> service.request(7L, "GOAL", null, "CANDIDATES"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessage("A GOAL set needs rootId");
		verifyNoInteractions(dispatcher);
	}

	@Test
	void aRootInAnotherProjectOrInADomainIsRefused() {
		Project other = project(8L);
		Goal elsewhere = mock(Goal.class);
		when(elsewhere.getProjectOrDomain()).thenReturn(other);
		when(projects.findById(Goal.class, 3L)).thenReturn(elsewhere);
		Goal unowned = mock(Goal.class);
		when(projects.findById(Goal.class, 5L)).thenReturn(unowned);

		assertThatThrownBy(() -> service.request(7L, "GOAL", "3", "CANDIDATES"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessage("Goal 3 is not in project 7");
		assertThatThrownBy(() -> service.request(7L, "GOAL", "5", "CANDIDATES"))
				.isInstanceOf(IllegalArgumentException.class);
		verifyNoInteractions(dispatcher);
	}

	@Test
	void onlyAUserStakeholderOrAnAdminHasAccess() {
		User stranger = mock(User.class);
		Stakeholder nonUser = mock(Stakeholder.class);
		when(nonUser.matchesUser(stranger)).thenReturn(true);
		when(project.getStakeholders()).thenReturn(Set.of(nonUser));
		when(users.resolve()).thenReturn(stranger);

		assertThatThrownBy(() -> service.request(7L, "PROJECT", null, "CANDIDATES"))
				.isInstanceOf(AuthorizationException.class);
		assertThatThrownBy(() -> service.latest(7L, "PROJECT", null, "CANDIDATES"))
				.isInstanceOf(AuthorizationException.class);

		// #639: an administrator reads any project, but runs a review only as a stakeholder who may
		when(stranger.hasRole(SystemAdminUserRole.class)).thenReturn(true);
		assertThat(service.latest(7L, "PROJECT", null, "CANDIDATES")).isEmpty();
		assertThatThrownBy(() -> service.request(7L, "PROJECT", null, "CANDIDATES"))
				.isInstanceOf(AuthorizationException.class);
		verifyNoInteractions(dispatcher);
	}

	/** #639: a run writes issues, so it needs Annotation[Edit]; reading doesn't. */
	@Test
	void aRunNeedsPermissionToEditAnnotationsAndAReadDoesNot() {
		when(stakeholder.getStakeholderPermissions()).thenReturn(Set.of());

		assertThatThrownBy(() -> service.request(7L, "PROJECT", null, "CANDIDATES"))
				.isInstanceOf(AuthorizationException.class)
				.hasMessage("Requires stakeholder permission: Annotation[Edit]");
		verifyNoInteractions(dispatcher);
		assertThat(service.latest(7L, "PROJECT", null, "CANDIDATES")).isEmpty();
		assertThat(service.availability(7L, "PROJECT").available()).isTrue();
	}

	/** #639: the caller follows the run it started. */
	@Test
	void aRequestReturnsTheRunItQueued() {
		when(dispatcher.dispatchCorpus(EntityRef.of("Project", 7L), 7L, member,
				CorpusFinderAssistant.TASK_TYPE)).thenReturn("run-9");

		assertThat(service.request(7L, null, null, "CANDIDATES")).isEqualTo("run-9");
	}

	/** #639: a project's own definition can be for one kind of set. */
	@Test
	void anAiReviewIsRefusedForAKindOfSetNoDefinitionCovers() {
		when(registry.corpusReviewCovers(7L, SetKind.GOAL)).thenReturn(false);
		Goal goal = goalWithKey(3L, "GO-7Q2K9M");

		String reason = "This project's AI consistency review doesn't cover goals.";
		assertThat(service.availability(7L, "GOAL"))
				.isEqualTo(new AiReviewAvailabilityDto(false, reason));
		assertThat(service.availability(7L, null).available()).isTrue();
		assertThatThrownBy(() -> service.request(7L, "GOAL", "3", "ANALYSIS"))
				.isInstanceOf(AiReviewUnavailableException.class).hasMessage(reason);
		for (String other : List.of("PROJECT", "USE_CASE")) {
			when(registry.corpusReviewCovers(7L, SetKind.valueOf(other))).thenReturn(false);
			assertThat(service.availability(7L, other).reason()).startsWith("This project's AI");
		}
		assertThat(goal.getId()).isEqualTo(3L);
	}

	/** #639: the pages address an item by its key (#648). */
	@Test
	void aRootIsNamedByItsKeyToo() {
		goalWithKey(3L, "GO-7Q2K9M");

		service.request(7L, "GOAL", "go-7q2k9m", "CANDIDATES");

		verify(dispatcher).dispatchCorpus(EntityRef.of("Goal", 3L), 7L, member,
				CorpusFinderAssistant.TASK_TYPE);
		assertThatThrownBy(() -> service.scope(7L, "GOAL", "GO-000000"))
				.isInstanceOf(NoSuchEntityException.class);
		assertThatThrownBy(() -> service.scope(7L, "GOAL", "the loan goal"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessage("rootId is the id or the key of a goal, not the loan goal");
	}

	private Goal goalWithKey(Long id, String key) {
		Goal goal = mock(Goal.class, withSettings().extraInterfaces(Keyed.class));
		when(goal.getId()).thenReturn(id);
		when(goal.getProjectOrDomain()).thenReturn(project);
		when(((Keyed) goal).getEntityKey()).thenReturn(key);
		when(projects.findById(Goal.class, id)).thenReturn(goal);
		doReturn(Set.of(goal)).when(project).getGoals();
		return goal;
	}

	/** #639: a failed run says why without the assistant's id and the exception's class. */
	@Test
	void aFailedRunsReasonIsReadableAndSaysWhenTheSetIsTooLarge() {
		run("run-1", "FAILED", "AssistantWorkerException", "ai-corpus-relationships failed:"
				+ " com.rreganjr.requel.assistant.api.AssistantException: Too much for one AI review"
				+ " (requel.ai.corpus.max-input-chars). Nothing was reviewed.");
		run("run-2", "FAILED", "AssistantWorkerException", "ai-corpus-relationships failed:"
				+ " com.rreganjr.requel.assistant.api.AssistantException: AI consistency review"
				+ " failed: provider down");
		run("run-3", "SUCCEEDED", "PARTIAL", "own-review failed: java.lang.IllegalStateException: x");

		CorpusRunDto tooLarge = service.run(7L, "run-1");
		assertThat(tooLarge.reason()).isEqualTo("Too much for one AI review"
				+ " (requel.ai.corpus.max-input-chars). Nothing was reviewed.");
		assertThat(tooLarge.tooLarge()).isTrue();
		assertThat(tooLarge.partial()).isFalse();
		assertThat(tooLarge.set()).isEqualTo("PROJECT");
		assertThat(tooLarge.mode()).isEqualTo("ANALYSIS");
		CorpusRunDto down = service.run(7L, "run-2");
		assertThat(down.reason()).isEqualTo("AI consistency review failed: provider down");
		assertThat(down.tooLarge()).isFalse();
		assertThat(service.run(7L, "run-3").partial()).isTrue();
		assertThat(service.run(7L, "run-3").reason()).isEqualTo("x");
	}

	/** #639: a run is read only through its own project. */
	@Test
	void aRunOfAnotherProjectIsNotFound() {
		run("run-1", "SUCCEEDED", null, null);
		project(8L);
		when(member.hasRole(SystemAdminUserRole.class)).thenReturn(true);

		assertThatThrownBy(() -> service.run(8L, "run-1")).isInstanceOf(NoSuchEntityException.class);
		assertThatThrownBy(() -> service.run(7L, "run-2")).isInstanceOf(NoSuchEntityException.class);
	}

	/** #639: open issues come first, the most severe before the rest; items by type, then id. */
	@Test
	void aRunsIssuesAreInTheOrderToReadThem() {
		issue(1L, IssueSeverity.HIGH, true);
		issue(2L, null, false);
		issue(3L, IssueSeverity.LOW, false);
		issue(4L, IssueSeverity.HIGH, false);
		issue(5L, IssueSeverity.LOW, false);
		run("run-1", "SUCCEEDED", null, null, finding(1L, "Goal", 1L), finding(2L, "Goal", 1L),
				finding(3L, "Step", 9L), finding(4L, "Goal", 1L), finding(5L, "Goal", 1L),
				finding(3L, "Goal", 2L), finding(3L, "Goal", 1L), finding(6L, "Goal", 1L));

		CorpusRunDto results = service.run(7L, "run-1");
		assertThat(results.issues()).extracting(CorpusRunDto.Issue::id).containsExactly(4L, 3L, 5L, 2L, 1L);
		assertThat(results.issues().get(1).items()).extracting(i -> i.entityType() + i.id())
				.containsExactly("Goal1", "Goal2", "Step9");
		assertThat(results.openIssues()).isEqualTo(4);
		assertThat(results.issuesFound()).as("the deleted one is still counted").isEqualTo(6);
	}

	/** #703: one item with two findings of the same issue is listed once. */
	@Test
	void anItemOfAnIssueIsListedOnce() {
		issue(1L, IssueSeverity.HIGH, false);
		run("run-1", "SUCCEEDED", null, null, finding(1L, "Goal", 2L), finding(1L, "Goal", 1L),
				finding(1L, "Goal", 2L));

		assertThat(service.run(7L, "run-1").issues()).singleElement().satisfies(issue ->
				assertThat(issue.items()).extracting(i -> i.entityType() + i.id())
						.containsExactly("Goal1", "Goal2"));
	}

	/** #639: a run that kept no issues, from before #639, isn't taken for one that found none. */
	@Test
	void aRunThatKeptNoIssuesDoesNotSayItFoundNone() {
		run("clean", "SUCCEEDED", null, null);
		run("old", "SUCCEEDED", null, null);
		AssistantRunReadService.CorpusRun old = runs.corpusRun("old").orElseThrow();
		when(runs.corpusRun("old")).thenReturn(Optional.of(new AssistantRunReadService.CorpusRun(
				old.projectId(), old.targetType(), old.targetId(), old.taskType(), old.run(), null)));

		assertThat(service.run(7L, "clean").issuesFound()).isZero();
		assertThat(service.run(7L, "old").issuesFound()).isNull();
	}

	private void issue(Long id, IssueSeverity severity, boolean resolved) {
		Issue issue = mock(Issue.class);
		when(issue.getSeverity()).thenReturn(severity);
		when(issue.isResolved()).thenReturn(resolved);
		when(annotations.findAnnotationById(id)).thenReturn(issue);
	}

	private static AssistantRunReadService.FindingView finding(Long annotationId, String targetType,
			Long targetId) {
		return new AssistantRunReadService.FindingView("f", "POSSIBLE_CONFLICT", null, null, null, null,
				null, annotationId, targetType, targetId);
	}

	private void run(String id, String status, String errorKind, String errorSummary,
			AssistantRunReadService.FindingView... findings) {
		when(runs.corpusRun(id)).thenReturn(Optional.of(new AssistantRunReadService.CorpusRun(7L,
				"Project", 7L, CorpusAnalysisService.CORPUS_REVIEW, new AssistantRunReadService.RunView(
						id, "x", status, null, null, null, errorKind, errorSummary, null, 0,
						List.of(findings), 0, null, null, 0), 0)));
	}

	@Test
	void theLatestRunIsReadForTheRootAndTask() {
		AssistantRunReadService.RunView run = new AssistantRunReadService.RunView("run-1",
				"ai-corpus-relationships", "COMPLETED", null, null, null, null, null, null, 0,
				java.util.List.of(), 0, null, null, 0);
		when(runs.latestRun("Project", 7L, CorpusAnalysisService.CORPUS_REVIEW))
				.thenReturn(Optional.of(run));

		assertThat(service.latest(7L, "PROJECT", null, "analysis")).contains(run);
		assertThat(service.latest(7L, "PROJECT", null, "candidates")).isEmpty();
		assertThat(CorpusAnalysisService.Mode.ANALYSIS.taskType())
				.isEqualTo(CorpusAnalysisService.CORPUS_REVIEW);
	}
}
