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

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issue #355: read a target's latest run of one task type with the findings it reported, for the
 * review read ({@code GET /api/ai/reviews}) and the evaluation script built on it. Read-only.
 */
@Component
public class AssistantRunReadService {

	/** What the task types of the corpus runs (#266) start with. */
	private static final String CORPUS_TASK = "CORPUS";

	private final AssistantRunRepository runRepository;
	private final AssistantFindingRepository findingRepository;

	@Autowired
	public AssistantRunReadService(AssistantRunRepository runRepository,
			AssistantFindingRepository findingRepository) {
		this.runRepository = Objects.requireNonNull(runRepository, "runRepository");
		this.findingRepository = Objects.requireNonNull(findingRepository, "findingRepository");
	}

	/**
	 * The newest run of {@code taskType} on the target, with every finding that run reported on
	 * it (new or seen again), or empty when the target has no such run.
	 */
	@Transactional(readOnly = true)
	public Optional<RunView> latestRun(String targetType, Long targetId, String taskType) {
		Objects.requireNonNull(targetType, "targetType");
		Objects.requireNonNull(targetId, "targetId");
		Objects.requireNonNull(taskType, "taskType");
		return runRepository
				.findFirstByTargetTypeAndTargetIdAndTaskTypeOrderByCreatedAtDescIdDesc(targetType,
						targetId, taskType)
				.map(run -> toView(run, targetType, targetId, taskType.startsWith(CORPUS_TASK)));
	}

	/**
	 * Issue #639: one corpus run by its id, with what it covered, or empty when there is no such
	 * run. The caller checks the project.
	 */
	@Transactional(readOnly = true)
	public Optional<CorpusRun> corpusRun(String runId) {
		Objects.requireNonNull(runId, "runId");
		return runRepository.findById(runId)
				.filter(run -> run.getTaskType() != null && run.getTaskType().startsWith(CORPUS_TASK))
				.map(run -> new CorpusRun(run.getProjectId(), run.getTargetType(), run.getTargetId(),
						run.getTaskType(), toView(run, run.getTargetType(), run.getTargetId(), true),
						ReportedAnnotations.kept(run) ? ReportedAnnotations.of(run).size() : null));
	}

	/**
	 * Every finding a corpus run reported: those it saw last, and (#639) those a later run has seen
	 * since, by the issues kept with the run. An issue can also have a finding from something else,
	 * such as the AI review of one of its items. That one isn't this run's (#703).
	 */
	private List<AssistantFindingEntity> corpusFindings(AssistantRunEntity run) {
		Map<String, AssistantFindingEntity> rows = new LinkedHashMap<>();
		for (AssistantFindingEntity row : findingRepository
				.findByLastSeenRunIdOrderByCreatedAtAscIdAsc(run.getId())) {
			rows.put(row.getId(), row);
		}
		List<Long> reported = ReportedAnnotations.of(run);
		if (!reported.isEmpty()) {
			List<AssistantFindingEntity> others = findingRepository.findByAppliedAnnotationIdIn(reported)
					.stream().filter(row -> !rows.containsKey(row.getId())).toList();
			Map<String, String> taskTypes = taskTypes(others);
			for (AssistantFindingEntity row : others) {
				if (Objects.equals(run.getTaskType(),
						taskTypes.getOrDefault(row.getCreatedRunId(), run.getTaskType()))) {
					rows.put(row.getId(), row);
				}
			}
		}
		List<AssistantFindingEntity> findings = new ArrayList<>(rows.values());
		findings.sort(Comparator.comparing(AssistantFindingEntity::getCreatedAt));
		return findings;
	}

	/** The task type of the run that raised each finding, "" for none; without the runs that are gone. */
	private Map<String, String> taskTypes(List<AssistantFindingEntity> findings) {
		Map<String, String> types = new HashMap<>();
		Set<String> ids = findings.stream().map(AssistantFindingEntity::getCreatedRunId)
				.collect(Collectors.toSet());
		for (AssistantRunEntity run : runRepository.findAllById(ids)) {
			types.put(run.getId(), Objects.requireNonNullElse(run.getTaskType(), ""));
		}
		return types;
	}

