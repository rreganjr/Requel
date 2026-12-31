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
package com.rreganjr.requel.service.api.dto;

import java.time.Instant;
import java.util.List;

/**
 * Issue #639: one consistency review run and what became of the issues it reported. The findings
 * have a row for each item they involve; here each issue is once, with all of its items.
 *
 * @param set PROJECT, GOAL or USE_CASE
 * @param root what was reviewed; its name is null when it has since been deleted
 * @param mode CANDIDATES (a wording scan) or ANALYSIS (an AI review)
 * @param status QUEUED, RUNNING, SUCCEEDED, FAILED, SKIPPED or CANCELLED
 * @param summary the run's own summary of what it did
 * @param reason why the run failed, was skipped or was cancelled, or what part of it failed
 * @param partial whether the run finished with part of it failed
 * @param tooLarge whether the run failed because the set is over the AI input limit
 * @param issuesFound how many issues the run reported, those deleted since included; null when it
 *        didn't keep them, as a run from before #639 didn't
 * @param openIssues how many of {@code issues} are open
 * @param issues the issues that still exist: open ones first, then by severity
 */
public record CorpusRunDto(String runId, String set, EntityReferenceDto root, String mode,
		String status, Instant createdAt, Instant completedAt, String summary, String reason,
		boolean partial, boolean tooLarge, Integer issuesFound, int openIssues, List<Issue> issues) {

	/**
	 * One issue, as it is now.
	 *
	 * @param stale whether an item has changed since, so that it may no longer apply (#270)
	 * @param items the items it involves; one that has been deleted has no name
	 */
	public record Issue(Long id, String findingType, String severity, String text,
			boolean mustBeResolved, boolean resolved, boolean stale, List<EntityReferenceDto> items) {
	}
}
