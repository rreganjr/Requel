/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

import jakarta.persistence.OptimisticLockException;

import org.apache.log4j.Logger;
import org.hibernate.StaleObjectStateException;
import org.hibernate.exception.LockAcquisitionException;
import org.hibernate.exception.LockTimeoutException;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.StaleVersionException;
import com.rreganjr.repository.jpa.ForeignKeyFailures;

/**
 * A command handler that wraps another command handler and runs the command again when another
 * transaction got in its way. Each attempt is a new transaction on the current data, started from
 * the command as it was sent ({@link CommandState}).
 * <p>
 * #659: a race is not the same as a stale version. If the caller sent an old version, the command
 * refuses it with {@link StaleVersionException} and that is final (#345). After a race the caller's
 * version may still be current, and the next attempt checks it again. A {@link RetryGuard} can keep
 * other transactions out while it does.
 *
 * @author ron
 */
public class RetryOnLockFailuresCommandHandler implements CommandHandler {
	private static final Logger log = Logger.getLogger(RetryOnLockFailuresCommandHandler.class);

	/** Attempts in all, the same as an assistant run's apply phase (#495). */
	static final int ATTEMPTS = 3;

	/** How a retry waits for the other transaction; replaced by tests so they don't sleep. */
	interface Backoff {
		void pause(int attempt) throws InterruptedException;
	}

	/** 50-200 ms, longer for each attempt, as #495 does. */
	private static final Backoff RANDOM_PAUSE = attempt ->
			Thread.sleep(ThreadLocalRandom.current().nextLong(50L * attempt, 100L * attempt + 101L));

	/** What this thread's next command transaction does first; see {@link #takeFirstInTransaction}. */
	private static final ThreadLocal<Runnable> FIRST_IN_TRANSACTION = new ThreadLocal<>();

	private final CommandHandler commandHandler;
	private final RetryGuard retryGuard;
	private final Backoff backoff;

	/**
	 * @param commandHandler
	 * @param retryGuard
	 */
	public RetryOnLockFailuresCommandHandler(CommandHandler commandHandler, RetryGuard retryGuard) {
		this(commandHandler, retryGuard, RANDOM_PAUSE);
	}

	RetryOnLockFailuresCommandHandler(CommandHandler commandHandler, RetryGuard retryGuard,
			Backoff backoff) {
		this.commandHandler = commandHandler;
		this.retryGuard = retryGuard;
		this.backoff = backoff;
	}

	/**
	 * For the handler that starts the transaction: what to do first in it, or null. Handed out once,
	 * so the commands nested in the retried one, which join its transaction, don't repeat it.
	 */
	static Runnable takeFirstInTransaction() {
		Runnable first = FIRST_IN_TRANSACTION.get();
		FIRST_IN_TRANSACTION.remove();
		return first;
	}

	public <T extends Command> T execute(T command) throws Exception {
		// #247: retry only at the OUTERMOST command. Cascade sub-commands (DeleteProject ->
		// DeleteGoal -> RemoveAnnotationFromAnnotatable, ...) run through this same handler
		// chain but join the caller's transaction (REQUIRED); once a deadlock or lock-wait
		// timeout has rolled back that transaction on the database side, re-running the
		// inner command only repeats doomed work inside a rollback-only transaction and
		// multiplies the lock traffic (the e2e log showed eight nested retries in 300 ms).
		// Let the failure propagate to the outer command, whose own retry starts a fresh
		// transaction.
		if (TransactionSynchronizationManager.isActualTransactionActive()) {
			return commandHandler.execute(command);
		}
		CommandState asSent = CommandState.of(command);
		List<String> failures = new ArrayList<>();
		Runnable first = null;
		while (true) {
			try {
				T returnCommand = attempt(command, first);
				if (!failures.isEmpty()) {
					log.info(getCommandInterfaceName(command.getClass())
							+ " succeeded after retry: " + String.join("; ", failures));
				}
				return returnCommand;
			} catch (Exception e) {
				String reason = retryReason(e);
				if (reason == null) {
					if (!(e instanceof EntityException)) {
						log.error("unhandled exception in command handler: " + e, e);
					}
					throw e;
				}
				failures.add("attempt " + (failures.size() + 1) + ": " + describe(e));
				if (failures.size() >= ATTEMPTS || !asSent.isRepeatable()) {
					log.warn(getCommandInterfaceName(command.getClass()) + " gave up after "
							+ failures.size() + " attempt(s), it " + reason + ": " + describe(e));
					throw e;
				}
				log.info(getCommandInterfaceName(command.getClass()) + " " + reason + " ("
						+ describe(e) + "), retrying attempt: " + failures.size());
				try {
					backoff.pause(failures.size());
				} catch (InterruptedException interrupted) {
					Thread.currentThread().interrupt();
					throw e;
				}
				first = startAgain(command, asSent);
			}
		}
	}

