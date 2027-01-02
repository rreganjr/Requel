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
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import tools.jackson.core.JacksonException;

/** #355: the review read's mapping, without a database. */
class AssistantRunReadServiceTest {

	private final Instant now = Instant.parse("2026-10-01T12:00:00Z");
	private final AssistantRunRepository runs = mock(AssistantRunRepository.class);
	private final AssistantFindingRepository findings = mock(AssistantFindingRepository.class);
	private final AssistantRunReadService service = new AssistantRunReadService(runs, findings);

	@Test
	void noRunReadsAsEmpty() {
		when(runs.findFirstByTargetTypeAndTargetIdAndTaskTypeOrderByCreatedAtDescIdDesc("Goal", 7L,
				"REQUIREMENTS_REVIEW")).thenReturn(Optional.empty());

		assertThat(service.latestRun("Goal", 7L, "REQUIREMENTS_REVIEW")).isEmpty();
	}

	@Test
	void theRunAndItsFindingsAreMapped() {
		UUID runId = UUID.randomUUID();
		AssistantRunEntity run = new AssistantRunEntity(runId, "ai-requirements-review", "FAILED",
				now, now.plusSeconds(3));
		run.setCompletedAt(now.plusSeconds(3));
		run.setLatencyMs(3000L);
		run.setErrorKind("AssistantWorkerException");
		run.setErrorSummary("model reply is not valid JSON");
		run.setResultSummary("The goal is vague.");
		run.setRedactionCount(2);
		run.setEvidenceUnverified(1);
		run.setTemplateId("ai-requirements-review");
		run.setTemplateVersion("1");
		run.setTemplateSource("BUNDLED");
		when(runs.findFirstByTargetTypeAndTargetIdAndTaskTypeOrderByCreatedAtDescIdDesc("Goal", 7L,
				"REQUIREMENTS_REVIEW")).thenReturn(Optional.of(run));

		AssistantFindingEntity issue = finding(runId,
				"ai-requirements-review:Goal:7:issue:AMBIGUOUS:1f", "AMBIGUOUS");
		issue.setSeverity("HIGH");
		issue.setConfidence(new BigDecimal("0.750"));
		issue.setSummary("Define 'fast'.");
		issue.setAppliedAnnotationId(42L);
		AssistantFindingEntity note = finding(runId,
				"ai-requirements-review:Goal:7:note:CONTEXT:2a", "CONTEXT");
		note.setSummary("Owned by the desk.");
		when(findings.findByLastSeenRunIdAndTargetTypeAndTargetIdOrderByCreatedAtAscIdAsc(
				runId.toString(), "Goal", 7L)).thenReturn(List.of(issue, note));

		AssistantRunReadService.RunView view = service
				.latestRun("Goal", 7L, "REQUIREMENTS_REVIEW").orElseThrow();

		assertThat(view.runId()).isEqualTo(runId.toString());
		assertThat(view.assistantId()).isEqualTo("ai-requirements-review");
		assertThat(view.status()).isEqualTo("FAILED");
		assertThat(view.createdAt()).isEqualTo(now);
		assertThat(view.completedAt()).isEqualTo(now.plusSeconds(3));
		assertThat(view.latencyMs()).isEqualTo(3000L);
		assertThat(view.errorKind()).isEqualTo("AssistantWorkerException");
		assertThat(view.errorSummary()).isEqualTo("model reply is not valid JSON");
		assertThat(view.resultSummary()).isEqualTo("The goal is vague.");
		assertThat(view.redactionCount()).isEqualTo(2);
		assertThat(view.evidenceUnverified()).isEqualTo(1);
		assertThat(view.definitionKeys()).isEqualTo("ai-requirements-review");
		assertThat(view.definitionVersions()).isEqualTo("1");
		assertThat(view.definitionSources()).isEqualTo("BUNDLED");
		assertThat(view.findings()).hasSize(2);

		AssistantRunReadService.FindingView first = view.findings().get(0);
		assertThat(first.findingId()).isEqualTo(issue.getId());
		assertThat(first.findingType()).isEqualTo("AMBIGUOUS");
		assertThat(first.kind()).isEqualTo("ISSUE");
		assertThat(first.severity()).isEqualTo("HIGH");
		assertThat(first.confidence()).isEqualTo(0.75);
		assertThat(first.text()).isEqualTo("Define 'fast'.");
		assertThat(first.state()).isEqualTo("ACTIVE");
		assertThat(first.annotationId()).isEqualTo(42L);

		AssistantRunReadService.FindingView second = view.findings().get(1);
		assertThat(second.kind()).isEqualTo("NOTE");
		assertThat(second.confidence()).isNull();
		assertThat(second.severity()).isNull();
		assertThat(second.annotationId()).isNull();
	}

