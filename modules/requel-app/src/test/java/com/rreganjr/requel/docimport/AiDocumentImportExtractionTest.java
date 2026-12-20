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

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import com.rreganjr.requel.assistant.ai.AiProperties;
import com.rreganjr.requel.assistant.ai.AiProviderLocality;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.SimpleAssistantRegistry;
import com.rreganjr.requel.assistant.core.definition.AssistantDefinition;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunReadService;
import com.rreganjr.requel.command.AnalysisRequestDispatcher;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectAssistantSettingsStore;

/** #511: the AI import availability and task by mode, and for a project not created yet. */
class AiDocumentImportExtractionTest {

	private final AnalysisRequestDispatcher dispatcher = mock(AnalysisRequestDispatcher.class);
	private final AssistantRunReadService runs = mock(AssistantRunReadService.class);
	private final SimpleAssistantRegistry registry = mock(SimpleAssistantRegistry.class);
	private final ProjectAssistantSettingsStore settings = mock(ProjectAssistantSettingsStore.class);
	private final AiProperties properties = new AiProperties();

	@Test
	void aProposalRunsTheProposeTaskAndAnExtractionTheExtractTask() {
		DocumentImportSession session = mock(DocumentImportSession.class);
		when(session.getId()).thenReturn(9L);
		when(session.getProjectId()).thenReturn(2L);
		when(session.getMode()).thenReturn(ImportMode.PROPOSE);
		when(dispatcher.dispatchTo(any(), eq(2L), isNull(), any())).thenReturn("run-1");

		assertThat(extraction(AiProviderLocality.LOCAL).start(session, null)).isEqualTo("run-1");

		verify(dispatcher).dispatchTo(EntityRef.of(DocumentImportTarget.TARGET_TYPE, 9L), 2L, null,
				AssistantDefinition.REQUIREMENTS_PROPOSE);
		assertThat(AiDocumentImportExtraction.taskType(ImportMode.EXTRACT))
				.isEqualTo(AssistantDefinition.REQUIREMENTS_EXTRACT);
		when(runs.latestRun(DocumentImportTarget.TARGET_TYPE, 9L,
				AssistantDefinition.REQUIREMENTS_PROPOSE)).thenReturn(Optional.empty());
		assertThat(extraction(AiProviderLocality.LOCAL).runState(9L, ImportMode.PROPOSE)).isEmpty();
	}

	@Test
	void eachRefusalNamesWhatTheModeCantDo() {
		Project project = mock(Project.class);
		when(project.getId()).thenReturn(2L);
		AiDocumentImportExtraction ai = extraction(AiProviderLocality.LOCAL);

		assertThat(ai.unavailableReason(project, ImportMode.PROPOSE))
				.isEqualTo(AiDocumentImportExtraction.IDEA_AI_OFF);
		assertThat(ai.unavailableReason(project, ImportMode.EXTRACT))
				.isEqualTo(AiDocumentImportExtraction.AI_OFF);

		properties.setEnabled(true);
		assertThat(ai.unavailableReason(project, ImportMode.PROPOSE))
				.isEqualTo(AiDocumentImportExtraction.IDEA_SWITCHED_OFF);
		when(registry.anyEnabled(2L, AssistantDefinition.REQUIREMENTS_PROPOSE)).thenReturn(true);
		assertThat(ai.unavailableReason(project, ImportMode.PROPOSE)).isNull();
		assertThat(ai.unavailableReason(project, ImportMode.EXTRACT))
				.isEqualTo(AiDocumentImportExtraction.SWITCHED_OFF);

		properties.setProjectAllowlist(List.of("3"));
		assertThat(ai.unavailableReason(project, ImportMode.PROPOSE))
				.isEqualTo(AiDocumentImportExtraction.IDEA_NOT_ALLOWLISTED);
		assertThat(ai.unavailableReason(null, ImportMode.PROPOSE))
				.isEqualTo(AiDocumentImportExtraction.NEW_NOT_ALLOWLISTED);
	}