	/**
	 * Put the command back as it was sent, holding current entities.
	 *
	 * @return what the next attempt does first in its transaction, or null. The entities are read twice:
	 *         now for the authorization check, which comes before the transaction, and again with the
	 *         lock held, since another save may have changed them while the command waited for it.
	 */
	private Runnable startAgain(Command command, CommandState asSent) {
		asSent.restore();
		retryGuard.forget();
		asSent.reread(retryGuard::current);
		Runnable lock = retryGuard.lock(command);
		return lock == null ? null : () -> {
			lock.run();
			retryGuard.forget();
			asSent.reread(retryGuard::current);
		};
	}

	private <T extends Command> T attempt(T command, Runnable first) throws Exception {
		FIRST_IN_TRANSACTION.set(first);
		try {
			return commandHandler.execute(command);
		} finally {
			// still there if the attempt failed before its transaction started
			FIRST_IN_TRANSACTION.remove();
		}
	}

	/**
	 * Why running the command again can succeed, for the log, or null when it can't.
	 */
	private static String retryReason(Exception e) {
		if (e instanceof StaleVersionException) {
			// #345: the caller's version is out of date; it stays out of date on every retry.
			return null;
		}
		if (isLockWaitTimeout(e)) {
			// The caller has already waited as long as the database allows (50 s on MySQL).
			return null;
		}
		// The adapters turn all of these into an EntityLockException. The others are here for a
		// chain without the exception mapping handler.
		if (e instanceof EntityLockException || e instanceof LockAcquisitionException
				|| e instanceof CannotAcquireLockException || e instanceof OptimisticLockException
				|| e instanceof StaleObjectStateException
				|| e instanceof ObjectOptimisticLockingFailureException) {
			return "lost a race with another transaction";
		}
		if (isEntityKeyClash(e)) {
			// #542: two entities drew the same random key. The retry builds the entity again and
			// draws a new one.
			return "drew an entity key already in use";
		}
		if (ForeignKeyFailures.isForeignKeyFailure(e)) {
			// #659: a row that refers to this one was saved, or one it refers to was deleted, after
			// the command read its data. If it wasn't a race, the last attempt reports it.
			return "broke a foreign key";
		}
		return null;
	}

	/** Not a deadlock: since Hibernate 7 both are a {@code PessimisticLockException} (#705). */
	private static boolean isLockWaitTimeout(Throwable thrown) {
		for (Throwable t = thrown; t != null; t = t.getCause() == t ? null : t.getCause()) {
			if (t instanceof LockTimeoutException) {
				return true;
			}
		}
		return false;
	}

	/** The exception and, for one of ours, the database's own reason for it. */
	private static String describe(Exception e) {
		return (e instanceof EntityException && e.getCause() != null) ? e + " Cause: " + e.getCause()
				: e.toString();
	}

	/**
	 * #542: a violation of one of the {@code uk_<table>_entity_key} unique constraints, by the
	 * constraint name in the database's message (MySQL quotes it as the key, H2 upper-cases it in
	 * the index name).
	 */
	static boolean isEntityKeyClash(Throwable thrown) {
		for (Throwable t = thrown; t != null; t = t.getCause() == t ? null : t.getCause()) {
			String message = t.getMessage();
			if (message != null) {
				String lower = message.toLowerCase(java.util.Locale.ROOT);
				if (lower.contains("_entity_key")
						&& (lower.contains("unique") || lower.contains("duplicate"))) {
					return true;
				}
			}
		}
		return false;
	}

	private Class<?> getCommandInterface(Class<?> commandClass) {
		while (Command.class.isAssignableFrom(commandClass)) {
			for (Class<?> face : commandClass.getInterfaces()) {
				if (Command.class.isAssignableFrom(face)) {
					return face;
				}
			}
			commandClass = commandClass.getSuperclass();
		}
		return null;
	}

	private String getCommandInterfaceName(Class<?> commandClass) {
		Class<?> interfaceClass = getCommandInterface(commandClass);
		if (interfaceClass != null) {
			return interfaceClass.getSimpleName();
		}
		return "<non-command>";
	}
}
