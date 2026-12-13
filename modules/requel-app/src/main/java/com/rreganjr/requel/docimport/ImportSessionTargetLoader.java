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

import java.util.Optional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.AssistantTargetLoader;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.docimport.DocumentImportService;

/**
 * #503: loads a document import's extraction target: the session's text and the names its
 * project already has, read in the run's analyze transaction.
 */
@Component
public class ImportSessionTargetLoader implements AssistantTargetLoader {

	private final DocumentImportStore store;
	private final ProjectRepository projectRepository;

	@Value("${requel.import.max-chunk-chars:24000}")
	private int maxChunkChars = 24_000;

	public ImportSessionTargetLoader(DocumentImportStore store,
			ProjectRepository projectRepository) {
		this.store = store;
		this.projectRepository = projectRepository;
	}

	@Override
	public boolean supports(EntityRef targetRef) {
		return targetRef != null && targetRef.entityId() != null
				&& DocumentImportTarget.TARGET_TYPE.equals(targetRef.entityType());
	}

	@Override
	public Optional<Object> loadTarget(EntityRef targetRef) {
		Optional<DocumentImportSession> session = store.find(targetRef.entityId());
		if (session.isEmpty()) {
			return Optional.empty();
		}
		Project project;
		try {
			project = projectRepository.findById(Project.class, session.get().getProjectId());
		} catch (RuntimeException e) {
			return Optional.empty();
		}
		if (project == null) {
			return Optional.empty();
		}
		DocumentImportSession s = session.get();
		return Optional.of(new DocumentImportTarget(s.getId(), s.getProjectId(),
				s.getSourceTitle(), s.getText(), DocumentImportService.existingNames(project,
						s.getMode()),
				maxChunkChars));
	}
}