	/** #587: a model proposal runs MODEL_PROPOSE, and each refusal says a model can't be proposed. */
	@Test
	void aModelProposalRunsItsTaskAndNamesItsRefusals() {
		assertThat(AiDocumentImportExtraction.taskType(ImportMode.MODEL))
				.isEqualTo(AssistantDefinition.MODEL_PROPOSE);
		Project project = mock(Project.class);
		when(project.getId()).thenReturn(2L);

		assertThat(extraction(AiProviderLocality.REMOTE).unavailableReason(project, ImportMode.MODEL))
				.isEqualTo(AiDocumentImportExtraction.MODEL_AI_OFF);
		properties.setEnabled(true);
		assertThat(extraction(AiProviderLocality.REMOTE).unavailableReason(project, ImportMode.MODEL))
				.isEqualTo(AiDocumentImportExtraction.MODEL_SWITCHED_OFF);
		when(registry.anyEnabled(2L, AssistantDefinition.MODEL_PROPOSE)).thenReturn(true);
		when(settings.disabledAssistants(2L)).thenReturn(java.util.Set.of("egress.external"));
		assertThat(extraction(AiProviderLocality.REMOTE).unavailableReason(project, ImportMode.MODEL))
				.isEqualTo(AiDocumentImportExtraction.MODEL_NO_EGRESS);
		assertThat(extraction(AiProviderLocality.LOCAL).unavailableReason(project, ImportMode.MODEL))
				.isNull();
		properties.setProjectAllowlist(List.of("3"));
		assertThat(extraction(AiProviderLocality.LOCAL).unavailableReason(project, ImportMode.MODEL))
				.isEqualTo(AiDocumentImportExtraction.MODEL_NOT_ALLOWLISTED);
	}

	@Test
	void aProjectNotCreatedYetUsesTheBundledDefinitionsAndDefaultEgress() {
		properties.setEnabled(true);
		when(registry.anyEnabled(null, AssistantDefinition.REQUIREMENTS_PROPOSE)).thenReturn(true);

		assertThat(extraction(AiProviderLocality.REMOTE).unavailableReason(null,
				ImportMode.PROPOSE)).isNull();

		Project project = mock(Project.class);
		when(project.getId()).thenReturn(2L);
		when(registry.anyEnabled(2L, AssistantDefinition.REQUIREMENTS_PROPOSE)).thenReturn(true);
		when(settings.disabledAssistants(2L)).thenReturn(java.util.Set.of("egress.external"));
		assertThat(extraction(AiProviderLocality.REMOTE).unavailableReason(project,
				ImportMode.PROPOSE)).isEqualTo(AiDocumentImportExtraction.IDEA_NO_EGRESS);
	}

	private AiDocumentImportExtraction extraction(AiProviderLocality locality) {
		return new AiDocumentImportExtraction(dispatcher, runs, provider(properties),
				provider(locality), provider(registry), provider(settings));
	}

	private static <T> ObjectProvider<T> provider(T value) {
		return new ObjectProvider<>() {
			@Override
			public T getObject() {
				return value;
			}

			@Override
			public T getObject(Object... args) {
				return value;
			}

			@Override
			public T getIfAvailable() {
				return value;
			}

			@Override
			public T getIfUnique() {
				return value;
			}
		};
	}

	/** #609: an AI failure reads as a sentence, with no class names and no CLI subtype. */
	@Test
	void aFailureIsASentenceForPeople() {
		assertThat(AiDocumentImportExtraction.forPeople("ai-extract-requirements failed:"
				+ " com.rreganjr.requel.assistant.api.AssistantException: AI extraction failed: AI CLI exited"
				+ " with status 1; claude reported: success: Failed to authenticate: OAuth session expired"))
				.isEqualTo(AiDocumentImportExtraction.CLI_NOT_SIGNED_IN);
		String other = AiDocumentImportExtraction.forPeople("ai-extract-requirements failed:"
				+ " com.rreganjr.requel.assistant.api.AssistantException: AI extraction failed: AI CLI timed out"
				+ " after PT5M; claude reported: error_max_turns: too many turns");
		assertThat(other).startsWith("The AI assistant failed: AI CLI timed out after PT5M")
				.contains("claude reported: too many turns")
				.doesNotContain("Exception").doesNotContain("ai-extract-requirements").doesNotContain("error_max_turns");
		assertThat(AiDocumentImportExtraction.forPeople(null)).isNull();
	}
}
