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
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectAssistantSettingsStore;
import com.rreganjr.requel.service.docimport.DocumentImportExtraction;

/**
 * #503: runs a document import's extraction on the assistant run worker, as an
 * {@code REQUIREMENTS_EXTRACT} run on the import session; #511 a PROPOSE session runs
 * {@code REQUIREMENTS_PROPOSE} instead.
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
	static final String IDEA_AI_OFF = "AI is off on this server, so requirements can't be drafted"
			+ " from an idea.";
	static final String IDEA_NOT_ALLOWLISTED = "This project is not on the server's AI allowlist,"
			+ " so requirements can't be drafted from an idea in it.";
	static final String NEW_NOT_ALLOWLISTED = "The server's AI allowlist names the projects AI"
			+ " may run in, so a new project can't start from an idea or a document.";
	static final String IDEA_SWITCHED_OFF = "Drafting from an idea is switched off: no"
			+ " requirements proposal definition is enabled for this project.";
	static final String IDEA_NO_EGRESS = "This project doesn't allow sending its text to an"
			+ " external AI provider, so requirements can't be drafted from an idea in it.";
	static final String MODEL_AI_OFF = "AI is off on this server, so a model can't be proposed.";
	static final String MODEL_NOT_ALLOWLISTED = "This project is not on the server's AI"
			+ " allowlist, so a model can't be proposed in it.";
	static final String MODEL_SWITCHED_OFF = "Proposing a model is switched off: no model"
			+ " proposal definition is enabled for this project.";
	static final String MODEL_NO_EGRESS = "This project doesn't allow sending its text to an"
			+ " external AI provider, so a model can't be proposed in it.";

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
	public String unavailableReason(Project project, ImportMode mode) {
		boolean propose = mode == ImportMode.PROPOSE;
		boolean model = mode == ImportMode.MODEL;
		AiProperties properties = aiProperties.getIfAvailable();
		if (properties == null || !properties.isEnabled()) {
			return model ? MODEL_AI_OFF : propose ? IDEA_AI_OFF : AI_OFF;
		}
		Long projectId = project == null ? null : project.getId();
		List<String> allowlist = properties.getProjectAllowlist();
		if (allowlist != null && !allowlist.isEmpty()
				&& (projectId == null || !allowlist.contains(String.valueOf(projectId)))) {
			// a project not created yet can't be on the allowlist
			return projectId == null ? NEW_NOT_ALLOWLISTED
					: model ? MODEL_NOT_ALLOWLISTED : propose ? IDEA_NOT_ALLOWLISTED : NOT_ALLOWLISTED;
		}
		SimpleAssistantRegistry assistants = registry.getIfAvailable();
		if (assistants == null || !assistants.anyEnabled(projectId, taskType(mode))) {
			return model ? MODEL_SWITCHED_OFF : propose ? IDEA_SWITCHED_OFF : SWITCHED_OFF;
		}
		AiProviderLocality where = locality.getIfAvailable(
				() -> AiProviderLocality.classify(properties.getProvider(), null));
		if (where == AiProviderLocality.REMOTE && !DataHandlingSettings
				.forProject(projectId, settingsStore.getIfAvailable())
				.externalProviderAllowed()) {
			return model ? MODEL_NO_EGRESS : propose ? IDEA_NO_EGRESS : NO_EGRESS;
		}
		return null;
	}

	@Override
	public String start(DocumentImportSession session, User user) {
		return dispatcher.dispatchTo(EntityRef.of(DocumentImportTarget.TARGET_TYPE,
				session.getId()), session.getProjectId(), user, taskType(session.getMode()));
	}

	/** #511: the assistant task a session of {@code mode} runs. */
	static String taskType(ImportMode mode) {
		return switch (mode) {
			case PROPOSE -> AssistantDefinition.REQUIREMENTS_PROPOSE;
			case MODEL -> AssistantDefinition.MODEL_PROPOSE;
			default -> AssistantDefinition.REQUIREMENTS_EXTRACT;
		};
	}

	@Override
	public Optional<RunState> runState(Long sessionId, ImportMode mode) {
		return runReadService.latestRun(DocumentImportTarget.TARGET_TYPE, sessionId,
				taskType(mode))
				.map(run -> new RunState(run.status(), run.errorSummary() != null
						? forPeople(run.errorSummary()) : run.resultSummary()));
	}

	/** #609: the CLI provider's error when it isn't signed in (claude: "Failed to authenticate"). */
	static final String CLI_NOT_SIGNED_IN = "The AI CLI isn't signed in. Run `claude`, sign in, then try again.";

	/** A Java class name followed by ": ", as an exception's toString() writes it. */
	private static final java.util.regex.Pattern CLASS_NAME = java.util.regex.Pattern.compile(
			"\\b(?:[a-z_][a-z0-9_]*\\.)+[A-Z][A-Za-z0-9_$]*(?:Exception|Error): ");

	/**
	 * #609: an assistant run's failure as a sentence for the people reading the import page. The
	 * full text stays on the run (the AI review page and the log); here it loses the assistant id
	 * prefix, exception class names and the CLI's JSON {@code subtype}, and a CLI that isn't signed
	 * in gets the sentence that says what to do.
	 */
	static String forPeople(String raw) {
		if (raw == null || raw.isBlank()) {
			return raw;
		}
		String lower = raw.toLowerCase(java.util.Locale.ROOT);
		if (lower.contains("failed to authenticate") || lower.contains("oauth session expired")
				|| lower.contains("not logged in") || lower.contains("please run /login")) {
			return CLI_NOT_SIGNED_IN;
		}
		String text = raw.strip();
		text = text.replaceFirst("^[a-z0-9-]+ failed: ", "");
		text = CLASS_NAME.matcher(text).replaceAll("");
		text = text.replaceAll("claude reported: (?:success|error_[a-z_]+|error): ", "claude reported: ");
		text = text.replaceFirst("^AI [a-z ]*failed: ", "");
		return "The AI assistant failed: " + text;
	}
}