	/**
	 * #639: a finding row says only which run saw it last, so what a run reported is read from the
	 * issues kept with it too.
	 */
	@Test
	void aCorpusRunStillListsTheFindingsALaterRunHasSeenSince() {
		UUID runId = UUID.randomUUID();
		AssistantRunEntity run = corpusRun(runId, "CORPUS_CANDIDATES");
		run.setAttributesJson("{\"locale\":\"en\"}");
		ReportedAnnotations.add(run, List.of(40L, 41L));
		ReportedAnnotations.add(run, List.of(41L, 42L));
		ReportedAnnotations.add(run, List.of());
		assertThat(ReportedAnnotations.of(run)).containsExactly(40L, 41L, 42L);
		assertThat(run.getAttributesJson()).contains("\"locale\":\"en\"");
		AssistantFindingEntity own = finding(runId, "corpus-finder:Goal:7:P-ab", "P");
		AssistantFindingEntity seenSince = new AssistantFindingEntity(UUID.randomUUID(),
				"corpus-finder:Goal:8:P-cd", "corpus-finder", "Goal", 8L, "P", "ACTIVE",
				UUID.randomUUID(), now.minusSeconds(60));
		when(findings.findByLastSeenRunIdOrderByCreatedAtAscIdAsc(runId.toString()))
				.thenReturn(List.of(own));
		when(findings.findByAppliedAnnotationIdIn(List.of(40L, 41L, 42L)))
				.thenReturn(List.of(own, seenSince));

		AssistantRunReadService.CorpusRun read = service.corpusRun(runId.toString()).orElseThrow();

		assertThat(read.run().findings()).extracting(f -> f.findingId())
				.as("each once, oldest first").containsExactly(seenSince.getId(), own.getId());
		assertThat(read.reported()).isEqualTo(3);
		assertThat(read.projectId()).isEqualTo(3L);
		assertThat(read.targetType()).isEqualTo("Project");
		assertThat(read.taskType()).isEqualTo("CORPUS_CANDIDATES");
	}

	/**
	 * #703: an issue can also have a finding from the AI review of one of its items, with the same
	 * text. It isn't something the corpus run found.
	 */
	@Test
	void aCorpusRunLeavesOutAFindingThatAnotherKindOfRunMadeOfItsIssue() {
		UUID runId = UUID.randomUUID();
		ReportedAnnotations.add(corpusRun(runId, "CORPUS_REVIEW"), List.of(40L));
		AssistantRunEntity earlier = corpusRun(UUID.randomUUID(), "CORPUS_REVIEW");
		AssistantRunEntity review = corpusRun(UUID.randomUUID(), "REQUIREMENTS_REVIEW");
		AssistantRunEntity edit = corpusRun(UUID.randomUUID(), null);
		AssistantFindingEntity own = finding(runId, "ai-corpus-relationships:Goal:7:C-ab", "C");
		AssistantFindingEntity older = finding(UUID.fromString(earlier.getId()),
				"ai-corpus-relationships:Goal:8:C-ab", "C");
		AssistantFindingEntity reviewed = finding(UUID.fromString(review.getId()),
				"ai-review-goal:Goal:7:issue:CONFLICT:ab", "CONFLICT");
		AssistantFindingEntity edited = finding(UUID.fromString(edit.getId()),
				"legacy-lexical:Goal:7:issue:X:ab", "X");
		when(findings.findByLastSeenRunIdOrderByCreatedAtAscIdAsc(runId.toString()))
				.thenReturn(List.of(own));
		when(findings.findByAppliedAnnotationIdIn(List.of(40L)))
				.thenReturn(List.of(own, older, reviewed, edited));
		when(runs.findAllById(anyIterable())).thenReturn(List.of(earlier, review, edit));

		assertThat(service.corpusRun(runId.toString()).orElseThrow().run().findings())
				.extracting(f -> f.findingId()).containsExactlyInAnyOrder(own.getId(), older.getId());
	}

