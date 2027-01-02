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
package com.rreganjr.requel.assistant.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.Argument;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.impl.IgnorePosition;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.annotation.impl.RewriteNamePosition;
import com.rreganjr.requel.annotation.command.DeleteArgumentCommand;
import com.rreganjr.requel.annotation.command.DeleteIssueCommand;
import com.rreganjr.requel.annotation.command.DeletePositionCommand;
import com.rreganjr.requel.annotation.command.EditArgumentCommand;
import com.rreganjr.requel.annotation.command.EditPositionCommand;
import com.rreganjr.requel.annotation.command.EditRewriteNamePositionCommand;
import com.rreganjr.requel.annotation.command.ResolveIssueCommand;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.annotation.Note;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.DeleteNoteCommand;
import com.rreganjr.requel.annotation.command.EditIgnorePositionCommand;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.annotation.command.EditLexicalIssueCommand;
import com.rreganjr.requel.annotation.command.RemoveAnnotationFromAnnotatableCommand;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.IgnoredFindingStore;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.command.AddGlossaryTermRefererCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.CleanupPolicy;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.EvidenceRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.assistant.core.persistence.AssistantFindingEntity;
import com.rreganjr.requel.assistant.core.persistence.AssistantFindingRepository;
import com.rreganjr.requel.assistant.core.persistence.AssistantFindingState;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunRepository;
import com.rreganjr.requel.user.UserRepository;

/**
 * Unit coverage for the parts of {@link CommandBackedAssistantResultApplicator}
 * that do not need the full command stack: empty results and the cleanup action
 * types (delete / resolve / remove) — both the no-op case (no matching finding)
 * and a delete that executes its command and transitions the finding to DROPPED.
 * The create-or-update paths are exercised end-to-end by the Step 5 integration
 * test against the real command handler.
 */
class CommandBackedAssistantResultApplicatorTest {

	private final CommandHandler commandHandler = mock(CommandHandler.class);
	private final AnnotationCommandFactory annotationCommandFactory = mock(
			AnnotationCommandFactory.class);
	private final ProjectCommandFactory projectCommandFactory = mock(ProjectCommandFactory.class);
	private final AnnotationRepository annotationRepository = mock(AnnotationRepository.class);
	private final UserRepository userRepository = mock(UserRepository.class);
	private final AssistantFindingRepository findingRepository = mock(
			AssistantFindingRepository.class);
	private final AssistantRunRepository runRepository = mock(AssistantRunRepository.class);
	private final Clock fixedClock = Clock.fixed(Instant.parse("2026-05-29T00:00:00Z"),
			ZoneOffset.UTC);

	private CommandBackedAssistantResultApplicator newApplicator() {
		return new CommandBackedAssistantResultApplicator(commandHandler, annotationCommandFactory,
				projectCommandFactory, annotationRepository, userRepository, findingRepository,
				runRepository, List.of(), fixedClock);
	}

	@Test
	void emptyResultAppliesNothing() {
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical")
				.summary("nothing to do").build();

		AppliedAssistantResult applied = newApplicator().apply(context(), result,
				CleanupPolicy.MARK_SUPERSEDED, EntityRef.of("Goal", 1L));

		assertThat(applied.appliedActionCount()).isZero();
		assertThat(applied.annotationIds()).isEmpty();
		verifyNoInteractions(commandHandler);
		verifyNoInteractions(annotationCommandFactory);
		// Under MARK_SUPERSEDED the dispatch target is reconciled even for an empty result,
		// so findings are queried; with none present nothing is written.
		verify(findingRepository, never()).save(any());
	}

	@Test
	void cleanupActionWithNoExistingAnnotationIsNoOp() {
		// A delete action whose key matches no finding resolves no annotation, so no
		// delete command is issued and no finding is written.
		AnnotationAction delete = new AnnotationAction("legacy-lexical:Goal:1:stale",
				AnnotationAction.ActionType.DELETE_NOTE, EntityRef.of("Goal", 1L), null,
				"obsolete", null, null, List.of(), Map.of());
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical")
				.summary("one stale finding").annotationAction(delete).build();

		AppliedAssistantResult applied = newApplicator().apply(context(), result,
				CleanupPolicy.MARK_SUPERSEDED, EntityRef.of("Goal", 1L));

		assertThat(applied.appliedActionCount()).isZero();
		verifyNoInteractions(annotationCommandFactory);
		verify(findingRepository, never()).save(any());
	}

	@Test
	void deleteNoteActionExecutesDeleteAndDropsFinding() throws Exception {
		String key = "legacy-lexical:Goal:1:note";
		AssistantFindingEntity finding = new AssistantFindingEntity(UUID.randomUUID(), key,
				"legacy-lexical", "Goal", 1L, "note", AssistantFindingState.ACTIVE.name(),
				UUID.randomUUID(), Instant.parse("2026-05-29T00:00:00Z"));
		finding.setAppliedAnnotationId(55L);
		when(findingRepository.findByIdempotencyKey(key)).thenReturn(Optional.of(finding));
		Note note = mock(Note.class);
		when(annotationRepository.findById(Note.class, 55L)).thenReturn(note);
		DeleteNoteCommand deleteCommand = mock(DeleteNoteCommand.class);
		when(annotationCommandFactory.newDeleteNoteCommand()).thenReturn(deleteCommand);
		when(commandHandler.execute(deleteCommand)).thenReturn(deleteCommand);

		AnnotationAction delete = new AnnotationAction(key, AnnotationAction.ActionType.DELETE_NOTE,
				EntityRef.of("Goal", 1L), null, null, null, null, List.of(), Map.of());
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical")
				.annotationAction(delete).build();

		newApplicator().apply(context(), result, CleanupPolicy.MARK_SUPERSEDED,
				EntityRef.of("Goal", 1L));

		verify(deleteCommand).setNote(note);
		verify(commandHandler).execute(deleteCommand);
		assertThat(finding.getState()).isEqualTo(AssistantFindingState.DROPPED.name());
		assertThat(finding.getClosedAt()).isEqualTo(Instant.parse("2026-05-29T00:00:00Z"));
		verify(findingRepository).save(finding);
	}

	@Test
	void staleFindingIsSupersededUnderMarkSupersededPolicy() {
		// A prior ACTIVE finding on the analyzed goal that this (empty) run does not
		// re-report is marked SUPERSEDED, with its annotation left in place.
		AssistantFindingEntity stale = new AssistantFindingEntity(UUID.randomUUID(),
				"legacy-lexical:Goal:1:old", "legacy-lexical", "Goal", 1L, "unknown-word",
				AssistantFindingState.ACTIVE.name(), UUID.randomUUID(),
				Instant.parse("2026-05-20T00:00:00Z"));
		stale.setAppliedAnnotationId(99L);
		when(findingRepository.findByAssistantIdAndTargetTypeAndTargetIdAndState("legacy-lexical",
				"Goal", 1L, AssistantFindingState.ACTIVE.name())).thenReturn(List.of(stale));

		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical").build();

		newApplicator().apply(context(), result, CleanupPolicy.MARK_SUPERSEDED,
				EntityRef.of("Goal", 1L));

		assertThat(stale.getState()).isEqualTo(AssistantFindingState.SUPERSEDED.name());
		assertThat(stale.getSupersededByRunId()).isNotNull();
		assertThat(stale.getClosedAt()).isEqualTo(Instant.parse("2026-05-29T00:00:00Z"));
		assertThat(stale.getAppliedAnnotationId()).isEqualTo(99L); // annotation left intact
		verify(findingRepository).save(stale);
		// SUPERSEDED never touches annotations.
		verifyNoInteractions(annotationCommandFactory);
	}

