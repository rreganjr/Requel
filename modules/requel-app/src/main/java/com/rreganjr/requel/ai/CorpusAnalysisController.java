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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.service.api.dto.AiReviewAvailabilityDto;
import com.rreganjr.requel.service.api.dto.AiReviewDto;
import com.rreganjr.requel.service.api.dto.CorpusRunDto;
import com.rreganjr.requel.service.api.dto.CorpusRunRequestDto;
import com.rreganjr.requel.service.api.dto.CorpusScopeDto;
import com.rreganjr.requel.service.api.dto.ErrorResponse;

/**
 * Issue #266: explicit corpus runs. {@code POST /api/ai/corpus?projectId=&set=&rootId=&mode=}
 * dispatches one and returns 202; {@code GET} with the same parameters reads the latest run (204
 * when there is none). {@code set} is PROJECT (default), GOAL or USE_CASE, the latter two with
 * {@code rootId}, an id or a key; {@code mode} is CANDIDATES ("Scan wording", no AI) or ANALYSIS
 * ("Review with AI").
 *
 * <p>#639, for the Consistency review page: {@code POST} also returns the id of the run it queued,
 * {@code GET /scope} previews what a run would compare, and {@code GET /runs/{runId}} and
 * {@code GET /runs/latest} read a run with its findings grouped by issue.
 */
@RestController
@RequestMapping("/api/ai/corpus")
public class CorpusAnalysisController {

	private final CorpusAnalysisService service;

	@Autowired
	public CorpusAnalysisController(CorpusAnalysisService service) {
		this.service = service;
	}

	@PostMapping
	public ResponseEntity<CorpusRunRequestDto> request(@RequestParam Long projectId,
			@RequestParam(defaultValue = "PROJECT") String set,
			@RequestParam(required = false) String rootId,
			@RequestParam(defaultValue = "CANDIDATES") String mode) {
		try {
			return ResponseEntity.accepted().body(
					new CorpusRunRequestDto(service.request(projectId, set, rootId, mode)));
		} catch (NoSuchEntityException e) {
			return ResponseEntity.notFound().build();
		}
	}

	/**
	 * Issue #486: {@code GET /api/ai/corpus/availability?projectId=} - whether an AI review of the
	 * project can run, and why not. #639: {@code set} asks about one kind of set.
	 */
	@GetMapping("/availability")
	public ResponseEntity<AiReviewAvailabilityDto> availability(@RequestParam Long projectId,
			@RequestParam(required = false) String set) {
		try {
			return ResponseEntity.ok(service.availability(projectId, set));
		} catch (NoSuchEntityException e) {
			return ResponseEntity.notFound().build();
		}
	}

	/** Issue #639: the items a run over the set would compare, by type. */
	@GetMapping("/scope")
	public ResponseEntity<CorpusScopeDto> scope(@RequestParam Long projectId,
			@RequestParam(defaultValue = "PROJECT") String set,
			@RequestParam(required = false) String rootId) {
		try {
			return ResponseEntity.ok(service.scope(projectId, set, rootId));
		} catch (NoSuchEntityException e) {
			return ResponseEntity.notFound().build();
		}
	}

	/** Issue #639: one run of the project, whatever has run since; 404 when it has no such run. */
	@GetMapping("/runs/{runId}")
	public ResponseEntity<CorpusRunDto> run(@PathVariable String runId, @RequestParam Long projectId) {
		try {
			return ResponseEntity.ok(service.run(projectId, runId));
		} catch (NoSuchEntityException e) {
			return ResponseEntity.notFound().build();
		}
	}

	/** Issue #639: the latest run over the set, as {@link #run} has it; 204 when there is none. */
	@GetMapping("/runs/latest")
	public ResponseEntity<CorpusRunDto> latestResults(@RequestParam Long projectId,
			@RequestParam(defaultValue = "PROJECT") String set,
			@RequestParam(required = false) String rootId,
			@RequestParam(defaultValue = "CANDIDATES") String mode) {
		try {
			return service.latestResults(projectId, set, rootId, mode).map(ResponseEntity::ok)
					.orElseGet(() -> ResponseEntity.noContent().build());
		} catch (NoSuchEntityException e) {
			return ResponseEntity.notFound().build();
		}
	}

	@GetMapping
	public ResponseEntity<AiReviewDto> latest(@RequestParam Long projectId,
			@RequestParam(defaultValue = "PROJECT") String set,
			@RequestParam(required = false) String rootId,
			@RequestParam(defaultValue = "CANDIDATES") String mode) {
		try {
			return service.latest(projectId, set, rootId, mode).map(AiReviewDtos::of)
					.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
		} catch (NoSuchEntityException e) {
			return ResponseEntity.notFound().build();
		}
	}

	@ExceptionHandler(AuthorizationException.class)
	public ResponseEntity<ErrorResponse> forbidden(AuthorizationException e) {
		return ResponseEntity.status(HttpStatus.FORBIDDEN)
				.body(ErrorResponse.of("FORBIDDEN", e.getMessage()));
	}

	/** #486: an AI review that can't run is a 409 naming why, as an AI review's is. */
	@ExceptionHandler(AiReviewUnavailableException.class)
	public ResponseEntity<ErrorResponse> unavailable(AiReviewUnavailableException e) {
		return ResponseEntity.status(HttpStatus.CONFLICT)
				.body(ErrorResponse.of(AiReviewUnavailableException.CODE, e.getMessage()));
	}

	@ExceptionHandler(IllegalArgumentException.class)
	public ResponseEntity<ErrorResponse> badRequest(IllegalArgumentException e) {
		return ResponseEntity.badRequest().body(ErrorResponse.of("BAD_REQUEST", e.getMessage()));
	}
}
