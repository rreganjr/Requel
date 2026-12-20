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
package com.rreganjr.command;

import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.StaleVersionException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import java.util.stream.Stream;

import jakarta.persistence.OptimisticLockException;

import org.hibernate.StaleObjectStateException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.repository.Repository;
import com.rreganjr.validator.EntityValidationException;

import org.hibernate.exception.LockAcquisitionException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * #247: lock-failure retries happen only at the outermost command, never inside
 * a cascade sub-command that joined the caller's transaction.
 */
class RetryOnLockFailuresCommandHandlerTest {

	/** A command whose first {@code failuresBeforeSuccess} executions throw a lock failure. */
	private static final class FlakyCommand implements Command {
		private final AtomicInteger executions = new AtomicInteger();
		private final int failuresBeforeSuccess;

		FlakyCommand(int failuresBeforeSuccess) {
			this.failuresBeforeSuccess = failuresBeforeSuccess;
		}

		@Override
		public void execute() {
			if (executions.incrementAndGet() <= failuresBeforeSuccess) {
				throw new LockAcquisitionException("Deadlock found when trying to get lock",
						new java.sql.SQLException("Deadlock", "40001", 1213));
			}
		}
	}

	private static final CommandHandler DIRECT = new CommandHandler() {
		@Override
		public <T extends Command> T execute(T command) throws Exception {
			command.execute();
			return command;
		}
	};

	@AfterEach
	void clearTransactionState() {
		if (TransactionSynchronizationManager.isActualTransactionActive()) {
			TransactionSynchronizationManager.setActualTransactionActive(false);
		}
	}