	/**
	 * A run whose assistant identity does not resolve still has to apply its findings, so the
	 * applicator falls back to the triggering user rather than failing the whole pass (#302).
	 */
	@Test
	void fallsBackToTheTriggeringUserWhenTheAssistantDoesNotResolve() throws Exception {
		String key = "legacy-lexical:Goal:1:note";
		AssistantFindingEntity finding = new AssistantFindingEntity(UUID.randomUUID(), key,
				"legacy-lexical", "Goal", 1L, "note", AssistantFindingState.ACTIVE.name(),
				UUID.randomUUID(), Instant.parse("2026-05-29T00:00:00Z"));
		finding.setAppliedAnnotationId(55L);
		when(findingRepository.findByIdempotencyKey(key)).thenReturn(Optional.of(finding));
		when(annotationRepository.findById(Note.class, 55L)).thenReturn(mock(Note.class));
		DeleteNoteCommand deleteCommand = mock(DeleteNoteCommand.class);
		when(annotationCommandFactory.newDeleteNoteCommand()).thenReturn(deleteCommand);
		when(commandHandler.execute(deleteCommand)).thenReturn(deleteCommand);

		com.rreganjr.requel.user.User triggeringUser = mock(com.rreganjr.requel.user.User.class);
		when(userRepository.findUserByUsername("assistant"))
				.thenThrow(new IllegalStateException("no assistant user on this deployment"));
		when(userRepository.findUserByUsername("ron")).thenReturn(triggeringUser);

		AnnotationAction delete = new AnnotationAction(key, AnnotationAction.ActionType.DELETE_NOTE,
				EntityRef.of("Goal", 1L), null, null, null, null, List.of(), Map.of());
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical")
				.annotationAction(delete).build();

		newApplicator().apply(context(), result, CleanupPolicy.MARK_SUPERSEDED,
				EntityRef.of("Goal", 1L));

		verify(deleteCommand).setEditedBy(triggeringUser);
	}

	/** #268: an assistant that didn't finish must not auto-resolve on the strength of it. */
	@Test
	void anIncompleteResultDoesNotReconcileStaleFindings() {
		AssistantFindingEntity stale = new AssistantFindingEntity(UUID.randomUUID(),
				"legacy-lexical:Goal:1:old", "legacy-lexical", "Goal", 1L, "unknown-word",
				AssistantFindingState.ACTIVE.name(), UUID.randomUUID(),
				Instant.parse("2026-05-20T00:00:00Z"));
		when(findingRepository.findByAssistantIdAndTargetTypeAndTargetIdAndState("legacy-lexical",
				"Goal", 1L, AssistantFindingState.ACTIVE.name())).thenReturn(List.of(stale));
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical")
				.metadata(Map.of("incomplete", Boolean.TRUE, "failedProperties", List.of("Text")))
				.build();

		newApplicator().apply(context(), result, CleanupPolicy.MARK_SUPERSEDED,
				EntityRef.of("Goal", 1L));

		assertThat(stale.getState()).isEqualTo(AssistantFindingState.ACTIVE.name());
		verify(findingRepository, never()).save(any());
	}

	/** #268: an unresolved issue the old path left, with no ASSISTANT: source, is detached. */
	@Test
	void aLegacyRemovalDetachesAnUnresolvedUnownedIssue() throws Exception {
		Issue legacy = mock(Issue.class);
		when(legacy.isResolved()).thenReturn(false);
		when(legacy.getSource()).thenReturn(null);
		RemoveAnnotationFromAnnotatableCommand command = applyLegacyRemoval(legacy, false);

		verify(command).setAnnotation(legacy);
		verify(commandHandler).execute(command);
		// No finding is involved: the old path never recorded one.
		verify(findingRepository, never()).save(any());
	}

	@Test
	void aLegacyRemovalLeavesAResolvedOrOwnedIssueAlone() throws Exception {
		Issue resolved = mock(Issue.class);
		when(resolved.isResolved()).thenReturn(true);
		applyLegacyRemoval(resolved, false);
		Issue owned = mock(Issue.class);
		when(owned.getSource()).thenReturn("ASSISTANT:legacy-lexical");
		applyLegacyRemoval(owned, false);

		verify(commandHandler, never()).execute(any());
	}

	@Test
	void anIncompleteResultMakesNoLegacyRemovals() throws Exception {
		Issue legacy = mock(Issue.class);
		applyLegacyRemoval(legacy, true);

		verify(commandHandler, never()).execute(any());
	}

