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
package com.rreganjr.requel.assistant.core.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import tools.jackson.core.JacksonException;

import com.rreganjr.requel.assistant.api.AnalysisRequest;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.assistant.core.AssistantRunRecord;
import com.rreganjr.requel.assistant.core.AssistantRunStatus;

class JpaAssistantRunStoreTest {

	private final Instant fixedNow = Instant.parse("2026-05-27T12:00:00Z");
	private final Clock fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC);

	@Test
	void queueRunPersistsEntityWithFieldsFromRequest() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AnalysisRequest request = request("REQUIREMENTS_REVIEW", 42L, 7L, 3L, 11L);

		AssistantRunRecord record = store.queueRun(request);

		ArgumentCaptor<AssistantRunEntity> captor = ArgumentCaptor.forClass(AssistantRunEntity.class);
		verify(repository).save(captor.capture());
		AssistantRunEntity entity = captor.getValue();
		assertThat(entity.getRunId()).isEqualTo(record.runId());
		assertThat(entity.getStatus()).isEqualTo("QUEUED");
		assertThat(entity.getAssistantId()).isEqualTo("REQUIREMENTS_REVIEW");
		assertThat(entity.getProjectId()).isEqualTo(7L);
		assertThat(entity.getTargetType()).isEqualTo("Goal");
		assertThat(entity.getTargetId()).isEqualTo(42L);
		assertThat(entity.getTriggeredByUserId()).isEqualTo(3L);
		assertThat(entity.getAssistantUserId()).isEqualTo(11L);
		assertThat(entity.getTriggeredByUsername()).isEqualTo("ron");
		assertThat(entity.getAssistantUsername()).isEqualTo("assistant");
		assertThat(entity.getLocale()).isEqualTo("en-US");
		assertThat(entity.getAttributesJson()).contains("unit-test");
		assertThat(entity.getCreatedAt()).isEqualTo(fixedNow);
		assertThat(entity.getUpdatedAt()).isEqualTo(fixedNow);
		assertThat(entity.getFindingsCount()).isZero();
		assertThat(record.status()).isEqualTo(AssistantRunStatus.QUEUED);
	}

	@Test
	void markRunningSetsStatusAndStartedAt() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "QUEUED",
				fixedNow.minusSeconds(1), fixedNow.minusSeconds(1));
		when(repository.findById(entity.getId())).thenReturn(Optional.of(entity));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.markRunning(entity.getRunId());

		assertThat(entity.getStatus()).isEqualTo("RUNNING");
		assertThat(entity.getStartedAt()).isEqualTo(fixedNow);
		assertThat(entity.getUpdatedAt()).isEqualTo(fixedNow);
		verify(repository, times(1)).save(entity);
	}

	@Test
	void markFailedRecordsKindAndSummary() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findById(entity.getId())).thenReturn(Optional.of(entity));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.markFailed(entity.getRunId(), new IllegalStateException("boom"));

		assertThat(entity.getStatus()).isEqualTo("FAILED");
		assertThat(entity.getErrorKind()).isEqualTo("IllegalStateException");
		assertThat(entity.getErrorSummary()).isEqualTo("boom");
		assertThat(entity.getCompletedAt()).isEqualTo(fixedNow);
	}

	/** #355: the result summary is stored, capped to its column, and blank stores nothing. */
	@Test
	void recordResultSummaryStoresAndCapsTheSummary() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findById(entity.getId())).thenReturn(Optional.of(entity));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.recordResultSummary(entity.getRunId(), "x".repeat(5000));
		assertThat(entity.getResultSummary()).hasSize(JpaAssistantRunStore.RESULT_SUMMARY_LENGTH)
				.endsWith("…");

		store.recordResultSummary(entity.getRunId(), "  ");
		assertThat(entity.getResultSummary()).isNull();

		store.recordResultSummary(entity.getRunId(), "short");
		assertThat(entity.getResultSummary()).isEqualTo("short");
		store.recordResultSummary(entity.getRunId(), null);
		assertThat(entity.getResultSummary()).isNull();
	}

	@Test
	void kindOfReadsTheAnnotationKindFromAnAiActionKey() {
		assertThat(AssistantRunReadService.kindOf("ai-requirements-review:Goal:7:issue:AMBIGUOUS:1f"))
				.isEqualTo("ISSUE");
		assertThat(AssistantRunReadService.kindOf("ai-requirements-review:Goal:7:note:CONTEXT:2a"))
				.isEqualTo("NOTE");
		assertThat(AssistantRunReadService.kindOf("legacy-lexical:Goal:7:unknown-word:Text:teh"))
				.isNull();
		assertThat(AssistantRunReadService.kindOf(null)).isNull();
	}

	/** #259: a long failure message (a CLI's stderr excerpt) is capped to the column too. */
	@Test
	void markFailedTruncatesALongSummary() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findById(entity.getId())).thenReturn(Optional.of(entity));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.markFailed(entity.getRunId(),
				new IllegalStateException("AI CLI exited with status 2; stderr: " + "e".repeat(3000)));

		assertThat(entity.getStatus()).isEqualTo("FAILED");
		assertThat(entity.getErrorKind()).isEqualTo("IllegalStateException");
		assertThat(entity.getErrorSummary()).startsWith("AI CLI exited with status 2").hasSize(1000);
	}

	/** #268: some assistants didn't finish; the run still succeeded. */
	@Test
	void markPartialSucceedsWithKindPartialAndATruncatedSummary() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findById(entity.getId())).thenReturn(Optional.of(entity));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.markPartial(entity.getRunId(), "legacy-lexical failed: " + "x".repeat(2000));

		assertThat(entity.getStatus()).isEqualTo("SUCCEEDED");
		assertThat(entity.getErrorKind()).isEqualTo("PARTIAL");
		assertThat(entity.getErrorSummary()).startsWith("legacy-lexical failed: ").hasSize(1000);
		assertThat(entity.getCompletedAt()).isEqualTo(fixedNow);
	}

	@Test
	void aShortOrMissingPartialSummaryIsKeptAsIs() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findById(entity.getId())).thenReturn(Optional.of(entity));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.markPartial(entity.getRunId(), "legacy-lexical failed");
		assertThat(entity.getErrorSummary()).isEqualTo("legacy-lexical failed");

		store.markPartial(entity.getRunId(), null);
		assertThat(entity.getErrorSummary()).isNull();
		assertThat(entity.getErrorKind()).isEqualTo("PARTIAL");
	}

	@Test
	void findRunRebuildsRequestFromPersistedFields() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		UUID runId = UUID.randomUUID();
		AssistantRunEntity entity = new AssistantRunEntity(runId, "REQUIREMENTS_REVIEW", "RUNNING",
				fixedNow.minusSeconds(5), fixedNow);
		entity.setProjectId(7L);
		entity.setTargetType("Goal");
		entity.setTargetId(42L);
		entity.setTaskType("REQUIREMENTS_REVIEW");
		entity.setTriggeredByUserId(3L);
		entity.setAssistantUserId(11L);
		entity.setTriggeredByUsername("ron");
		entity.setAssistantUsername("assistant");
		entity.setLocale("en-US");
		entity.setAttributesJson("{\"source\":\"unit-test\"}");
		when(repository.findById(runId.toString())).thenReturn(Optional.of(entity));

		Optional<AssistantRunRecord> found = store.findRun(runId);

		assertThat(found).isPresent();
		AssistantRunRecord record = found.get();
		assertThat(record.runId()).isEqualTo(runId);
		assertThat(record.status()).isEqualTo(AssistantRunStatus.RUNNING);
		assertThat(record.request().targetRef()).isEqualTo(EntityRef.of("Goal", 42L));
		assertThat(record.request().projectRef()).isEqualTo(EntityRef.of("Project", 7L));
		// Step 1: faithful round-trip of user refs, locale, and attributes.
		assertThat(record.request().triggeringUser()).isEqualTo(new UserRef(3L, "ron"));
		assertThat(record.request().assistantUser()).isEqualTo(new UserRef(11L, "assistant"));
		assertThat(record.request().locale()).isEqualTo(Locale.US);
		assertThat(record.request().attributes()).isEqualTo(Map.of("source", "unit-test"));
	}

	/** #705: a run whose attributes can't be written isn't queued without them. */
	@Test
	void aRunWhoseAttributesCantBeWrittenIsNotQueued() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		Object unwritable = new Object() {
			public String getName() {
				throw new IllegalStateException("not loaded");
			}
		};

		assertThatThrownBy(() -> store.queueRun(new AnalysisRequest(EntityRef.of("Goal", 42L),
				EntityRef.of("Project", 7L), new UserRef(3L, "ron"), new UserRef(11L, "assistant"), null,
				Locale.ROOT, Map.of("source", unwritable))))
				.isInstanceOf(IllegalStateException.class)
				.hasMessage("Could not serialize assistant run attributes")
				.hasCauseInstanceOf(JacksonException.class);
		verify(repository, never()).save(any());
	}

	/** #705: nor is a stored run rebuilt without the attributes it was queued with. */
	@Test
	void aStoredRunWithBrokenAttributesIsNotRebuiltWithoutThem() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		UUID runId = UUID.randomUUID();
		AssistantRunEntity entity = new AssistantRunEntity(runId, "test", "QUEUED", fixedNow, fixedNow);
		entity.setTargetType("Goal");
		entity.setTargetId(42L);
		entity.setAttributesJson("{\"source\":");
		when(repository.findById(runId.toString())).thenReturn(Optional.of(entity));

		assertThatThrownBy(() -> store.findRun(runId)).isInstanceOf(IllegalStateException.class)
				.hasMessage("Could not read assistant run attributes")
				.hasCauseInstanceOf(JacksonException.class);
	}

	/** #638: a run rebuilt from storage has the checks it was queued with, in order. */
	@Test
	void theChosenChecksSurviveTheQueue() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		List<String> chosen = List.of("legacy-lexical", "legacy-lexical-vague-word");
		store.queueRun(new AnalysisRequest(EntityRef.of("Goal", 42L), EntityRef.of("Project", 7L),
				new UserRef(3L, "ron"), new UserRef(11L, "assistant"), null, Locale.ROOT,
				Map.of(AnalysisRequest.SELECTED_ASSISTANTS, chosen)));
		ArgumentCaptor<AssistantRunEntity> captor = ArgumentCaptor.forClass(AssistantRunEntity.class);
		verify(repository).save(captor.capture());
		UUID runId = captor.getValue().getRunId();
		when(repository.findById(runId.toString())).thenReturn(Optional.of(captor.getValue()));

		assertThat(store.findRun(runId).orElseThrow().request().attributes())
				.containsEntry(AnalysisRequest.SELECTED_ASSISTANTS, chosen);
	}

	@Test
	void queueRunSurvivesMissingProjectAndTaskType() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		// AnalysisRequest requires non-null target / triggering / assistant
		// users; projectRef and taskType may be null.
		AnalysisRequest minimal = new AnalysisRequest(EntityRef.of("Goal", 42L), null,
				new UserRef(3L, "ron"), new UserRef(11L, "assistant"), null, Locale.ROOT, Map.of());

		store.queueRun(minimal);

		ArgumentCaptor<AssistantRunEntity> captor = ArgumentCaptor.forClass(AssistantRunEntity.class);
		verify(repository).save(captor.capture());
		AssistantRunEntity entity = captor.getValue();
		assertThat(entity.getProjectId()).isNull();
		assertThat(entity.getTriggeredByUserId()).isEqualTo(3L);
		assertThat(entity.getAssistantUserId()).isEqualTo(11L);
		// No task type set → assistant id falls back to assistant user name.
		assertThat(entity.getAssistantId()).isEqualTo("assistant");
	}

	@Test
	void markSkippedRecordsReason() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findForUpdate(any())).thenReturn(Optional.of(entity));

		store.markSkipped(entity.getRunId(), "no assistants registered");

		assertThat(entity.getStatus()).isEqualTo("SKIPPED");
		assertThat(entity.getErrorSummary()).isEqualTo("no assistants registered");
		assertThat(entity.getCompletedAt()).isEqualTo(fixedNow);
	}

	/**
	 * #279: a run whose findings were dropped because the project went away is CANCELLED,
	 * not SKIPPED. Same shape as markSkipped - the distinction is the status, and it is
	 * what lets run history explain a missing annotation.
	 */
	@Test
	void markCancelledRecordsReasonAndCompletion() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findForUpdate(any())).thenReturn(Optional.of(entity));

		store.markCancelled(entity.getRunId(),
				"Project#7 was deleted while the analysis ran; findings discarded");

		assertThat(entity.getStatus()).isEqualTo("CANCELLED");
		assertThat(entity.getErrorSummary())
				.isEqualTo("Project#7 was deleted while the analysis ran; findings discarded");
		assertThat(entity.getCompletedAt()).isEqualTo(fixedNow);
	}

	/** #390: a completed run reports how long it ran, from markRunning to completion. */
	@Test
	void completingARunRecordsItsLatency() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity succeeded = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(5), fixedNow.minusSeconds(5));
		succeeded.setStartedAt(fixedNow.minusMillis(1500));
		AssistantRunEntity failed = new AssistantRunEntity(UUID.randomUUID(), "test", "RUNNING",
				fixedNow.minusSeconds(5), fixedNow.minusSeconds(5));
		failed.setStartedAt(fixedNow.minusMillis(250));
		AssistantRunEntity neverStarted = new AssistantRunEntity(UUID.randomUUID(), "test", "QUEUED",
				fixedNow.minusSeconds(5), fixedNow.minusSeconds(5));
		when(repository.findById(succeeded.getId())).thenReturn(Optional.of(succeeded));
		when(repository.findForUpdate(succeeded.getId())).thenReturn(Optional.of(succeeded));
		when(repository.findById(failed.getId())).thenReturn(Optional.of(failed));
		when(repository.findForUpdate(failed.getId())).thenReturn(Optional.of(failed));
		when(repository.findById(neverStarted.getId())).thenReturn(Optional.of(neverStarted));
		when(repository.findForUpdate(neverStarted.getId())).thenReturn(Optional.of(neverStarted));

		store.markSucceeded(succeeded.getRunId());
		store.markFailed(failed.getRunId(), new IllegalStateException("boom"));
		store.markSkipped(neverStarted.getRunId(), "assistant switched off");

		assertThat(succeeded.getLatencyMs()).isEqualTo(1500L);
		assertThat(failed.getLatencyMs()).isEqualTo(250L);
		assertThat(neverStarted.getLatencyMs()).isNull();
	}

	private static AnalysisRequest request(String taskType, long goalId, long projectId,
			long triggeringUserId, long assistantUserId) {
		return new AnalysisRequest(EntityRef.of("Goal", goalId), EntityRef.of("Project", projectId),
				new UserRef(triggeringUserId, "ron"), new UserRef(assistantUserId, "assistant"),
				taskType, Locale.US, Map.of("source", "unit-test"));
	}

	/** #610: a run a restore cancelled stays cancelled, whatever its worker says next. */
	@Test
	void aCancelledRunKeepsItsStatus() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		AssistantRunEntity entity = new AssistantRunEntity(UUID.randomUUID(), "test", "CANCELLED",
				fixedNow.minusSeconds(2), fixedNow.minusSeconds(1));
		when(repository.findForUpdate(entity.getId())).thenReturn(Optional.of(entity));

		store.markRunning(entity.getRunId());
		store.markSucceeded(entity.getRunId());
		store.recordResultSummary(entity.getRunId(), "summary");
		store.recordDefinitions(entity.getRunId(), "k", "1", "BUNDLED");
		store.recordEvidenceUnverified(entity.getRunId(), 1);
		store.recordVocabularyMisses(entity.getRunId(), 1);
		store.recordRedactions(entity.getRunId(), 1, java.util.List.of("EMAIL"));

		assertThat(entity.getStatus()).isEqualTo("CANCELLED");
		verify(repository, org.mockito.Mockito.never()).save(entity);
	}

	@Test
	void cancelForProjectCancelsTheUnfinishedRuns() {
		AssistantRunRepository repository = mock(AssistantRunRepository.class);
		JpaAssistantRunStore store = new JpaAssistantRunStore(repository, fixedClock);
		when(repository.cancelUnfinished(7L, "CANCELLED", java.util.List.of("QUEUED", "RUNNING"),
				"restored", fixedNow)).thenReturn(3);

		assertThat(store.cancelForProject(7L, "restored")).isEqualTo(3);
	}
}