	/** #705: broken attributes name their run; they don't read as a run that reported nothing. */
	@Test
	void aRunWithBrokenAttributesIsNamed() {
		AssistantRunEntity run = corpusRun(UUID.randomUUID(), "CORPUS_REVIEW");
		run.setAttributesJson("{\"reportedAnnotations\":[40,");
		String message = "Could not read the attributes of assistant run " + run.getId();

		assertThatThrownBy(() -> ReportedAnnotations.of(run)).isInstanceOf(IllegalStateException.class)
				.hasMessage(message).hasCauseInstanceOf(JacksonException.class);
		assertThatThrownBy(() -> ReportedAnnotations.add(run, List.of(41L)))
				.isInstanceOf(IllegalStateException.class).hasMessage(message);
		assertThat(run.getAttributesJson()).as("not overwritten")
				.isEqualTo("{\"reportedAnnotations\":[40,");
	}

	/** #639: only a corpus run is read by id here, and one from before #639 kept no issues. */
	@Test
	void onlyACorpusRunIsReadAsOne() {
		UUID review = UUID.randomUUID();
		corpusRun(review, "REQUIREMENTS_REVIEW");
		UUID edit = UUID.randomUUID();
		corpusRun(edit, null);
		UUID old = UUID.randomUUID();
		corpusRun(old, "CORPUS_REVIEW");
		UUID clean = UUID.randomUUID();
		ReportedAnnotations.add(corpusRun(clean, "CORPUS_REVIEW"), List.of());

		assertThat(service.corpusRun(review.toString())).isEmpty();
		assertThat(service.corpusRun(edit.toString())).isEmpty();
		assertThat(service.corpusRun("no-such-run")).isEmpty();
		assertThat(service.corpusRun(old.toString()).orElseThrow().reported()).isNull();
		assertThat(service.corpusRun(clean.toString()).orElseThrow().reported()).isZero();
	}

	private AssistantRunEntity corpusRun(UUID runId, String taskType) {
		AssistantRunEntity run = new AssistantRunEntity(runId, "x", "SUCCEEDED", now, now);
		run.setProjectId(3L);
		run.setTargetType("Project");
		run.setTargetId(3L);
		run.setTaskType(taskType);
		when(runs.findById(runId.toString())).thenReturn(Optional.of(run));
		return run;
	}

	/** #266: a corpus run's findings are on its participants, so all of them are listed. */
	@Test
	void aCorpusRunListsItsFindingsOnEveryParticipant() {
		UUID runId = UUID.randomUUID();
		AssistantRunEntity run = new AssistantRunEntity(runId, "corpus-finder", "COMPLETED", now,
				now);
		when(runs.findFirstByTargetTypeAndTargetIdAndTaskTypeOrderByCreatedAtDescIdDesc("Project",
				3L, "CORPUS_CANDIDATES")).thenReturn(Optional.of(run));
		AssistantFindingEntity onGoal = new AssistantFindingEntity(UUID.randomUUID(),
				"corpus-finder:Goal:7:POSSIBLE_OVERLAP-ab", "corpus-finder", "Goal", 7L,
				"POSSIBLE_OVERLAP", "ACTIVE", runId, now);
		AssistantFindingEntity onStory = new AssistantFindingEntity(UUID.randomUUID(),
				"corpus-finder:Story:2:POSSIBLE_OVERLAP-ab", "corpus-finder", "Story", 2L,
				"POSSIBLE_OVERLAP", "ACTIVE", runId, now);
		when(findings.findByLastSeenRunIdOrderByCreatedAtAscIdAsc(runId.toString()))
				.thenReturn(List.of(onGoal, onStory));

		AssistantRunReadService.RunView view = service
				.latestRun("Project", 3L, "CORPUS_CANDIDATES").orElseThrow();

		assertThat(view.findings()).extracting(f -> f.targetType() + ":" + f.targetId())
				.containsExactly("Goal:7", "Story:2");
	}

	/** #264: a view built the old way has no definition sources. */
	@Test
	void aViewWithoutSourcesReadsThemAsNull() {
		AssistantRunReadService.RunView view = new AssistantRunReadService.RunView("r", "a",
				"QUEUED", now, null, null, null, null, null, 0, List.of(), 0, null, null, 0);
		assertThat(view.definitionSources()).isNull();
	}

	@Test
	void kindOfAShortOrForeignKeyIsNull() {
		assertThat(AssistantRunReadService.kindOf("a:b:c")).isNull();
		assertThat(AssistantRunReadService.kindOf("ai:Goal:7:position:x")).isNull();
	}

	private AssistantFindingEntity finding(UUID runId, String key, String type) {
		return new AssistantFindingEntity(UUID.randomUUID(), key, "ai-requirements-review", "Goal",
				7L, type, "ACTIVE", runId, now);
	}
}
