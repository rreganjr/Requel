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
package com.rreganjr.requel.docimport;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.assistant.ai.DocumentExtractionAssistant;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.AppliedAssistantResult;
import com.rreganjr.requel.assistant.core.TargetResultHandler;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportStore.CandidateSpec;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.docimport.DocumentImportService;

/**
 * #503: writes an extraction's candidates to its import session, in the run's apply phase:
 * each matched by name to the project's entity of its type, if it has one, and the session made
 * {@code READY}. A result with no candidates list (the extraction was skipped) fails the session
 * with the run's summary.
 */
@Component
public class ImportCandidateApplicator implements TargetResultHandler {

	private static final Logger log = LoggerFactory.getLogger(ImportCandidateApplicator.class);

	private final DocumentImportStore store;
	private final ProjectRepository projectRepository;
	private final DocumentImportService service;
	private final ObjectMapper objectMapper;

	public ImportCandidateApplicator(DocumentImportStore store,
			ProjectRepository projectRepository, DocumentImportService service,
			ObjectMapper objectMapper) {
		this.store = store;
		this.projectRepository = projectRepository;
		this.service = service;
		this.objectMapper = objectMapper;
	}

	@Override
	public boolean handles(EntityRef dispatchTarget) {
		return DocumentImportTarget.TARGET_TYPE.equals(dispatchTarget.entityType());
	}

	@Override
	@SuppressWarnings("unchecked")
	public AppliedAssistantResult apply(AssistantContext context, AssistantResult result,
			EntityRef dispatchTarget) {
		Long sessionId = dispatchTarget.entityId();
		DocumentImportSession session = store.find(sessionId).orElse(null);
		if (session == null || session.getStatus() != DocumentImportStatus.EXTRACTING) {
			// discarded while it ran, or already done
			return new AppliedAssistantResult(0, List.of());
		}
		Object candidates = result.metadata().get(DocumentExtractionAssistant.CANDIDATES);
		if (!(candidates instanceof List<?> list)) {
			store.fail(sessionId, result.summary() == null ? "The extraction returned nothing."
					: result.summary());
			service.publish(sessionId);
			return new AppliedAssistantResult(0, List.of());
		}
		Project project = projectRepository.findById(Project.class, session.getProjectId());
		List<CandidateSpec> specs = new ArrayList<>();
		for (Object item : list) {
			if (!(item instanceof Map<?, ?> raw)) {
				continue;
			}
			Map<String, Object> candidate = (Map<String, Object>) raw;
			String type = (String) candidate.get("type");
			String name = (String) candidate.get("name");
			ProjectOrDomainEntity match = DocumentImportService.byName(project, type, name);
			specs.add(new CandidateSpec(type, json(candidate.get("payload")),
					(String) candidate.get("fragment"), (String) candidate.get("sourceExcerpt"),
					match == null ? null : match.getId(), (String) candidate.get("assumption")));
		}
		Object warnings = result.metadata().get(DocumentExtractionAssistant.WARNINGS);
		store.ready(sessionId, specs, warnings instanceof List<?> w && !w.isEmpty() ? json(w)
				: null);
		service.publish(sessionId);
		log.debug("Import session {}: {} candidates", sessionId, specs.size());
		return new AppliedAssistantResult(specs.size(), List.of());
	}

	private String json(Object value) {
		try {
			return objectMapper.writeValueAsString(value);
		} catch (JsonProcessingException e) {
			throw new IllegalStateException("Candidate is not JSON: " + e.getOriginalMessage(), e);
		}
	}
}
