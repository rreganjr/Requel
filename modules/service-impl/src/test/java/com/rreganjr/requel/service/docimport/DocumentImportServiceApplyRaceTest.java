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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Arrays;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.ImportCandidateDecision;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.UpsertFromSourceResultDto;
import com.rreganjr.requel.service.command.ApiCommandFactory;
import com.rreganjr.requel.service.stream.StreamEventPublisher;

/**
 * #619: what an apply records when the session changed while its candidates were being created: the
 * store answers the first read with the session as it was, and the next with it as it is by then.
 */
class DocumentImportServiceApplyRaceTest {

	private static final Long SESSION = 7L;

	private final DocumentImportStore store = mock(DocumentImportStore.class);
	private final Project project = mock(Project.class);
	private DocumentImportService service;

	@BeforeEach
	void service() throws Exception {
		ProjectRepository projects = mock(ProjectRepository.class);
		when(project.getId()).thenReturn(1L);
		when(project.getName()).thenReturn("Library");
		when(projects.findProjectByName(anyString())).thenReturn(project);
		ApiCommandFactory commands = mock(ApiCommandFactory.class);
		when(commands.getInputType(anyString())).thenAnswer(i -> java.util.Map.class);
		when(commands.newCommand(anyString(), any())).thenReturn(mock(Command.class));
		when(commands.extractResult(eq("UpsertFromSource"), any())).thenReturn(
				new UpsertFromSourceResultDto("CREATED", "Goal", 40L, "A", null, false, null, null, null));
		CommandHandler handler = mock(CommandHandler.class);
		when(handler.execute(any())).thenAnswer(i -> i.getArgument(0));
		service = new DocumentImportService(store, projects, provider(null), provider(commands),
				provider(handler), provider((StreamEventPublisher) null), new ObjectMapper(),
				mock(PlatformTransactionManager.class));
		ReflectionTestUtils.setField(service, "entityManager",
				mock(jakarta.persistence.EntityManager.class));
	}

	@Test
	void aCandidateAcceptedWhileTheApplyRanKeepsTheSession() {
		sessions(session(candidate(1L, ImportCandidateDecision.ACCEPTED, null),
				candidate(2L, ImportCandidateDecision.PENDING, null)),
				session(candidate(1L, ImportCandidateDecision.APPLIED, "CREATED"),
						candidate(2L, ImportCandidateDecision.ACCEPTED, null)));

		ApplyDocumentImportResultDto result = service.apply(project, SESSION, true);

		assertEquals(1, result.created());
		assertTrue(result.sessionKept());
		assertEquals(1, result.remaining());
		verify(store).setStatus(SESSION, DocumentImportStatus.READY);
		verify(store, never()).delete(anyLong());
	}

	@Test
	void aSessionFinishedByAnotherApplyMeanwhileStillReportsWhatThisOneDid() {
		DocumentImportSession before = session(candidate(1L, ImportCandidateDecision.ACCEPTED, null));
		when(store.find(SESSION)).thenReturn(Optional.of(before), Optional.empty());

		ApplyDocumentImportResultDto result = service.apply(project, SESSION, true);

		assertEquals(1, result.created());
		assertFalse(result.sessionKept());
	}

	@Test
	void aFailureDoesNotReplaceTheOutcomeOfAnApplyThatFinishedTheCandidateFirst() throws Exception {
		CommandHandler failing = mock(CommandHandler.class);
		when(failing.execute(any())).thenThrow(new IllegalArgumentException("duplicate"));
		ReflectionTestUtils.setField(service, "commandHandler", provider(failing));
		sessions(session(candidate(1L, ImportCandidateDecision.ACCEPTED, null)),
				session(candidate(1L, ImportCandidateDecision.APPLIED, "CREATED")));

		service.apply(project, SESSION, true);

		verify(store, never()).recordApply(eq(1L), any(), any(), any());
	}

	private void sessions(DocumentImportSession before, DocumentImportSession after) {
		when(store.find(SESSION)).thenReturn(Optional.of(before), Optional.of(after));
	}

	private static DocumentImportSession session(DocumentImportCandidate... candidates) {
		DocumentImportSession session = mock(DocumentImportSession.class);
		when(session.getId()).thenReturn(SESSION);
		when(session.getProjectId()).thenReturn(1L);
		when(session.getStatus()).thenReturn(DocumentImportStatus.READY);
		when(session.getMode()).thenReturn(ImportMode.EXTRACT);
		when(session.getSourceTitle()).thenReturn("library.md");
		when(session.getText()).thenReturn("text");
		org.mockito.Mockito.doReturn(Arrays.asList(candidates)).when(session).getCandidates();
		return session;
	}

	private static DocumentImportCandidate candidate(Long id, ImportCandidateDecision decision,
			String applyStatus) {
		DocumentImportCandidate c = mock(DocumentImportCandidate.class);
		when(c.getId()).thenReturn(id);
		when(c.getEntityType()).thenReturn("Goal");
		when(c.getPayloadJson()).thenReturn("{\"name\":\"Goal " + id + "\",\"text\":\"\"}");
		when(c.getFragment()).thenReturn("Goal:goal " + id);
		when(c.getDecision()).thenReturn(decision);
		when(c.getApplyStatus()).thenReturn(applyStatus);
		return c;
	}

	@SuppressWarnings("unchecked")
	private static <T> ObjectProvider<T> provider(T value) {
		ObjectProvider<T> provider = mock(ObjectProvider.class);
		when(provider.getIfAvailable()).thenReturn(value);
		when(provider.getObject()).thenReturn(value);
		return provider;
	}
}
