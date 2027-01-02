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
package com.rreganjr.requel.command;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.function.Supplier;

import org.hibernate.exception.LockTimeoutException;
import org.junit.jupiter.api.Test;

import com.rreganjr.command.Command;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.StaleVersionException;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.AssistantProjectGate;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.PersistenceUnitUtil;

/** #659: a retried command takes its project's lock, when it has a project. */
class ProjectRetryGuardTest {

	private record Scoped(Supplier<Project> project) implements Command, ProjectScopedCommand {
		@Override
		public Project getProject() {
			return project.get();
		}

		@Override
		public void execute() {
		}
	}

	private final AssistantProjectGate gate = mock(AssistantProjectGate.class);
	private final EntityManager session = mock(EntityManager.class);
	private final ProjectRetryGuard guard = new ProjectRetryGuard(gate, session);

	private static Project project(Long id) {
		Project project = mock(Project.class);
		when(project.getId()).thenReturn(id);
		return project;
	}

	/** The project is found before the transaction starts, and locked when it has. */
	@Test
	void aProjectsCommandTakesItsLock() {
		when(gate.acquire(EntityRef.of("Project", 7L))).thenReturn(AssistantProjectGate.State.OPEN);

		Runnable lock = guard.lock(new Scoped(() -> project(7L)));
		verifyNoInteractions(gate);
		lock.run();

		verify(gate).acquire(EntityRef.of("Project", 7L));
	}

	/** Going on would do all the work and then fail at the commit with nothing to tell the user. */
	@Test
	void aLockThatCannotBeHadStopsTheCommand() {
		when(gate.acquire(EntityRef.of("Project", 7L))).thenReturn(AssistantProjectGate.State.BUSY);

		assertThatThrownBy(guard.lock(new Scoped(() -> project(7L)))::run)
				.isInstanceOf(EntityLockException.class)
				.isNotInstanceOf(StaleVersionException.class)
				.hasMessage("This item is being updated. Try again in a moment.")
				.hasCauseInstanceOf(LockTimeoutException.class);
	}

	@Test
	void aCommandWithoutAProjectHasNothingToLock() {
		Command plain = () -> {
		};
		assertThat(guard.lock(plain)).isNull();
		assertThat(guard.lock(new Scoped(() -> null))).isNull();
		assertThat(guard.lock(new Scoped(() -> project(null)))).isNull();
		assertThat(guard.lock(new Scoped(() -> {
			throw new IllegalStateException("the entity is gone");
		}))).isNull();
	}

	/** Only one that belongs to a session is of use: another couldn't load what it refers to. */
	@Test
	void anEntityIsReplacedWithTheCurrentOneWhenThereIsASession() {
		PositionImpl given = new PositionImpl("given", null);
		PositionImpl saved = new PositionImpl("saved", null);
		PersistenceUnitUtil ids = mock(PersistenceUnitUtil.class);
		EntityManagerFactory factory = mock(EntityManagerFactory.class);
		when(session.getEntityManagerFactory()).thenReturn(factory);
		when(factory.getPersistenceUnitUtil()).thenReturn(ids);
		when(ids.getIdentifier(given)).thenReturn(5L);
		when(session.find(PositionImpl.class, 5L)).thenReturn(saved);

		assertThat(guard.current(given)).isSameAs(given);
		when(session.contains(saved)).thenReturn(true);
		assertThat(guard.current(given)).isSameAs(saved);

		when(session.find(PositionImpl.class, 5L)).thenReturn(null);
		assertThat(guard.current(given)).as("deleted meanwhile").isSameAs(given);
	}

	@Test
	void whatIsNotAnEntityIsLeftAlone() {
		Object value = List.of("text");
		assertThat(guard.current(value)).isSameAs(value);
		assertThat(guard.current(null)).isNull();
		verifyNoInteractions(session);
	}
}
