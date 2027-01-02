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
import com.rreganjr.validator.EntityValidationException;

import org.hibernate.exception.LockAcquisitionException;
import org.hibernate.exception.LockTimeoutException;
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

	private static final RetryOnLockFailuresCommandHandler.Backoff NO_PAUSE = attempt -> {
	};

	/** No session, no entities, and the given lock. */
	private record Guard(Runnable onLock) implements RetryGuard {
		@Override
		public void forget() {
		}

		@Override
		public Object current(Object value) {
			return value;
		}

		@Override
		public Runnable lock(Command command) {
			return onLock;
		}
	}

	private static final RetryGuard NO_GUARD = new Guard(null);

	@AfterEach
	void clearTransactionState() {
		if (TransactionSynchronizationManager.isActualTransactionActive()) {
			TransactionSynchronizationManager.setActualTransactionActive(false);
		}
	}

	@Test
	void outermostCommandIsRetriedAfterALockFailure() throws Exception {
		FlakyCommand command = new FlakyCommand(1);
		new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command);
		assertThat(command.executions.get()).isEqualTo(2);
	}

	@Test
	void outermostCommandGivesUpAfterThreeLockFailures() {
		FlakyCommand command = new FlakyCommand(10);
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isInstanceOf(LockAcquisitionException.class);
		assertThat(command.executions.get()).isEqualTo(3);
	}

	@Test
	void nestedCommandInsideAnActiveTransactionIsNotRetried() {
		TransactionSynchronizationManager.setActualTransactionActive(true);
		FlakyCommand command = new FlakyCommand(1);
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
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
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isInstanceOf(StaleVersionException.class);
		assertThat(command.executions.get()).isEqualTo(1);
	}

	/** #659: a race inside the transaction, as the adapters report it, is not a stale version. */
	@Test
	void aRaceWithAnotherTransactionIsRetried() {
		AlwaysFailing command = new AlwaysFailing(EntityLockException.concurrentUpdate(
				new StaleObjectStateException("Goal", 5L), null, null, EntityExceptionActionType.Updating));
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isInstanceOf(EntityLockException.class)
				.isNotInstanceOf(StaleVersionException.class)
				.hasMessage("This item is being updated. Try again in a moment.");
		assertThat(command.executions.get()).isEqualTo(3);
	}

	/** #659: the first attempt meets a race, and the second finds that the caller's version is old. */
	@Test
	void aVersionFoundStaleOnARetryIsFinal() {
		AtomicInteger executions = new AtomicInteger();
		Command command = () -> {
			if (executions.incrementAndGet() == 1) {
				throw EntityLockException.concurrentUpdate(null, null, null, EntityExceptionActionType.Updating);
			}
			throw EntityLockException.staleEntity(Object.class, null, EntityExceptionActionType.Updating);
		};
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isInstanceOf(StaleVersionException.class);
		assertThat(executions.get()).isEqualTo(2);
	}

	/** #659: the caller has already waited as long as the database allows. */
	@Test
	void aLockWaitTimeoutIsNotRetried() {
		AlwaysFailing command = new AlwaysFailing(EntityLockException.concurrentUpdate(
				new LockTimeoutException("lock wait", new java.sql.SQLException("Lock wait timeout", "41000", 1205),
						"update goals"), null, null, EntityExceptionActionType.Updating));
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isSameAs(command.failure);
		assertThat(command.executions.get()).isEqualTo(1);
	}

	/** A create: it stores what it makes, and holds a stream when {@code input} is given. */
	private static final class Create implements Command {
		final List<Object> madeBefore = new ArrayList<>();
		final java.io.InputStream input;
		Object made;

		Create(java.io.InputStream input) {
			this.input = input;
		}

		@Override
		public void execute() {
			madeBefore.add(made);
			made = new Object();
			if (madeBefore.size() == 1) {
				throw new LockAcquisitionException("deadlock", new java.sql.SQLException("Deadlock", "40001", 1213));
			}
		}
	}

	/** #659: what the first attempt made was rolled back, so the second must not start from it. */
	@Test
	void aRetryStartsFromTheCommandAsItWasSent() throws Exception {
		Create command = new Create(null);
		// madeBefore records what each attempt started with; it is part of the test, so keep it.
		List<Object> started = new ArrayList<>();
		new RetryOnLockFailuresCommandHandler(new CommandHandler() {
			@Override
			public <T extends Command> T execute(T executed) throws Exception {
				started.add(command.made);
				if (started.size() == 1) {
					executed.execute();
				}
				return executed;
			}
		}, NO_GUARD, NO_PAUSE).execute(command);
		assertThat(started).containsExactly(null, null);
	}

	/** #659: an import's first attempt has already read its input. */
	@Test
	void aCommandThatHoldsAStreamIsNotRetried() {
		Create command = new Create(new java.io.ByteArrayInputStream(new byte[] { 1 }));
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isInstanceOf(LockAcquisitionException.class);
		assertThat(command.madeBefore).hasSize(1);
	}

	/**
	 * #659: a retry has something to do first in its transaction. The first attempt doesn't, and a
	 * command nested in the retried one doesn't do it again.
	 */
	@Test
	void onlyARetryIsGuardedAndOnlyOnce() throws Exception {
		List<String> events = new ArrayList<>();
		CommandHandler startsTheTransaction = new CommandHandler() {
			@Override
			public <T extends Command> T execute(T command) throws Exception {
				for (String level : List.of("outer", "nested")) {
					Runnable first = RetryOnLockFailuresCommandHandler.takeFirstInTransaction();
					if (first != null) {
						first.run();
					}
					events.add(level);
				}
				command.execute();
				return command;
			}
		};
		RetryGuard guard = new Guard(() -> events.add("lock"));

		new RetryOnLockFailuresCommandHandler(startsTheTransaction, guard, NO_PAUSE).execute(new FlakyCommand(1));

		assertThat(events).containsExactly("outer", "nested", "lock", "outer", "nested");
	}

	/**
	 * The first attempt may have changed the entity it was given. The next one gets it as it is now: for
	 * the authorization check, and again with the lock held, after what was read before it is dropped.
	 */
	@Test
	void aRetryReadsItsEntitiesAgainBeforeAndAfterItHasTheLock() throws Exception {
		List<String> events = new ArrayList<>();
		// not the list itself: the handler would put back a list the command holds
		java.util.function.Consumer<String> log = events::add;
		AtomicInteger reads = new AtomicInteger();
		class Edit implements Command {
			Object entity = "given";

			@Override
			public void execute() {
				log.accept("run with " + entity);
				if (reads.get() == 0) {
					throw new LockAcquisitionException("deadlock", new java.sql.SQLException("Deadlock", "40001", 1213));
				}
			}
		}
		CommandHandler startsTheTransaction = new CommandHandler() {
			@Override
			public <T extends Command> T execute(T command) throws Exception {
				events.add("authorize with " + ((Edit) command).entity);
				Runnable first = RetryOnLockFailuresCommandHandler.takeFirstInTransaction();
				if (first != null) {
					first.run();
				}
				command.execute();
				return command;
			}
		};
		RetryGuard guard = new RetryGuard() {
			@Override
			public void forget() {
				events.add("forget");
			}

			@Override
			public Object current(Object value) {
				return "given".equals(value) ? "read " + reads.incrementAndGet() : value;
			}

			@Override
			public Runnable lock(Command command) {
				return () -> events.add("lock");
			}
		};

		new RetryOnLockFailuresCommandHandler(startsTheTransaction, guard, NO_PAUSE).execute(new Edit());

		assertThat(events).containsExactly("authorize with given", "run with given",
				"forget", "authorize with read 1", "lock", "forget", "run with read 2");
	}

	/** #659: a command that saves in parts isn't run again as a whole. */
	@Test
	void aCommandThatRunsOnceIsNotRetried() {
		AtomicInteger executions = new AtomicInteger();
		RunsOnce command = () -> {
			executions.incrementAndGet();
			throw EntityLockException.concurrentUpdate(null, null, null, EntityExceptionActionType.Updating);
		};
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
				.isInstanceOf(EntityLockException.class);
		assertThat(executions.get()).isEqualTo(1);
	}

	/** An attempt that fails before its transaction starts leaves nothing for the thread's next command. */
	@Test
	void anUnusedGuardIsNotLeftBehind() {
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, new Guard(() -> {
		}), NO_PAUSE).execute(new FlakyCommand(10))).isInstanceOf(LockAcquisitionException.class);
		assertThat(RetryOnLockFailuresCommandHandler.takeFirstInTransaction()).isNull();
	}

	/** An interrupt while waiting ends the retries with the original failure. */
	@Test
	void anInterruptWhileWaitingEndsTheRetries() {
		FlakyCommand command = new FlakyCommand(1);
		RetryOnLockFailuresCommandHandler handler = new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, attempt -> {
			throw new InterruptedException();
		});
		assertThatThrownBy(() -> handler.execute(command)).isInstanceOf(LockAcquisitionException.class);
		assertThat(Thread.interrupted()).isTrue();
		assertThat(command.executions.get()).isEqualTo(1);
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
						"could not execute statement", new IllegalStateException(KEY_CLASH))),
				Arguments.of("a row still referred to (MySQL)", foreignKey(1451)),
				Arguments.of("a row referred to is gone (MySQL)", foreignKey(1452)),
				Arguments.of("a row still referred to (H2)", foreignKey(23503)),
				Arguments.of("a row referred to is gone (H2)", foreignKey(23506)));
	}

	/** #659: a foreign-key failure as ConstraintViolationExceptionAdapter reports it. */
	private static Supplier<RuntimeException> foreignKey(int code) {
		return () -> EntityException.uniquenessConflict(
				new java.sql.SQLException("a foreign key constraint fails", "23000", code), "foreign key");
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("retried")
	void aRetriedFailureSucceedsOnALaterAttempt(String kind, Supplier<RuntimeException> failure) throws Exception {
		FailsThenSucceeds command = new FailsThenSucceeds(2, failure);
		new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command);
		assertThat(command.executions.get()).isEqualTo(3);
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("retried")
	void aRetriedFailureGivesUpAfterThreeAttempts(String kind, Supplier<RuntimeException> failure) {
		FailsThenSucceeds command = new FailsThenSucceeds(10, failure);
		RuntimeException expected = failure.get();
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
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
		assertThatThrownBy(() -> new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command))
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

	/** A command class that implements no command interface is named as such in the logs. */
	@Test
	void aRetryOfAPlainCommandStillSucceeds() throws Exception {
		FlakyCommand command = new FlakyCommand(2);
		new RetryOnLockFailuresCommandHandler(DIRECT, NO_GUARD, NO_PAUSE).execute(command);
		assertThat(command.executions.get()).isEqualTo(3);
	}
}
