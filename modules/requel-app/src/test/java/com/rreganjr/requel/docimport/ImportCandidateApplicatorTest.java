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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

import com.rreganjr.requel.assistant.ai.DocumentExtractionAssistant;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportStore.CandidateSpec;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.docimport.DocumentImportService;

/** #705: how an extraction's candidates are kept as JSON, and what happens when one can't be. */
class ImportCandidateApplicatorTest {

	private static final EntityRef SESSION = EntityRef.of(DocumentImportTarget.TARGET_TYPE, 9L);

	private final DocumentImportStore store = mock(DocumentImportStore.class);
	private final ProjectRepository projects = mock(ProjectRepository.class);
	private final DocumentImportService service = mock(DocumentImportService.class);
	private final ImportCandidateApplicator applicator = new ImportCandidateApplicator(store, projects,
			service, new ObjectMapper());

	@BeforeEach
	void anImportThatIsExtracting() {
		DocumentImportSession session = mock(DocumentImportSession.class);
		when(session.getStatus()).thenReturn(DocumentImportStatus.EXTRACTING);
		when(session.getProjectId()).thenReturn(2L);
		when(store.find(9L)).thenReturn(Optional.of(session));
		when(projects.findById(Project.class, 2L)).thenReturn(mock(Project.class));
	}

	@Test
	void aCandidatesPayloadIsKeptAsJson() {
		assertThat(apply(Map.of("name", "Lend tools", "text", "")).appliedActionCount()).isEqualTo(1);

		verify(store).ready(eq(9L), org.mockito.ArgumentMatchers.<List<CandidateSpec>>argThat(
				specs -> specs.size() == 1 && new ObjectMapper().readTree(specs.get(0).payloadJson())
						.path("name").asString().equals("Lend tools")), isNull());
		verify(service).publish(9L);
	}

	/** It fails the run, so the import isn't shown as ready with a candidate missing. */
	@Test
	void aPayloadThatIsNotJsonFailsTheRun() {
		Object unwritable = new Object() {
			public String getText() {
				throw new IllegalStateException("not loaded");
			}
		};

		assertThatThrownBy(() -> apply(Map.of("name", "Lend tools", "text", unwritable)))
				.isInstanceOf(IllegalStateException.class)
				.hasMessageStartingWith("Candidate is not JSON: ")
				.hasCauseInstanceOf(JacksonException.class);
		verify(store, never()).ready(anyLong(), any(), any());
	}

	private com.rreganjr.requel.assistant.core.AppliedAssistantResult apply(Map<String, Object> payload) {
		AssistantContext context = new AssistantContext(UUID.randomUUID(), new UserRef(3L, "ron"),
				new UserRef(11L, "assistant"), EntityRef.of("Project", 2L), Locale.US, Clock.systemUTC(),
				Map.of());
		AssistantResult result = AssistantResult.builder().assistantId("ai-extract-requirements")
				.metadata(Map.of(DocumentExtractionAssistant.CANDIDATES, List.of(Map.of("type", "Goal",
						"name", "Lend tools", "payload", payload, "fragment", "Goal:lend tools"))))
				.build();
		return applicator.apply(context, result, SESSION);
	}
}
