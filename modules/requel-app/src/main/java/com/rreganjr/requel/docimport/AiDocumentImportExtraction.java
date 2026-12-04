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

import java.util.List;
import java.util.Optional;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.assistant.ai.AiProperties;
import com.rreganjr.requel.assistant.ai.AiProviderLocality;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.SimpleAssistantRegistry;
import com.rreganjr.requel.assistant.core.definition.AssistantDefinition;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunReadService;
import com.rreganjr.requel.command.AnalysisRequestDispatcher;
import com.rreganjr.requel.project.DataHandlingSettings;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectAssistantSettingsStore;
import com.rreganjr.requel.service.docimport.DocumentImportExtraction;

/**
 * #503: runs a document import's extraction on the assistant run worker, as an
 * {@code REQUIREMENTS_EXTRACT} run on the import session.
 */
@Component
public class AiDocumentImportExtraction implements DocumentImportExtraction {

	static final String AI_OFF = "AI is off on this server, so documents can't be imported.";
	static final String NOT_ALLOWLISTED = "This project is not on the server's AI allowlist, so"
			+ " documents can't be imported into it.";
	static final String SWITCHED_OFF = "Document import is switched off: no requirements"
			+ " extraction definition is enabled for this project.";
	static final String NO_EGRESS = "This project doesn't allow sending its text to an external AI"
			+ " provider, so documents can't be imported into it.";

	private final AnalysisRequestDispatcher dispatcher;
	private final AssistantRunReadService runReadService;
	private final ObjectProvider<AiProperties> aiProperties;
	private final ObjectProvider<AiProviderLocality> locality;
	private final ObjectProvider<SimpleAssistantRegistry> registry;
	private final ObjectProvider<ProjectAssistantSettingsStore> settingsStore;

	public AiDocumentImportExtraction(AnalysisRequestDispatcher dispatcher,
			AssistantRunReadService runReadService, ObjectProvider<AiProperties> aiProperties,
			ObjectProvider<AiProviderLocality> locality,
			ObjectProvider<SimpleAssistantRegistry> registry,
			ObjectProvider<ProjectAssistantSettingsStore> settingsStore) {
		this.dispatcher = dispatcher;
		this.runReadService = runReadService;
		this.aiProperties = aiProperties;
		this.locality = locality;
		this.registry = registry;
		this.settingsStore = settingsStore;
	}

	@Override
	public String unavailableReason(Project project) {
		AiProperties properties = aiProperties.getIfAvailable();
		if (properties == null || !properties.isEnabled()) {
			return AI_OFF;
		}
		List<String> allowlist = properties.getProjectAllowlist();
		if (allowlist != null && !allowlist.isEmpty()
				&& !allowlist.contains(String.valueOf(project.getId()))) {
			return NOT_ALLOWLISTED;
		}
		SimpleAssistantRegistry assistants = registry.getIfAvailable();
		if (assistants == null || !assistants.anyExtraction(project.getId())) {
			return SWITCHED_OFF;
		}
		AiProviderLocality where = locality.getIfAvailable(
				() -> AiProviderLocality.classify(properties.getProvider(), null));
		if (where == AiProviderLocality.REMOTE && !DataHandlingSettings
				.forProject(project.getId(), settingsStore.getIfAvailable())
				.externalProviderAllowed()) {
			return NO_EGRESS;
		}
		return null;
	}

	@Override
	public String start(DocumentImportSession session, User user) {
		return dispatcher.dispatchTo(EntityRef.of(DocumentImportTarget.TARGET_TYPE,
				session.getId()), session.getProjectId(), user,
				AssistantDefinition.REQUIREMENTS_EXTRACT);
	}

	@Override
	public Optional<RunState> runState(Long sessionId) {
		return runReadService.latestRun(DocumentImportTarget.TARGET_TYPE, sessionId,
				AssistantDefinition.REQUIREMENTS_EXTRACT)
				.map(run -> new RunState(run.status(), run.errorSummary() != null
						? run.errorSummary() : run.resultSummary()));
	}
}
