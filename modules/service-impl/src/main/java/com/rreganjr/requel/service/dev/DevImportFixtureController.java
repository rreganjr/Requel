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
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.docimport.DocumentImportService;

/**
 * #503, dev only: {@code POST /api/dev/import-fixture?projectName=P} creates a document import
 * session that is already {@code READY}, with canned candidates (two goals, an actor, a use case
 * with steps, a glossary term), so the review and apply can be tested end to end on a server with
 * AI off (the e2e run). {@code mode=PROPOSE} (#511) makes a session drafted from an idea instead:
 * an actor and a goal that quote the idea, and a story and a glossary term the model "inferred",
 * each with its assumption. {@code mode=MODEL} (#587) proposes a C4 model of the project's
 * requirements: the system (named for the project), a web application and a database in it, an
 * external email system, and relationships from the project's first actor (citing its first use
 * case) and between the containers, with one invented technology. Enabled by
 * {@code requel.dev.import-fixture.enabled}, which the dev profile sets.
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

	static final String IDEA = "A tool library for our neighborhood: members borrow tools and"
			+ " bring them back on time.";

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
			@RequestParam(required = false, defaultValue = "Tool library") String title,
			@RequestParam(required = false) String mode) {
		Project project;
		try {
			project = projectRepository.findProjectByName(projectName);
		} catch (NoSuchProjectException e) {
			return ResponseEntity.notFound().build();
		}
		if (DocumentImportService.modeOf(mode) == ImportMode.PROPOSE) {
			return ResponseEntity.ok(Map.of("sessionId", proposal(project, title)));
		}
		if (DocumentImportService.modeOf(mode) == ImportMode.MODEL) {
			return ResponseEntity.ok(Map.of("sessionId", model(project,
					"Tool library".equals(title) ? DocumentImportService.DEFAULT_MODEL_TITLE : title)));
		}
		DocumentImportSession session = store.create(project.getId(), ImportMode.EXTRACT, title,
				"library.md",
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

	/** #511: a READY session drafted from {@link #IDEA}; returns its id. */
	private Long proposal(Project project, String title) {
		DocumentImportSession session = store.create(project.getId(), ImportMode.PROPOSE, title,
				null, DocumentImportService.TEXT_PLAIN, IDEA, null);
		List<CandidateSpec> specs = new ArrayList<>();
		specs.add(spec(project, "Actor", payload("Member", "A neighbor who borrows tools."),
				"members borrow tools"));
		specs.add(spec(project, "Goal", payload("Loans end on time",
				"Every borrowed tool comes back on time."), "bring them back on time"));
		Map<String, Object> story = payload("Reserve a tool ahead",
				"A member reserves a tool for the weekend so it is on the shelf when they come.");
		story.put("storyType", "Success");
		story.put("primaryActor", "Member");
		story.put("actors", List.of());
		story.put("goals", List.of("Loans end on time"));
		specs.add(spec(project, "Story", story, "", "Members plan weekend projects, so they want"
				+ " a tool held for them before they pick it up."));
		specs.add(spec(project, "GlossaryTerm", payload("Loan", "A tool out with a member."), "",
				"The library tracks each borrowed tool as a loan with a due date."));
		store.ready(session.getId(), specs, json(List.of("This is a fixture, not a real proposal.")));
		return session.getId();
	}

	/** #587: a READY model proposal for the project's requirements; returns its id. */
	private Long model(Project project, String title) {
		DocumentImportSession session = store.create(project.getId(), ImportMode.MODEL, title,
				null, DocumentImportService.TEXT_MARKDOWN,
				com.rreganjr.requel.service.docimport.RequirementsDigest.render(project,
						java.util.Set.of()), null);
		String systemName = project.getName();
		com.rreganjr.requel.project.Actor actor = project.getActors().stream()
				.min(java.util.Comparator.comparing(a -> a.getName().toLowerCase(java.util.Locale.ROOT)))
				.orElse(null);
		com.rreganjr.requel.project.UseCase useCase = project.getUseCases().stream()
				.min(java.util.Comparator.comparing(u -> u.getName().toLowerCase(java.util.Locale.ROOT)))
				.orElse(null);
		List<String> cited = new ArrayList<>();
		if (useCase != null && useCase.getEntityKey() != null) {
			cited.add(useCase.getEntityKey());
		}
		List<CandidateSpec> specs = new ArrayList<>();
		specs.add(modelSpec(project, element(systemName, "The system the requirements describe.",
				"SYSTEM", null, null, false), "The requirements describe one system to build.", cited,
				List.of()));
		specs.add(modelSpec(project, element("Web application", "The screens people work in.",
				"CONTAINER", systemName, "Angular", false),
				"People carry out the use cases through screens.", cited, List.of("technology")));
		specs.add(modelSpec(project, element("Database", "Keeps what the system records.",
				"CONTAINER", systemName, null, false),
				"What people enter has to outlast a session.", cited, List.of("element")));
		specs.add(modelSpec(project, element("Email", "Delivers notifications.", "SYSTEM", null,
				null, true), "Fixture: an outside system the system sends to.", List.of(),
				List.of("element")));
		if (actor != null) {
			specs.add(modelSpec(project, relationship(actor.getName(), "Actor", "Web application",
					"Uses", "HTTPS", useCase == null ? List.of() : List.of(useCase.getName())),
					"The actor carries out the use case in the web application.", cited, List.of()));
		}
		specs.add(modelSpec(project, relationship("Web application", "SolutionElement", "Database",
				"Reads and writes", "JDBC", List.of()), "The screens show and save what is kept.",
				cited, List.of("element")));
		store.ready(session.getId(), specs, json(List.of("This is a fixture, not a real proposal.")));
		return session.getId();
	}

	private static Map<String, Object> element(String name, String text, String kind,
			String parent, String technology, boolean external) {
		Map<String, Object> payload = payload(name, text);
		payload.put("kind", kind);
		payload.put("parent", parent);
		payload.put("technology", technology);
		payload.put("external", external);
		return payload;
	}

	private static Map<String, Object> relationship(String from, String fromType, String to,
			String text, String technology, List<String> useCases) {
		Map<String, Object> payload = payload(from + " → " + to, text);
		payload.put("from", Map.of("type", fromType, "name", from));
		payload.put("to", Map.of("type", "SolutionElement", "name", to));
		payload.put("technology", technology);
		payload.put("useCases", useCases);
		return payload;
	}

	private CandidateSpec modelSpec(Project project, Map<String, Object> payload, String reason,
			List<String> sources, List<String> invented) {
		payload.put("reason", reason);
		payload.put("sources", sources);
		payload.put("invented", invented);
		String type = payload.containsKey("from") ? "ModelRelationship" : "SolutionElement";
		return spec(project, type, payload, "");
	}

	private CandidateSpec spec(Project project, String type, Map<String, Object> payload,
			String excerpt) {
		return spec(project, type, payload, excerpt, null);
	}

	private CandidateSpec spec(Project project, String type, Map<String, Object> payload,
			String excerpt, String assumption) {
		String name = (String) payload.get("name");
		ProjectOrDomainEntity match = DocumentImportService.byName(project, type, name);
		return new CandidateSpec(type, json(payload), DocumentImportTarget.fragment(type, name),
				excerpt, match == null ? null : match.getId(), assumption);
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