	/**
	 * @param anyTarget #266: a corpus run's findings are on its participants, not its root, so
	 *        every finding the run reported is listed
	 */
	private RunView toView(AssistantRunEntity run, String targetType, Long targetId,
			boolean anyTarget) {
		List<FindingView> findings = new ArrayList<FindingView>();
		List<AssistantFindingEntity> rows = anyTarget ? corpusFindings(run)
				: findingRepository.findByLastSeenRunIdAndTargetTypeAndTargetIdOrderByCreatedAtAscIdAsc(
						run.getId(), targetType, targetId);
		for (AssistantFindingEntity finding : rows) {
			findings.add(new FindingView(finding.getId(), finding.getFindingType(),
					kindOf(finding.getIdempotencyKey()), finding.getSeverity(),
					confidence(finding.getConfidence()), finding.getSummary(), finding.getState(),
					finding.getAppliedAnnotationId(), finding.getTargetType(),
					finding.getTargetId()));
		}
		return new RunView(run.getId(), run.getAssistantId(), run.getStatus(), run.getCreatedAt(),
				run.getCompletedAt(), run.getLatencyMs(),
				run.getErrorKind(), run.getErrorSummary(), run.getResultSummary(),
				run.getRedactionCount(), List.copyOf(findings), run.getEvidenceUnverified(),
				run.getTemplateId(), run.getTemplateVersion(), run.getVocabularyMisses(),
				run.getTemplateSource());
	}

	/**
	 * The annotation kind from an action key. AI review keys read
	 * {@code assistant:Type:id:issue|note:findingType:hash}; anything else has no kind.
	 */
	static String kindOf(String idempotencyKey) {
		if (idempotencyKey == null) {
			return null;
		}
		String[] parts = idempotencyKey.split(":", 5);
		if (parts.length < 4) {
			return null;
		}
		return switch (parts[3]) {
			case "issue" -> "ISSUE";
			case "note" -> "NOTE";
			default -> null;
		};
	}

	private static Double confidence(BigDecimal value) {
		return value == null ? null : value.doubleValue();
	}

	/**
	 * A run and what it reported. (No provider or model: the run row's columns are never filled;
	 * the provider and model are on the run's usage rows.) #260 adds how many findings cited
	 * evidence not in the entity text, and the definitions the run used.
	 */
	public record RunView(String runId, String assistantId, String status, Instant createdAt,
			Instant completedAt, Long latencyMs, String errorKind,
			String errorSummary, String resultSummary, int redactionCount,
			List<FindingView> findings, int evidenceUnverified, String definitionKeys,
			String definitionVersions, int vocabularyMisses, String definitionSources) {

		/** Without the definition sources (callers before #264). */
		public RunView(String runId, String assistantId, String status, Instant createdAt,
				Instant completedAt, Long latencyMs, String errorKind, String errorSummary,
				String resultSummary, int redactionCount, List<FindingView> findings,
				int evidenceUnverified, String definitionKeys, String definitionVersions,
				int vocabularyMisses) {
			this(runId, assistantId, status, createdAt, completedAt, latencyMs, errorKind,
					errorSummary, resultSummary, redactionCount, findings, evidenceUnverified,
					definitionKeys, definitionVersions, vocabularyMisses, null);
		}
	}

	/**
	 * Issue #639: a corpus run and what it covered.
	 *
	 * @param targetType {@code Project}, {@code Goal} or {@code UseCase}, the root of its set
	 * @param reported how many issues it reported, whatever became of them; null for a run that
	 *        didn't keep them: one that applied no result, or one from before #639
	 */
	public record CorpusRun(Long projectId, String targetType, Long targetId, String taskType,
			RunView run, Integer reported) {
	}

	/** One finding a run reported. {@code text} is the issue or note text, up to 500 characters. */
	public record FindingView(String findingId, String findingType, String kind, String severity,
			Double confidence, String text, String state, Long annotationId, String targetType,
			Long targetId) {
	}
}
