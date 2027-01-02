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
package com.rreganjr.requel.service.docimport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.transaction.PlatformTransactionManager;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.ImportCandidateDecision;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.command.ApiCommandFactory;
import com.rreganjr.requel.service.stream.StreamEventPublisher;

/** #705: what a reviewer gets when JSON that an import session holds, or is given, is bad. */
class DocumentImportServiceBadJsonTest {

	private static final Long SESSION = 7L;

	private final DocumentImportStore store = mock(DocumentImportStore.class);
	private final DocumentImportSession session = mock(DocumentImportSession.class);
	private final Project project = mock(Project.class);
	private DocumentImportService service;

	@BeforeEach
	void service() {
		when(project.getId()).thenReturn(1L);
		when(project.getName()).thenReturn("Library");
		when(session.getId()).thenReturn(SESSION);
		when(session.getProjectId()).thenReturn(1L);
		when(session.getStatus()).thenReturn(DocumentImportStatus.READY);
		when(session.getMode()).thenReturn(ImportMode.EXTRACT);
		when(session.getText()).thenReturn("Tools come back.");
		when(store.find(SESSION)).thenReturn(Optional.of(session));
		service = new DocumentImportService(store, mock(ProjectRepository.class),
				none(DocumentImportExtraction.class), none(ApiCommandFactory.class), none(CommandHandler.class),
				none(StreamEventPublisher.class), new ObjectMapper(), mock(PlatformTransactionManager.class));
	}

	/** One broken candidate reads as empty, and the session and its other candidates still open. */
	@Test
	void aBrokenCandidateAndBrokenWarningsReadAsEmpty() {
		when(session.getWarningsJson()).thenReturn("[\"two goals");
		candidates(candidate(1L, "{\"name\":"), candidate(2L, "{\"name\":\"Lend tools\",\"text\":\"\"}"));

		ImportSessionDto read = service.get(project, SESSION);

		assertThat(read.status()).isEqualTo("READY");
		assertThat(read.warnings()).isEmpty();
		assertThat(read.candidates()).extracting(ImportCandidateDto::name).containsExactly(null, "Lend tools");
		assertThat(read.candidates().get(0).payload()).isEmpty();
	}

	/** An edit that can't be kept is the caller's bad input, and nothing is decided. */
	@Test
	void anEditThatIsNotJsonIsRefusedBeforeTheDecision() {
		candidates(candidate(1L, "{\"name\":\"Lend tools\",\"text\":\"\"}"));
		Object unwritable = new Object() {
			public String getText() {
				throw new IllegalStateException("not loaded");
			}
		};

		assertThatThrownBy(() -> service.decide(project, SESSION, List.of(1L), "ACCEPTED",
				Map.of("name", "Lend tools", "text", unwritable)))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessageStartingWith("Not JSON: ")
				.hasCauseInstanceOf(JacksonException.class);
		verify(store, never()).decide(any(), any(), any());
	}

	private void candidates(DocumentImportCandidate... candidates) {
		doReturn(List.of(candidates)).when(session).getCandidates();
	}

	private static DocumentImportCandidate candidate(Long id, String payloadJson) {
		DocumentImportCandidate c = mock(DocumentImportCandidate.class);
		when(c.getId()).thenReturn(id);
		when(c.getEntityType()).thenReturn("Goal");
		when(c.getPayloadJson()).thenReturn(payloadJson);
		when(c.getDecision()).thenReturn(ImportCandidateDecision.PENDING);
		return c;
	}

	private static <T> ObjectProvider<T> none(Class<T> type) {
		return new StaticListableBeanFactory().getBeanProvider(type);
	}
}