	@Test
	void outermostCommandIsRetriedAfterALockFailure() throws Exception {
		FlakyCommand command = new FlakyCommand(1);
		new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command);
		assertThat(command.executions.get()).isEqualTo(2);
	}

	@Test
	void outermostCommandGivesUpAfterThreeLockFailures() {
		FlakyCommand command = new FlakyCommand(10);
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command))
				.isInstanceOf(LockAcquisitionException.class);
		assertThat(command.executions.get()).isEqualTo(3);
	}

	@Test
	void nestedCommandInsideAnActiveTransactionIsNotRetried() {
		TransactionSynchronizationManager.setActualTransactionActive(true);
		FlakyCommand command = new FlakyCommand(1);
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command))
				.isInstanceOf(LockAcquisitionException.class);
		assertThat(command.executions.get()).isEqualTo(1);
	}

	/** A command that always fails with the given exception, counting its executions. */
	private static final class AlwaysFailing implements Command {
		private final AtomicInteger executions = new AtomicInteger();
		private final RuntimeException failure;

		AlwaysFailing(RuntimeException failure) {
			this.failure = failure;
		}

		@Override
		public void execute() {
			executions.incrementAndGet();
			throw failure;
		}
	}

	/** #345: the caller's version stays stale, so retrying cannot succeed. */
	@Test
	void aStaleVersionIsNotRetried() {
		AlwaysFailing command = new AlwaysFailing(EntityLockException.staleEntity(Object.class, null,
				EntityExceptionActionType.Updating));
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command))
				.isInstanceOf(StaleVersionException.class);
		assertThat(command.executions.get()).isEqualTo(1);
	}

	/** #345: a plain lock failure (deadlock, lock wait) is still retried. */
	@Test
	void aDeadlockIsStillRetried() {
		AlwaysFailing command = new AlwaysFailing(EntityLockException.deadlock(Object.class, null,
				EntityExceptionActionType.Updating));
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command))
				.isInstanceOf(EntityLockException.class)
				.isNotInstanceOf(StaleVersionException.class);
		assertThat(command.executions.get()).isEqualTo(3);
	}

	// ---- #565: each kind of failure ---------------------------------------------------------

	/** Fails with a fresh exception from {@code failure} for the first {@code failures} runs. */
	private static final class FailsThenSucceeds implements Command {
		private final AtomicInteger executions = new AtomicInteger();
		private final int failures;
		private final Supplier<RuntimeException> failure;

		FailsThenSucceeds(int failures, Supplier<RuntimeException> failure) {
			this.failures = failures;
			this.failure = failure;
		}

		@Override
		public void execute() {
			if (executions.incrementAndGet() <= failures) {
				throw failure.get();
			}
		}
	}

	private static final String KEY_CLASH = "Unique index or primary key violation: \"PUBLIC.UK_GOALS_ENTITY_KEY\"";

	/** Every failure the handler retries: twice more, then the third failure propagates. */
	static Stream<Arguments> retried() {
		return Stream.of(
				Arguments.of("lock acquisition", (Supplier<RuntimeException>) () -> new LockAcquisitionException(
						"deadlock", new java.sql.SQLException("Deadlock", "40001", 1213))),
				Arguments.of("Spring lock", (Supplier<RuntimeException>) () -> new CannotAcquireLockException("lock wait")),
				Arguments.of("JPA optimistic lock", (Supplier<RuntimeException>) () -> new OptimisticLockException("stale")),
				Arguments.of("Hibernate stale object", (Supplier<RuntimeException>) () -> new StaleObjectStateException("Goal", 5L)),
				Arguments.of("Spring optimistic lock", (Supplier<RuntimeException>) () -> new ObjectOptimisticLockingFailureException("Goal", 5L)),
				Arguments.of("key clash from the repository", (Supplier<RuntimeException>) () -> EntityException
						.uniquenessConflict(new IllegalStateException(KEY_CLASH), "key in use")),
				Arguments.of("key clash at commit", (Supplier<RuntimeException>) () -> new DataIntegrityViolationException(
						"could not execute statement", new IllegalStateException(KEY_CLASH))));
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("retried")
	void aRetriedFailureSucceedsOnALaterAttempt(String kind, Supplier<RuntimeException> failure) throws Exception {
		FailsThenSucceeds command = new FailsThenSucceeds(2, failure);
		new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command);
		assertThat(command.executions.get()).isEqualTo(3);
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("retried")
	void aRetriedFailureGivesUpAfterThreeAttempts(String kind, Supplier<RuntimeException> failure) {
		FailsThenSucceeds command = new FailsThenSucceeds(10, failure);
		RuntimeException expected = failure.get();
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command))
				.isInstanceOf(expected.getClass());
		assertThat(command.executions.get()).isEqualTo(3);
	}

	/** Failures that are the caller's, or not about locking: one attempt. */
	static Stream<Arguments> notRetried() {
		return Stream.of(
				Arguments.of("validation", EntityValidationException.validationFailed(Object.class, "name", "is blank")),
				Arguments.of("another entity problem", EntityException.uniquenessConflict(
						new IllegalStateException("Unique index violation: UK_USERS_USERNAME"), "name in use")),
				Arguments.of("anything else", new IllegalArgumentException("no such goal")),
				Arguments.of("a constraint that is not a key", new DataIntegrityViolationException(
						"could not execute statement", new IllegalStateException("NULL not allowed for column NAME"))));
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("notRetried")
	void aFailureThatIsNotAboutLockingIsNotRetried(String kind, RuntimeException failure) {
		AlwaysFailing command = new AlwaysFailing(failure);
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command))
				.isSameAs(failure);
		assertThat(command.executions.get()).isEqualTo(1);
	}

	@Test
	void aKeyClashIsFoundInTheCauseChainAndASelfCauseEnds() {
		assertThat(RetryOnLockFailuresCommandHandler.isEntityKeyClash(new RuntimeException("outer",
				new RuntimeException("Duplicate entry 'GO-1A2B3C' for key 'goals.uk_goals_entity_key'")))).isTrue();
		assertThat(RetryOnLockFailuresCommandHandler.isEntityKeyClash(new RuntimeException((String) null))).isFalse();
		assertThat(RetryOnLockFailuresCommandHandler.isEntityKeyClash(new RuntimeException("uk_goals_entity_key"))).isFalse();
		assertThat(RetryOnLockFailuresCommandHandler.isEntityKeyClash(null)).isFalse();
	}

	/** An entity a stale-object retry reloads and hands back to the command. */
	static final class Thing {
		final int version;

		Thing(int version) {
			this.version = version;
		}
	}

	/** The command's interface, whose setter the handler finds by the entity's type. */
	interface EditThing extends Command {
		void setThing(Thing thing);
	}

	private static final class EditThingCommand implements EditThing {
		final List<Thing> seen = new ArrayList<>();
		Thing thing = new Thing(1);

		@Override
		public void setThing(Thing thing) {
			this.thing = thing;
		}

		@Override
		public void execute() {
			seen.add(thing);
			if (seen.size() == 1) {
				throw new OptimisticLockException("stale", null, thing);
			}
		}
	}

	@Test
	void anOptimisticLockFailureReloadsTheEntityIntoTheCommandBeforeTheRetry() throws Exception {
		Repository repository = org.mockito.Mockito.mock(Repository.class);
		Thing reloaded = new Thing(2);
		org.mockito.Mockito.when(repository.get(org.mockito.ArgumentMatchers.any(Thing.class))).thenReturn(reloaded);
		EditThingCommand command = new EditThingCommand();

		new RetryOnLockFailuresCommandHandler(DIRECT, repository).execute(command);

		assertThat(command.seen).extracting(t -> t.version).containsExactly(1, 2);
	}

	/** A command class that implements no command interface is named as such in the logs. */
	@Test
	void aRetryOfAPlainCommandStillSucceeds() throws Exception {
		FlakyCommand command = new FlakyCommand(2);
		new RetryOnLockFailuresCommandHandler(DIRECT, null).execute(command);
		assertThat(command.executions.get()).isEqualTo(3);
	}
}