	private RemoveAnnotationFromAnnotatableCommand applyLegacyRemoval(Annotation issue,
			boolean incomplete) throws Exception {
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		ProjectOrDomainEntity goal = mock(ProjectOrDomainEntity.class);
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(goalRef)).thenReturn(true);
		when(loader.loadTarget(goalRef)).thenReturn(Optional.of(goal));
		when(annotationRepository.findAnnotationById(77L)).thenReturn(issue);
		RemoveAnnotationFromAnnotatableCommand command = mock(
				RemoveAnnotationFromAnnotatableCommand.class);
		when(annotationCommandFactory.newRemoveAnnotationFromAnnotatableCommand())
				.thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		CommandBackedAssistantResultApplicator applicator = new CommandBackedAssistantResultApplicator(
				commandHandler, annotationCommandFactory, projectCommandFactory, annotationRepository,
				userRepository, findingRepository, runRepository, List.of(loader), fixedClock);
		AnnotationAction removal = new AnnotationAction("legacy-lexical:Goal:1:legacy-issue:77",
				AnnotationAction.ActionType.REMOVE_ANNOTATION_FROM_ANNOTATABLE, goalRef, null, null,
				null, null, List.of(), Map.of(
						CommandBackedAssistantResultApplicator.LEGACY_ANNOTATION_ID, 77L));
		AssistantResult.Builder result = AssistantResult.builder().assistantId("legacy-lexical")
				.annotationAction(removal);
		if (incomplete) {
			result.metadata(Map.of("incomplete", Boolean.TRUE));
		}
		applicator.apply(context(), result.build(), CleanupPolicy.AUTO_RESOLVE_IF_UNTOUCHED,
				goalRef);
		return command;
	}

	@Test
	void manualPolicyLeavesStaleFindingsUntouched() {
		// Under MANUAL the applicator does not query or transition prior findings.
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical").build();

		newApplicator().apply(context(), result, CleanupPolicy.MANUAL, EntityRef.of("Goal", 1L));

		verifyNoInteractions(findingRepository);
		verifyNoInteractions(annotationCommandFactory);
	}

	@Test
	void glossaryTermRefererActionAddsRefererAsTheAssistant() throws Exception {
		EntityRef refererRef = EntityRef.of("Goal", 1L);
		EntityRef termRef = EntityRef.of("GlossaryTerm", 9L);
		ProjectOrDomainEntity referer = mock(ProjectOrDomainEntity.class);
		GlossaryTerm term = mock(GlossaryTerm.class);
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(refererRef)).thenReturn(true);
		when(loader.loadTarget(refererRef)).thenReturn(Optional.of(referer));
		when(loader.supports(termRef)).thenReturn(true);
		when(loader.loadTarget(termRef)).thenReturn(Optional.of(term));
		AddGlossaryTermRefererCommand command = mock(AddGlossaryTermRefererCommand.class);
		when(projectCommandFactory.newAddGlossaryTermRefererCommand()).thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		// The write is made as the assistant, not as the user whose edit triggered the run
		// (issue #302).
		com.rreganjr.requel.user.User assistantUser = mock(com.rreganjr.requel.user.User.class);
		when(userRepository.findUserByUsername("assistant")).thenReturn(assistantUser);

		CommandBackedAssistantResultApplicator applicator = new CommandBackedAssistantResultApplicator(
				commandHandler, annotationCommandFactory, projectCommandFactory, annotationRepository,
				userRepository, findingRepository, runRepository, List.of(loader), fixedClock);

		AnnotationAction action = new AnnotationAction("legacy-lexical:Goal:1:glossary-referer:9",
				AnnotationAction.ActionType.ADD_GLOSSARY_TERM_REFERER, refererRef, null, null, null,
				null, List.of(),
				Map.of("glossaryTermType", "GlossaryTerm", "glossaryTermId", 9L));
		AssistantResult result = AssistantResult.builder().assistantId("legacy-lexical")
				.annotationAction(action).build();

		applicator.apply(context(), result, CleanupPolicy.MANUAL, refererRef);

		verify(command).setGlossaryTerm(term);
		verify(command).setReferer(referer);
		verify(command).setEditedBy(assistantUser);
		verify(commandHandler).execute(command);
		// A glossary-term referer produces no finding.
		verifyNoInteractions(findingRepository);
	}

	// ---- #270: fingerprint and human discussion --------------------------------

	@Test
	void aNewFindingRecordsTheFingerprintTheWorkerTookAtAnalysis() throws Exception {
		stubIssueCommand();

		applyIssueAction("ai-review:Goal:1:ambiguous", "HIGH", Map.of(), null,
				contextWith(Map.of(CommandBackedAssistantResultApplicator.TARGET_FINGERPRINT,
						"analyzed-fingerprint")),
				Map.of());

		verify(findingRepository, atLeastOnce()).save(argThat(f -> f instanceof AssistantFindingEntity
				&& "analyzed-fingerprint".equals(((AssistantFindingEntity) f).getTargetFingerprint())));
	}

	/** #705: evidence that can't be written as JSON costs the finding its evidence, not the finding. */
	@Test
	void aFindingWhoseEvidenceCantBeWrittenIsKeptWithoutIt() throws Exception {
		stubIssueCommand();
		EvidenceRef unwritable = mock(EvidenceRef.class);
		when(unwritable.snippet()).thenThrow(new IllegalStateException("not loaded"));

		applyIssueAction("ai-review:Goal:1:a", List.of(EvidenceRef.ofLocator("field=text")));
		applyIssueAction("ai-review:Goal:1:b", List.of(unwritable));

		ArgumentCaptor<AssistantFindingEntity> saved = ArgumentCaptor.forClass(AssistantFindingEntity.class);
		verify(findingRepository, atLeastOnce()).save(saved.capture());
		Map<String, Optional<String>> evidence = new java.util.HashMap<>();
		saved.getAllValues().forEach(f -> evidence.put(f.getIdempotencyKey(),
				Optional.ofNullable(f.getEvidenceJson())));
		assertThat(evidence.get("ai-review:Goal:1:a").orElseThrow()).contains("\"locator\":\"field=text\"");
		assertThat(evidence.get("ai-review:Goal:1:b")).isEmpty();
	}

	@Test
	void aReReportedFindingIsRefreshedToTheNewFingerprint() throws Exception {
		stubIssueCommand();
		String key = "ai-review:Goal:1:ambiguous";
		AssistantFindingEntity existing = new AssistantFindingEntity(UUID.randomUUID(), key,
				"ai-review", "Goal", 1L, "AMBIGUOUS", AssistantFindingState.ACTIVE.name(),
				UUID.randomUUID(), Instant.parse("2026-05-20T00:00:00Z"));
		existing.setTargetFingerprint("old-fingerprint");
		when(findingRepository.findByIdempotencyKey(key)).thenReturn(Optional.of(existing));

		applyIssueAction(key, "HIGH", Map.of(), null,
				contextWith(Map.of(CommandBackedAssistantResultApplicator.TARGET_FINGERPRINT,
						"new-fingerprint")),
				Map.of());

		assertThat(existing.getTargetFingerprint()).isEqualTo("new-fingerprint");
	}

	@Test
	void withoutTheWorkersFingerprintTheEntityIsFingerprintedAsItIsNow() throws Exception {
		stubIssueCommand();
		com.rreganjr.requel.project.Goal goal = mock(com.rreganjr.requel.project.Goal.class);
		when(goal.getName()).thenReturn("Login");
		when(goal.getText()).thenReturn("Users log in fast.");

		applyIssueAction("ai-review:Goal:1:ambiguous", "HIGH", Map.of(), null, context(),
				Map.of(), goal);

		String expected = com.rreganjr.requel.project.TargetFingerprint
				.of("Login", "Users log in fast.");
		verify(findingRepository, atLeastOnce()).save(argThat(f -> f instanceof AssistantFindingEntity
				&& expected.equals(((AssistantFindingEntity) f).getTargetFingerprint())));
	}

	@Test
	void autoResolveKeepsAnIssueWithAHumanPositionAndSupersedesTheFinding() throws Exception {
		Issue issue = assistantIssue(Set.of(position("ron")));
		AssistantFindingEntity stale = staleFinding();

		RemoveAnnotationFromAnnotatableCommand remove = reconcileAutoResolve(issue);

		verify(commandHandler, never()).execute(remove);
		assertThat(stale.getState()).isEqualTo(AssistantFindingState.SUPERSEDED.name());
		assertThat(stale.getSupersededByRunId()).isNotNull();
	}

	@Test
	void autoResolveKeepsAnIssueWithAHumanArgumentOnAnAssistantPosition() throws Exception {
		com.rreganjr.requel.annotation.Position suggested = position("assistant");
		com.rreganjr.requel.annotation.Argument argument = mock(
				com.rreganjr.requel.annotation.Argument.class);
		com.rreganjr.platform.identity.User ron = user("ron");
		when(argument.getCreatedBy()).thenReturn(ron);
		when(suggested.getArguments()).thenReturn(Set.of(argument));
		Issue issue = assistantIssue(Set.of(suggested));
		AssistantFindingEntity stale = staleFinding();

		RemoveAnnotationFromAnnotatableCommand remove = reconcileAutoResolve(issue);

		verify(commandHandler, never()).execute(remove);
		assertThat(stale.getState()).isEqualTo(AssistantFindingState.SUPERSEDED.name());
	}

	@Test
	void autoResolveRemovesAnIssueWhoseOnlyPositionsTheAssistantSuggested() throws Exception {
		Issue issue = assistantIssue(Set.of(position("assistant")));
		AssistantFindingEntity stale = staleFinding();

		RemoveAnnotationFromAnnotatableCommand remove = reconcileAutoResolve(issue);

		verify(commandHandler).execute(remove);
		assertThat(stale.getState()).isEqualTo(AssistantFindingState.AUTO_RESOLVED.name());
	}

	@Test
	void aPositionWithNoAuthorCountsAsHumanDiscussion() throws Exception {
		com.rreganjr.requel.annotation.Position anonymous = mock(
				com.rreganjr.requel.annotation.Position.class);
		Issue issue = assistantIssue(Set.of(anonymous));
		AssistantFindingEntity stale = staleFinding();

		RemoveAnnotationFromAnnotatableCommand remove = reconcileAutoResolve(issue);

		verify(commandHandler, never()).execute(remove);
		assertThat(stale.getState()).isEqualTo(AssistantFindingState.SUPERSEDED.name());
	}

	@Test
	void aLegacyRemovalKeepsAnIssueCarryingHumanDiscussion() throws Exception {
		Issue legacy = mock(Issue.class);
		when(legacy.isResolved()).thenReturn(false);
		when(legacy.getSource()).thenReturn(null);
		com.rreganjr.requel.annotation.Position human = position("ron");
		when(legacy.getPositions()).thenReturn(Set.of(human));

		applyLegacyRemoval(legacy, false);

		verify(commandHandler, never()).execute(any());
	}

	@Test
	void aDefinitionRetiresTheFindingsAnotherDefinitionLeftOnTheTarget() throws Exception {
		// #263: the generic review's untouched finding goes once the per-type one has reviewed.
		AssistantFindingEntity stale = new AssistantFindingEntity(UUID.randomUUID(),
				"ai-requirements-review:Goal:1:issue:AMBIGUOUS:abc", "ai-requirements-review",
				"Goal", 1L, "AMBIGUOUS", AssistantFindingState.ACTIVE.name(), UUID.randomUUID(),
				Instant.parse("2026-05-20T00:00:00Z"));
		stale.setAppliedAnnotationId(99L);
		when(findingRepository.findByAssistantIdAndTargetTypeAndTargetIdAndState(
				"ai-requirements-review", "Goal", 1L, AssistantFindingState.ACTIVE.name()))
				.thenReturn(List.of(stale));
		Issue issue = mock(Issue.class);
		when(issue.getSource()).thenReturn("ASSISTANT:ai-requirements-review");
		when(issue.getPositions()).thenReturn(Set.of());
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		ProjectOrDomainEntity goal = mock(ProjectOrDomainEntity.class);
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(goalRef)).thenReturn(true);
		when(loader.loadTarget(goalRef)).thenReturn(Optional.of(goal));
		when(annotationRepository.findAnnotationById(99L)).thenReturn(issue);
		RemoveAnnotationFromAnnotatableCommand remove = mock(
				RemoveAnnotationFromAnnotatableCommand.class);
		when(annotationCommandFactory.newRemoveAnnotationFromAnnotatableCommand())
				.thenReturn(remove);
		when(commandHandler.execute(remove)).thenReturn(remove);
		CommandBackedAssistantResultApplicator applicator = new CommandBackedAssistantResultApplicator(
				commandHandler, annotationCommandFactory, projectCommandFactory, annotationRepository,
				userRepository, findingRepository, runRepository, List.of(loader), fixedClock);

		applicator.apply(context(), AssistantResult.builder().assistantId("ai-review-goal")
				.metadata(Map.of(AssistantRunWorker.RETIRES_ASSISTANTS,
						List.of("ai-requirements-review", "ai-review-goal")))
				.build(), CleanupPolicy.AUTO_RESOLVE_IF_UNTOUCHED, goalRef);

		verify(commandHandler).execute(remove);
		assertThat(stale.getState()).isEqualTo(AssistantFindingState.AUTO_RESOLVED.name());
		assertThat(CommandBackedAssistantResultApplicator.retiredAssistants(AssistantResult.builder()
				.assistantId("ai-review-goal").metadata(Map.of(AssistantRunWorker.RETIRES_ASSISTANTS,
						List.of("ai-review-goal", " ", "x"))).build())).containsExactly("x");
	}

	private AssistantFindingEntity staleFinding() {
		AssistantFindingEntity stale = new AssistantFindingEntity(UUID.randomUUID(),
				"legacy-lexical:Goal:1:spelling:Text:zorblat", "legacy-lexical", "Goal", 1L,
				"spelling", AssistantFindingState.ACTIVE.name(), UUID.randomUUID(),
				Instant.parse("2026-05-20T00:00:00Z"));
		stale.setAppliedAnnotationId(99L);
		when(findingRepository.findByAssistantIdAndTargetTypeAndTargetIdAndState("legacy-lexical",
				"Goal", 1L, AssistantFindingState.ACTIVE.name())).thenReturn(List.of(stale));
		return stale;
	}

	private RemoveAnnotationFromAnnotatableCommand reconcileAutoResolve(Issue issue)
			throws Exception {
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		ProjectOrDomainEntity goal = mock(ProjectOrDomainEntity.class);
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(goalRef)).thenReturn(true);
		when(loader.loadTarget(goalRef)).thenReturn(Optional.of(goal));
		when(annotationRepository.findAnnotationById(99L)).thenReturn(issue);
		RemoveAnnotationFromAnnotatableCommand command = mock(
				RemoveAnnotationFromAnnotatableCommand.class);
		when(annotationCommandFactory.newRemoveAnnotationFromAnnotatableCommand())
				.thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		CommandBackedAssistantResultApplicator applicator = new CommandBackedAssistantResultApplicator(
				commandHandler, annotationCommandFactory, projectCommandFactory, annotationRepository,
				userRepository, findingRepository, runRepository, List.of(loader), fixedClock);
		applicator.apply(context(), AssistantResult.builder().assistantId("legacy-lexical").build(),
				CleanupPolicy.AUTO_RESOLVE_IF_UNTOUCHED, goalRef);
		return command;
	}

	private static Issue assistantIssue(Set<com.rreganjr.requel.annotation.Position> positions) {
		Issue issue = mock(Issue.class);
		when(issue.getSource()).thenReturn("ASSISTANT:legacy-lexical");
		when(issue.isResolved()).thenReturn(false);
		when(issue.getPositions()).thenReturn(positions);
		return issue;
	}

	private static com.rreganjr.requel.annotation.Position position(String author) {
		com.rreganjr.requel.annotation.Position position = mock(
				com.rreganjr.requel.annotation.Position.class);
		com.rreganjr.platform.identity.User user = user(author);
		when(position.getCreatedBy()).thenReturn(user);
		return position;
	}

	private static com.rreganjr.platform.identity.User user(String username) {
		com.rreganjr.platform.identity.User user = mock(com.rreganjr.platform.identity.User.class);
		when(user.getUsername()).thenReturn(username);
		return user;
	}

	private static AssistantContext contextWith(Map<String, Object> attributes) {
		return new AssistantContext(UUID.randomUUID(), new UserRef(3L, "ron"),
				new UserRef(11L, "assistant"), EntityRef.of("Project", 7L), null, Locale.US,
				Clock.systemUTC(), attributes);
	}

	// ---- #271: issue severity ------------------------------------------------

	@Test
	void issueActionSeverityIsWrittenToTheIssue() throws Exception {
		EditIssueCommand command = stubIssueCommand();

		applyIssueAction("ai-review:Goal:1:ambiguous", "HIGH", Map.of("mustResolve", true));

		verify(command).setSeverity(IssueSeverity.HIGH);
		verify(commandHandler).execute(command);
	}

	@Test
	void lowerCaseSeverityIsAccepted() throws Exception {
		EditIssueCommand command = stubIssueCommand();

		applyIssueAction("ai-review:Goal:1:ambiguous", "medium", Map.of());

		verify(command).setSeverity(IssueSeverity.MEDIUM);
	}

	@Test
	void lexicalIssueWithoutSeverityGetsTheKindDefault() throws Exception {
		// The legacy NLP assistants send no severity; null lets the command pick the kind's
		// default (LOW for a lexical issue) on create and leave it unchanged on update.
		EditLexicalIssueCommand command = mock(EditLexicalIssueCommand.class);
		when(annotationCommandFactory.newEditLexicalIssueCommand()).thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		Issue issue = mock(Issue.class);
		when(issue.getId()).thenReturn(42L);
		when(command.getIssue()).thenReturn(issue);

		applyIssueAction("legacy-lexical:Goal:1:spelling:Name:zorblat", null,
				Map.of("kind", "LEXICAL", "word", "zorblat"));

		verify(command).setSeverity(null);
		verify(commandHandler).execute(command);
	}

	@Test
	void unknownSeverityFallsBackToTheDefaultAndKeepsTheRawValueOnTheFinding() throws Exception {
		// Lenient on the assistant path: a bad model reply must not drop a real finding.
		EditIssueCommand command = stubIssueCommand();

		applyIssueAction("ai-review:Goal:1:ambiguous", "urgent", Map.of());

		verify(command).setSeverity(null);
		verify(commandHandler).execute(command);
		verify(findingRepository, atLeastOnce())
				.save(argThat((AssistantFindingEntity f) -> "urgent".equals(f.getSeverity())));
	}

	// ---- #268: one glossary candidate per project ----------------------------

	private static final String GLOSSARY = "legacy-lexical-glossary-term";
	private static final Map<String, Object> SHARED = Map.of("kind", "LEXICAL",
			"word", "admin console", "findingType", "glossary-term", "scope", "PROJECT",
			"shareKey", "glossary-term:admin console");

	@Test
	void aProjectScopedFindingJoinsTheOpenIssueAnotherEntityAlreadyHas() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		Issue shared = sharedIssue(77L, false);

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null, SHARED);

		verify(command).setIssue(shared);
		verify(commandHandler).execute(command);
	}

	@Test
	void aResolvedSharedIssueIsNotJoined() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		sharedIssue(77L, true);

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null, SHARED);

		verify(command, never()).setIssue(any());
		verify(commandHandler).execute(command);
	}

	@Test
	void aFindingWithoutProjectScopeNeverJoinsAnotherEntitysIssue() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		sharedIssue(77L, false);

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null,
				Map.of("kind", "LEXICAL", "word", "admin console", "shareKey",
						"glossary-term:admin console"));

		verify(command, never()).setIssue(any());
	}

	@Test
	void ignoringAGlossaryCandidateOnOneEntityIgnoresItOnEveryEntity() throws Exception {
		stubLexicalIssueCommand();
		IgnoredFindingStore store = mock(IgnoredFindingStore.class);
		when(store.ignoredKeys(7L))
				.thenReturn(Set.of(GLOSSARY + ":story:2:glossary-term:admin console"));

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:Admin Console", null, SHARED, store);

		verify(commandHandler, never()).execute(any());
	}

	@Test
	void anotherAssistantsIgnoreWithTheSameSuffixDoesNotApply() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		IgnoredFindingStore store = mock(IgnoredFindingStore.class);
		when(store.ignoredKeys(7L))
				.thenReturn(Set.of("legacy-lexical:story:2:glossary-term:admin console"));

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null, SHARED, store);

		verify(commandHandler).execute(command);
	}

	/**
	 * Only an open issue behind a matching ACTIVE finding is joined, the lowest id when there are
	 * several; a finding with another suffix, no applied issue, or an issue that can't be loaded
	 * is passed over.
	 */
	@Test
	void theLowestOpenSharedIssueIsJoined() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		List<AssistantFindingEntity> findings = List.of(glossaryFinding("junk", null),
				glossaryFinding(GLOSSARY + ":Story:3:glossary-term:stream key", 60L),
				glossaryFinding(GLOSSARY + ":Story:4:glossary-term:admin console", null),
				glossaryFinding(GLOSSARY + ":Story:5:glossary-term:admin console", 91L),
				glossaryFinding(GLOSSARY + ":Story:6:glossary-term:admin console", 92L),
				glossaryFinding(GLOSSARY + ":Story:7:glossary-term:admin console", 80L),
				glossaryFinding(GLOSSARY + ":Story:8:glossary-term:admin console", 78L),
				glossaryFinding(GLOSSARY + ":Story:9:glossary-term:admin console", 85L),
				glossaryFinding(GLOSSARY + ":Story:10:glossary-term:admin console", 70L));
		when(findingRepository.findByAssistantIdAndProjectIdAndState(GLOSSARY, 7L,
				AssistantFindingState.ACTIVE.name())).thenReturn(findings);
		when(annotationRepository.findById(Issue.class, 91L))
				.thenThrow(new IllegalStateException("gone"));
		issue(60L, false);
		issue(80L, false);
		Issue lowest = issue(78L, false);
		issue(85L, false);
		issue(70L, true);

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null, SHARED);

		verify(command).setIssue(lowest);
	}

	/** A finding with an issue of its own keeps it; no shared issue is looked up. */
	@Test
	void aFindingsOwnIssueWinsOverASharedOne() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		String key = GLOSSARY + ":Goal:1:glossary-term:admin console";
		AssistantFindingEntity own = glossaryFinding(key, 50L);
		when(findingRepository.findByIdempotencyKey(key)).thenReturn(Optional.of(own));
		Issue ownIssue = issue(50L, false);
		sharedIssue(40L, false);

		applyIssueAction(key, null, SHARED);

		verify(command).setIssue(ownIssue);
		verify(findingRepository, never()).findByAssistantIdAndProjectIdAndState(any(), any(),
				any());
	}

	@Test
	void aShareKeyMustBeANonBlankStringAndNeedsAProject() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		sharedIssue(77L, false);
		String key = GLOSSARY + ":Goal:1:glossary-term:admin console";

		applyIssueAction(key, null, Map.of("kind", "LEXICAL", "word", "admin console", "scope",
				"PROJECT", "shareKey", 5));
		applyIssueAction(key, null, Map.of("kind", "LEXICAL", "word", "admin console", "scope",
				"PROJECT", "shareKey", "  "));
		applyIssueAction(key, null, Map.of("kind", "LEXICAL", "word", "admin console", "scope",
				"PROJECT"));
		applyIssueAction(key, null, SHARED, null, new AssistantContext(UUID.randomUUID(),
				new UserRef(3L, "ron"), new UserRef(11L, "assistant"), null, Locale.US,
				Clock.systemUTC(), Map.of()), Map.of());

		verify(command, never()).setIssue(any());
		verify(findingRepository, never()).findByAssistantIdAndProjectIdAndState(any(), any(),
				any());
	}

	/** An ignored key without the assistant:type:id: prefix has no suffix to share. */
	@Test
	void anIgnoredKeyWithoutASuffixIgnoresNothingProjectWide() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();
		IgnoredFindingStore store = mock(IgnoredFindingStore.class);
		when(store.ignoredKeys(7L)).thenReturn(Set.of(GLOSSARY + ":admin console"));

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null, SHARED, store);

		verify(commandHandler).execute(command);
	}

	/** An incomplete result still applies its findings; only the removals are held back. */
	@Test
	void anIncompleteResultStillAppliesItsFindings() throws Exception {
		EditLexicalIssueCommand command = stubLexicalIssueCommand();

		applyIssueAction(GLOSSARY + ":Goal:1:glossary-term:admin console", null, SHARED, null,
				context(), Map.of("incomplete", Boolean.TRUE));

		verify(commandHandler).execute(command);
	}

	/** Without a legacy id, a removal is a cleanup of this assistant's own finding. */
	@Test
	void aRemovalWithoutALegacyIdNeedsAFinding() throws Exception {
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		AnnotationAction removal = new AnnotationAction("legacy-lexical:Goal:1:old",
				AnnotationAction.ActionType.REMOVE_ANNOTATION_FROM_ANNOTATABLE, goalRef, null, null,
				null, null, List.of(), Map.of());

		newApplicator().apply(context(), AssistantResult.builder().assistantId("legacy-lexical")
				.annotationAction(removal).build(), CleanupPolicy.MANUAL, goalRef);

		verify(commandHandler, never()).execute(any());
	}

	@Test
	void aLegacyRemovalLeavesAMissingNoteOrUnloadableTargetAlone() throws Exception {
		applyLegacyRemoval(mock(Note.class), false);
		applyLegacyRemoval(null, false);
		// No target loader: the goal can't be resolved. A string id is read as a number.
		when(annotationRepository.findAnnotationById(78L)).thenReturn(mock(Issue.class));
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		AnnotationAction noTarget = new AnnotationAction("legacy-lexical:Goal:1:legacy-issue:78",
				AnnotationAction.ActionType.REMOVE_ANNOTATION_FROM_ANNOTATABLE, goalRef, null, null,
				null, null, List.of(), Map.of(
						CommandBackedAssistantResultApplicator.LEGACY_ANNOTATION_ID, "78"));
		newApplicator().apply(context(), AssistantResult.builder().assistantId("legacy-lexical")
				.annotationAction(noTarget).build(), CleanupPolicy.MANUAL, goalRef);

		verify(commandHandler, never()).execute(any());
	}

	/** #706: a position can name an issue by its id, as long as the run's element has that issue. */
	@Test
	void aPositionForAnIssueThatIsThereGoesOnThatIssue() throws Exception {
		Issue onElement = issue(77L, false);
		EditIgnorePositionCommand command = mock(EditIgnorePositionCommand.class);
		when(annotationCommandFactory.newEditIgnorePositionCommand()).thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		when(command.getPosition()).thenReturn(mock(Position.class));

		applyPositionFor(77L, true, onElement);

		verify(command).setIssue(onElement);
		verify(command).setText("Ignore this sentence.");
		verify(commandHandler).execute(command);
	}

	@Test
	void aPositionForAnythingElseIsSkipped() throws Exception {
		Note note = mock(Note.class);
		when(note.getId()).thenReturn(78L);
		Issue onElement = issue(77L, false);
		// An issue of another element, which could be loaded by its id.
		Issue elsewhere = issue(79L, false);
		when(annotationRepository.findAnnotationById(79L)).thenReturn(elsewhere);

		applyPositionFor(78L, true, onElement, note);
		applyPositionFor(79L, true, onElement, note);
		applyPositionFor(80L, true, onElement, note);
		applyPositionFor(77L, false, onElement, note);
		applyPositionFor(81L, true, issue(81L, true));

		verify(commandHandler, never()).execute(any());
	}

	/** Applies an ignore position for the issue with this id, on a goal with these annotations. */
	private void applyPositionFor(Long issueId, boolean loadable, Annotation... onElement) {
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		ProjectOrDomainEntity goal = mock(ProjectOrDomainEntity.class);
		when(goal.getAnnotations()).thenReturn(new LinkedHashSet<>(List.of(onElement)));
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(goalRef)).thenReturn(loadable);
		when(loader.loadTarget(goalRef)).thenReturn(Optional.of(goal));
		AnnotationAction position = new AnnotationAction("check:older-issue:" + issueId + ":ignore",
				AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, null,
				"check:older-issue:" + issueId, "Ignore this sentence.", null, null, List.of(),
				Map.of("kind", "IGNORE",
						CommandBackedAssistantResultApplicator.LEGACY_ANNOTATION_ID, issueId));
		new CommandBackedAssistantResultApplicator(commandHandler, annotationCommandFactory,
				projectCommandFactory, annotationRepository, userRepository, findingRepository,
				runRepository, List.of(loader), fixedClock).apply(context(),
						AssistantResult.builder().assistantId("check").annotationAction(position).build(),
						CleanupPolicy.MANUAL, goalRef);
	}

	private static AssistantFindingEntity glossaryFinding(String key, Long appliedId) {
		AssistantFindingEntity finding = new AssistantFindingEntity(UUID.randomUUID(), key,
				GLOSSARY, "Story", 2L, "glossary-term", AssistantFindingState.ACTIVE.name(),
				UUID.randomUUID(), Instant.parse("2026-05-29T00:00:00Z"));
		finding.setAppliedAnnotationId(appliedId);
		return finding;
	}

	private Issue issue(Long id, boolean resolved) {
		Issue issue = mock(Issue.class);
		when(issue.getId()).thenReturn(id);
		when(issue.isResolved()).thenReturn(resolved);
		when(annotationRepository.findById(Issue.class, id)).thenReturn(issue);
		return issue;
	}

	private EditLexicalIssueCommand stubLexicalIssueCommand() throws Exception {
		EditLexicalIssueCommand command = mock(EditLexicalIssueCommand.class);
		when(annotationCommandFactory.newEditLexicalIssueCommand()).thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		Issue issue = mock(Issue.class);
		when(issue.getId()).thenReturn(42L);
		when(command.getIssue()).thenReturn(issue);
		return command;
	}

	/** An issue another entity's (Story 2) ACTIVE glossary finding applied. */
	private Issue sharedIssue(Long id, boolean resolved) {
		AssistantFindingEntity finding = new AssistantFindingEntity(UUID.randomUUID(),
				GLOSSARY + ":Story:2:glossary-term:Admin Console", GLOSSARY, "Story", 2L,
				"glossary-term", AssistantFindingState.ACTIVE.name(), UUID.randomUUID(),
				Instant.parse("2026-05-29T00:00:00Z"));
		finding.setAppliedAnnotationId(id);
		when(findingRepository.findByAssistantIdAndProjectIdAndState(GLOSSARY, 7L,
				AssistantFindingState.ACTIVE.name())).thenReturn(List.of(finding));
		Issue issue = mock(Issue.class);
		when(issue.getId()).thenReturn(id);
		when(issue.isResolved()).thenReturn(resolved);
		when(annotationRepository.findById(Issue.class, id)).thenReturn(issue);
		return issue;
	}

	private EditIssueCommand stubIssueCommand() throws Exception {
		EditIssueCommand command = mock(EditIssueCommand.class);
		when(annotationCommandFactory.newEditIssueCommand()).thenReturn(command);
		when(commandHandler.execute(command)).thenReturn(command);
		Issue issue = mock(Issue.class);
		when(issue.getId()).thenReturn(42L);
		when(command.getIssue()).thenReturn(issue);
		return command;
	}

	private void applyIssueAction(String key, String severity, Map<String, Object> metadata) {
		applyIssueAction(key, severity, metadata, null);
	}

	private void applyIssueAction(String key, String severity, Map<String, Object> metadata,
			IgnoredFindingStore ignoredFindingStore) {
		applyIssueAction(key, severity, metadata, ignoredFindingStore, context(), Map.of());
	}

	private void applyIssueAction(String key, String severity, Map<String, Object> metadata,
			IgnoredFindingStore ignoredFindingStore, AssistantContext context,
			Map<String, Object> resultMetadata) {
		applyIssueAction(key, severity, metadata, ignoredFindingStore, context, resultMetadata,
				mock(ProjectOrDomainEntity.class));
	}

	private void applyIssueAction(String key, List<EvidenceRef> evidence) {
		applyIssueAction(key, "HIGH", Map.of(), null, context(), Map.of(),
				mock(ProjectOrDomainEntity.class), evidence);
	}

	private void applyIssueAction(String key, String severity, Map<String, Object> metadata,
			IgnoredFindingStore ignoredFindingStore, AssistantContext context,
			Map<String, Object> resultMetadata, ProjectOrDomainEntity goal) {
		applyIssueAction(key, severity, metadata, ignoredFindingStore, context, resultMetadata, goal,
				List.of());
	}

	private void applyIssueAction(String key, String severity, Map<String, Object> metadata,
			IgnoredFindingStore ignoredFindingStore, AssistantContext context,
			Map<String, Object> resultMetadata, ProjectOrDomainEntity goal, List<EvidenceRef> evidence) {
		EntityRef target = EntityRef.of("Goal", 1L);
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(target)).thenReturn(true);
		when(loader.loadTarget(target)).thenReturn(Optional.of(goal));
		when(findingRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
		CommandBackedAssistantResultApplicator applicator = new CommandBackedAssistantResultApplicator(
				commandHandler, annotationCommandFactory, projectCommandFactory, annotationRepository,
				userRepository, findingRepository, runRepository, List.of(loader), fixedClock);
		if (ignoredFindingStore != null) {
			applicator.setIgnoredFindingStore(ignoredFindingStore);
		}

		AnnotationAction action = new AnnotationAction(key,
				AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, target, null,
				"'fast' is not measurable", severity, 0.7, evidence, metadata);
		AssistantResult result = AssistantResult.builder().assistantId(key.split(":")[0])
				.annotationAction(action).metadata(resultMetadata).build();

		applicator.apply(context, result, CleanupPolicy.MANUAL, target);
	}

	private static AssistantContext context() {
		return new AssistantContext(UUID.randomUUID(), new UserRef(3L, "ron"),
				new UserRef(11L, "assistant"), EntityRef.of("Project", 7L), Locale.US,
				Clock.systemUTC(), Map.of());
	}

	/** #396: models send MODERATE/MAJOR and the like; map them, keep the three names, drop the rest. */
	@Test
	void severitySynonymsFromAModelMapToTheThreeSeverities() {
		java.util.function.Function<String, com.rreganjr.requel.annotation.IssueSeverity> sev = raw ->
				CommandBackedAssistantResultApplicator.issueSeverity(new AnnotationAction("k",
						AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, EntityRef.of("Goal", 1L), null,
						"text", raw, null, List.of(), Map.of()));
		org.assertj.core.api.Assertions.assertThat(sev.apply("MODERATE"))
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.MEDIUM);
		org.assertj.core.api.Assertions.assertThat(sev.apply(" major "))
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
		org.assertj.core.api.Assertions.assertThat(sev.apply("Critical"))
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
		org.assertj.core.api.Assertions.assertThat(sev.apply("minor"))
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.LOW);
		org.assertj.core.api.Assertions.assertThat(sev.apply("HIGH"))
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
		org.assertj.core.api.Assertions.assertThat(sev.apply("urgent-ish")).isNull();
		org.assertj.core.api.Assertions.assertThat(sev.apply(null)).isNull();
	}

	// ---- #565: the cleanup actions and the position / argument / resolve chain ----

	@Test
	void deletingAnIssuePositionOrArgumentRunsItsCommandAndDropsTheFinding() throws Exception {
		Issue issue = mock(Issue.class);
		AssistantFindingEntity issueFinding = appliedFinding("ai-review:Goal:1:issue", 61L);
		when(annotationRepository.findById(Issue.class, 61L)).thenReturn(issue);
		DeleteIssueCommand deleteIssue = mock(DeleteIssueCommand.class);
		when(annotationCommandFactory.newDeleteIssueCommand()).thenReturn(deleteIssue);

		Position position = mock(Position.class);
		AssistantFindingEntity positionFinding = appliedFinding("ai-review:Goal:1:position", 62L);
		when(annotationRepository.findById(Position.class, 62L)).thenReturn(position);
		DeletePositionCommand deletePosition = mock(DeletePositionCommand.class);
		when(annotationCommandFactory.newDeletePositionCommand()).thenReturn(deletePosition);

		Argument argument = mock(Argument.class);
		AssistantFindingEntity argumentFinding = appliedFinding("ai-review:Goal:1:argument", 63L);
		when(annotationRepository.findById(Argument.class, 63L)).thenReturn(argument);
		DeleteArgumentCommand deleteArgument = mock(DeleteArgumentCommand.class);
		when(annotationCommandFactory.newDeleteArgumentCommand()).thenReturn(deleteArgument);

		EntityRef goal = EntityRef.of("Goal", 1L);
		AssistantResult result = AssistantResult.builder().assistantId("ai-review")
				.annotationAction(cleanup(issueFinding, AnnotationAction.ActionType.DELETE_ISSUE))
				.annotationAction(cleanup(positionFinding,
						AnnotationAction.ActionType.DELETE_POSITION))
				.annotationAction(cleanup(argumentFinding,
						AnnotationAction.ActionType.DELETE_ARGUMENT))
				.build();
		newApplicator().apply(context(), result, CleanupPolicy.MANUAL, goal);

		verify(deleteIssue).setIssue(issue);
		verify(deletePosition).setPosition(position);
		verify(deleteArgument).setArgument(argument);
		verify(commandHandler).execute(deleteIssue);
		verify(commandHandler).execute(deletePosition);
		verify(commandHandler).execute(deleteArgument);
		for (AssistantFindingEntity finding : List.of(issueFinding, positionFinding,
				argumentFinding)) {
			assertThat(finding.getState()).isEqualTo(AssistantFindingState.DROPPED.name());
		}
	}

	@Test
	void aRemovalDetachesTheFindingsAnnotationFromItsTargetAndDropsTheFinding() throws Exception {
		AssistantFindingEntity finding = appliedFinding("ai-review:Goal:1:note", 64L);
		Note note = mock(Note.class);
		when(annotationRepository.findAnnotationById(64L)).thenReturn(note);
		RemoveAnnotationFromAnnotatableCommand command = mock(
				RemoveAnnotationFromAnnotatableCommand.class);
		when(annotationCommandFactory.newRemoveAnnotationFromAnnotatableCommand())
				.thenReturn(command);
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		ProjectOrDomainEntity goal = mock(ProjectOrDomainEntity.class);

		applicatorLoading(goalRef, goal).apply(context(), AssistantResult.builder()
				.assistantId("ai-review").annotationAction(cleanup(finding,
						AnnotationAction.ActionType.REMOVE_ANNOTATION_FROM_ANNOTATABLE))
				.build(), CleanupPolicy.MANUAL, goalRef);

		verify(command).setAnnotation(note);
		verify(command).setAnnotatable(goal);
		verify(commandHandler).execute(command);
		assertThat(finding.getState()).isEqualTo(AssistantFindingState.DROPPED.name());
	}

	@Test
	void aRewritePositionItsArgumentAndTheResolveApplyInOneResult() throws Exception {
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		ProjectOrDomainEntity goal = mock(ProjectOrDomainEntity.class);
		EditIssueCommand issueCommand = stubIssueCommand();
		Issue issue = issueCommand.getIssue();
		// A rewrite to the same name is already on the issue: the command updates it.
		RewriteNamePosition existing = mock(RewriteNamePosition.class);
		when(existing.getProposedName()).thenReturn("Approve the order");
		when(issue.getPositions()).thenReturn(new java.util.HashSet<>(Set.of(existing)));
		EditRewriteNamePositionCommand rewrite = mock(EditRewriteNamePositionCommand.class);
		when(annotationCommandFactory.newEditRewriteNamePositionCommand()).thenReturn(rewrite);
		when(commandHandler.execute(rewrite)).thenReturn(rewrite);
		when(rewrite.getPosition()).thenReturn(existing);
		when(existing.getId()).thenReturn(43L);
		EditArgumentCommand argumentCommand = mock(EditArgumentCommand.class);
		when(annotationCommandFactory.newEditArgumentCommand()).thenReturn(argumentCommand);
		when(commandHandler.execute(argumentCommand)).thenReturn(argumentCommand);
		Argument argument = mock(Argument.class);
		when(argument.getId()).thenReturn(44L);
		when(argumentCommand.getArgument()).thenReturn(argument);
		// The resolve names the issue a prior run applied, and the position this run made.
		AssistantFindingEntity issueFinding = appliedFinding("ai-review:Goal:1:name", 42L);
		when(annotationRepository.findById(Issue.class, 42L)).thenReturn(issue);
		ResolveIssueCommand resolve = mock(ResolveIssueCommand.class);
		when(annotationCommandFactory.newResolveIssueCommand(existing)).thenReturn(resolve);

		String issueKey = "ai-review:Goal:1:name";
		String rewriteKey = issueKey + ":rewrite";
		AssistantResult result = AssistantResult.builder().assistantId("ai-review")
				.annotationAction(new AnnotationAction(issueKey,
						AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, goalRef, null,
						"The name is not a verb phrase", "LOW", 0.9, List.of(), Map.of()))
				.annotationAction(new AnnotationAction(rewriteKey,
						AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, goalRef, issueKey,
						"Rename it", null, null, List.of(), Map.of("kind", "REWRITE_NAME",
								"proposedName", "Approve the order", "expectedName", "Order")))
				.annotationAction(new AnnotationAction(rewriteKey + ":pro",
						AnnotationAction.ActionType.CREATE_OR_UPDATE_ARGUMENT, goalRef, rewriteKey,
						"Verb phrases read as goals", null, null, List.of(),
						Map.of("supportLevel", "STRONG_FOR")))
				.annotationAction(new AnnotationAction(rewriteKey + ":orphan",
						AnnotationAction.ActionType.CREATE_OR_UPDATE_ARGUMENT, goalRef,
						"no-such-position", "Never applied", null, null, List.of(), Map.of()))
				.annotationAction(new AnnotationAction(issueKey,
						AnnotationAction.ActionType.RESOLVE_ISSUE, goalRef, rewriteKey, null, null,
						null, List.of(), Map.of()))
				.build();

		applicatorLoading(goalRef, goal).apply(context(), result, CleanupPolicy.MANUAL, goalRef);

		verify(rewrite).setPosition(existing);
		verify(rewrite).setProposedName("Approve the order");
		verify(rewrite).setExpectedName("Order");
		verify(argumentCommand).setPosition(existing);
		verify(argumentCommand).setSupportLevelName("STRONG_FOR");
		verify(commandHandler).execute(argumentCommand);
		verify(resolve).setIssue(issue);
		verify(resolve).setAnnotatable(goal);
		verify(commandHandler).execute(resolve);
		assertThat(issueFinding.getState()).isEqualTo(AssistantFindingState.AUTO_RESOLVED.name());
	}

	/** #703: a "Yes" that adds a domain's requirements isn't the "Yes" an assistant suggests. */
	@Test
	void aSuggestedAnswerReusesOnlyOneThatDoesTheSame() throws Exception {
		EntityRef goalRef = EntityRef.of("Goal", 1L);
		Issue issue = stubIssueCommand().getIssue();
		PositionImpl plain = new PositionImpl("Yes", null);
		when(annotationRepository.findPositions(any(), eq("Yes")))
				.thenReturn(List.of(new IgnorePosition("Yes", null), plain));
		when(annotationRepository.findPositions(any(), eq("No")))
				.thenReturn(List.of(new IgnorePosition("No", null)));
		EditPositionCommand yes = mock(EditPositionCommand.class);
		EditPositionCommand no = mock(EditPositionCommand.class);
		when(annotationCommandFactory.newEditPositionCommand()).thenReturn(yes, no);
		for (EditPositionCommand command : List.of(yes, no)) {
			when(commandHandler.execute(command)).thenReturn(command);
			when(command.getPosition()).thenReturn(plain);
		}

		String issueKey = "ai-review:Goal:1:worth";
		applicatorLoading(goalRef, mock(ProjectOrDomainEntity.class)).apply(context(),
				AssistantResult.builder().assistantId("ai-review")
						.annotationAction(new AnnotationAction(issueKey,
								AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, goalRef, null,
								"Is it worth it?", "LOW", 0.9, List.of(), Map.of()))
						.annotationAction(new AnnotationAction(issueKey + ":yes",
								AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, goalRef,
								issueKey, "Yes", null, null, List.of(), Map.of()))
						.annotationAction(new AnnotationAction(issueKey + ":no",
								AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, goalRef,
								issueKey, "No", null, null, List.of(), Map.of()))
						.build(), CleanupPolicy.MANUAL, goalRef);

		verify(yes).setPosition(plain);
		verify(yes).setIssue(issue);
		verify(no, never()).setPosition(any());
		verify(no).setText("No");
	}

	@Test
	void aResolveWithoutItsPositionIsSkipped() throws Exception {
		AssistantFindingEntity finding = appliedFinding("ai-review:Goal:1:name", 42L);
		when(annotationRepository.findById(Issue.class, 42L)).thenReturn(mock(Issue.class));
		EntityRef goalRef = EntityRef.of("Goal", 1L);

		applicatorLoading(goalRef, mock(ProjectOrDomainEntity.class)).apply(context(),
				AssistantResult.builder().assistantId("ai-review").annotationAction(
						new AnnotationAction(finding.getIdempotencyKey(),
								AnnotationAction.ActionType.RESOLVE_ISSUE, goalRef, "missing", null,
								null, null, List.of(), Map.of()))
						.build(), CleanupPolicy.MANUAL, goalRef);

		verify(commandHandler, never()).execute(any());
		assertThat(finding.getState()).isEqualTo(AssistantFindingState.ACTIVE.name());
	}

	/** An ACTIVE finding whose annotation a prior run applied. */
	private AssistantFindingEntity appliedFinding(String key, Long annotationId) {
		AssistantFindingEntity finding = new AssistantFindingEntity(UUID.randomUUID(), key,
				key.split(":")[0], "Goal", 1L, "finding", AssistantFindingState.ACTIVE.name(),
				UUID.randomUUID(), Instant.parse("2026-05-29T00:00:00Z"));
		finding.setAppliedAnnotationId(annotationId);
		when(findingRepository.findByIdempotencyKey(key)).thenReturn(Optional.of(finding));
		return finding;
	}

	private static AnnotationAction cleanup(AssistantFindingEntity finding,
			AnnotationAction.ActionType type) {
		return new AnnotationAction(finding.getIdempotencyKey(), type, EntityRef.of("Goal", 1L),
				null, null, null, null, List.of(), Map.of());
	}

	private CommandBackedAssistantResultApplicator applicatorLoading(EntityRef ref, Object target) {
		AssistantTargetLoader loader = mock(AssistantTargetLoader.class);
		when(loader.supports(ref)).thenReturn(true);
		when(loader.loadTarget(ref)).thenReturn(Optional.of(target));
		when(findingRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
		return new CommandBackedAssistantResultApplicator(commandHandler, annotationCommandFactory,
				projectCommandFactory, annotationRepository, userRepository, findingRepository,
				runRepository, List.of(loader), fixedClock);
	}
}
