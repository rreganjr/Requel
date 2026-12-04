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
package com.rreganjr.requel.service.dev;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportStore.CandidateSpec;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.docimport.DocumentImportService;

/**
 * #503, dev only: {@code POST /api/dev/import-fixture?projectName=P} creates a document import
 * session that is already {@code READY}, with canned candidates (two goals, an actor, a use case
 * with steps, a glossary term), so the review and apply can be tested end to end on a server with
 * AI off (the e2e run). Enabled by {@code requel.dev.import-fixture.enabled}, which the dev
 * profile sets.
 */
@ConditionalOnProperty(name = "requel.dev.import-fixture.enabled", havingValue = "true")
@RestController
@RequestMapping("/api/dev")
public class DevImportFixtureController {

	static final String DOCUMENT = """
			# Tool library

			Members borrow tools for up to two weeks. Every tool must come back on time.

			## Borrowing
			A member picks a tool from the shelf; the system records the loan and its due date.

			The librarian keeps the tools in good repair. A loan is a tool out with a member.
			""";

	private final DocumentImportStore store;
	private final ProjectRepository projectRepository;
	private final ObjectMapper objectMapper;

	public DevImportFixtureController(DocumentImportStore store,
			ProjectRepository projectRepository, ObjectMapper objectMapper) {
		this.store = store;
		this.projectRepository = projectRepository;
		this.objectMapper = objectMapper;
	}

	/** @return {@code {"sessionId": id}}, or 404 for an unknown project */
	@PostMapping("/import-fixture")
	@Transactional
	public ResponseEntity<Map<String, Object>> createFixture(@RequestParam String projectName,
			@RequestParam(required = false, defaultValue = "Tool library") String title) {
		Project project;
		try {
			project = projectRepository.findProjectByName(projectName);
		} catch (NoSuchProjectException e) {
			return ResponseEntity.notFound().build();
		}
		DocumentImportSession session = store.create(project.getId(), title, "library.md",
				DocumentImportService.TEXT_MARKDOWN, DOCUMENT, null);
		List<CandidateSpec> specs = new ArrayList<>();
		specs.add(spec(project, "Goal", payload("Loans end on time", "Every tool comes back on time."),
				"Every tool must come back on time."));
		specs.add(spec(project, "Goal", payload("Tools stay in good repair",
				"The librarian keeps the tools in good repair."),
				"The librarian keeps the tools in good repair."));
		specs.add(spec(project, "Actor", payload("Member", "A person who borrows tools."),
				"Members borrow tools for up to two weeks."));
		Map<String, Object> useCase = payload("Borrow a tool", "A member borrows a tool.");
		useCase.put("primaryActor", "Member");
		useCase.put("steps", List.of(Map.of("name", "picks a tool from the shelf", "actorRole",
				"PRIMARY_ACTOR"), Map.of("name", "records the loan and its due date", "actorRole",
				"SYSTEM")));
		useCase.put("actors", List.of());
		useCase.put("goals", List.of("Loans end on time"));
		specs.add(spec(project, "UseCase", useCase, "A member picks a tool from the shelf; the"
				+ " system records the loan and its due date."));
		specs.add(spec(project, "GlossaryTerm", payload("Loan", "A tool out with a member."),
				"A loan is a tool out with a member."));
		store.ready(session.getId(), specs, json(List.of("This is a fixture, not a real extraction.")));
		return ResponseEntity.ok(Map.of("sessionId", session.getId()));
	}

	private CandidateSpec spec(Project project, String type, Map<String, Object> payload,
			String excerpt) {
		String name = (String) payload.get("name");
		ProjectOrDomainEntity match = DocumentImportService.byName(project, type, name);
		return new CandidateSpec(type, json(payload), DocumentImportTarget.fragment(type, name),
				excerpt, match == null ? null : match.getId());
	}

	private static Map<String, Object> payload(String name, String text) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("name", name);
		payload.put("text", text);
		return payload;
	}

	private String json(Object value) {
		try {
			return objectMapper.writeValueAsString(value);
		} catch (JsonProcessingException e) {
			throw new IllegalStateException(e);
		}
	}
}
