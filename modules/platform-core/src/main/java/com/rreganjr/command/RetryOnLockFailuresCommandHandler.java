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

import java.lang.reflect.Method;

import jakarta.persistence.OptimisticLockException;

import org.apache.log4j.Logger;
import org.hibernate.StaleObjectStateException;
import org.hibernate.exception.LockAcquisitionException;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.repository.Repository;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.StaleVersionException;
import com.rreganjr.validator.EntityValidationException;

/**
 * A command handler that wraps another command handler and traps exceptions
 * related to locking and re-executes the original command in the wrapped
 * handler.
 * 
 * @author ron
 */
public class RetryOnLockFailuresCommandHandler implements CommandHandler {
	private static final Logger log = Logger.getLogger(RetryOnLockFailuresCommandHandler.class);

	private final CommandHandler commandHandler;
	private final Repository repository;

	/**
	 * @param commandHandler
	 * @param repository
	 */
	public RetryOnLockFailuresCommandHandler(CommandHandler commandHandler, Repository repository) {
		this.commandHandler = commandHandler;
		this.repository = repository;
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
		int retries = 0;
		Throwable[] thrown = new Throwable[3];
		while (true) {
			try {
				T returnCommand = commandHandler.execute(command);
				if ((retries > 0) && log.isInfoEnabled()) {
					StringBuilder sb = new StringBuilder();
					sb.append(getCommandInterfaceName(command.getClass()));
					sb.append(" succeeded after retry: ");
					for (int i = 0; i < retries; i++) {
						sb.append("thrown[");
						sb.append(i);
						sb.append("]: ");
						sb.append(thrown[i]);
						sb.append(" ");
					}
					log.info(sb.toString());
				}
				return returnCommand;
			} catch (EntityValidationException e) {
				// the command failed during valdation, don't retry
				throw e;
			} catch (StaleVersionException e) {
				// #345: the caller's version is out of date; it stays out of date on every retry.
				throw e;
			} catch (EntityLockException e) {
				thrown[retries] = e;
				retries++;
				if (retries > 2) {
					throw e;
				} else {
					log.info(getCommandInterfaceName(command.getClass())
							+ " failed due to a failure to get a lock, retrying attempt: "
							+ retries);
				}
			} catch (EntityException e) {
				if (isEntityKeyClash(e) && retries < 2) {
					// #542: two entities drew the same random key (the repository maps the
					// violation to a uniqueness conflict). The retry runs the command in a fresh
					// transaction, which builds the entity again and draws a new key.
					thrown[retries] = e;
					retries++;
					log.info(getCommandInterfaceName(command.getClass())
							+ " drew an entity key already in use, retrying attempt: " + retries);
					continue;
				}
				// the command failed during valdation, don't retry
				throw e;
			} catch (LockAcquisitionException e) {
				// must catch hibernate and/or spring exceptions
				// because they are thrown from the commit and not
				// wrapped by the exception adapters on the repositories
				thrown[retries] = e;
				retries++;
				if (retries > 2) {
					throw e;
				} else {
					log.info(getCommandInterfaceName(command.getClass())
							+ " failed due to a failure to get a lock: "
							+ e.getClass().getSimpleName() + ", retrying attempt: " + retries);
				}
			} catch (CannotAcquireLockException e) {
				// must catch hibernate and/or spring exceptions
				// because they are thrown from the commit and not
				// wrapped by the exception adapters on the repositories
				thrown[retries] = e;
				retries++;
				if (retries > 2) {
					throw e;
				} else {
					log.info(getCommandInterfaceName(command.getClass())
							+ " failed due to a failure to get a lock: "
							+ e.getClass().getSimpleName() + ", retrying attempt: " + retries);
				}
			} catch (OptimisticLockException e) {
				// must catch hibernate and/or spring exceptions
				// because they are thrown from the commit and not
				// wrapped by the exception adapters on the repositories

				// TODO: this is mostly likely caused by the object being edited
				// by the command as the command reloads indirect objects.
				// Ideally we could check to see if the object properties being
				// changed were changed in another transaction, and if not
				// reload the object and rerun the command, otherwise fail
				thrown[retries] = e;
				retries++;
				if (retries > 2) {
					throw e;
				} else {
					Object entity = e.getEntity();
					if (entity != null) {
						log.info(getCommandInterfaceName(command.getClass())
								+ " failed due to a stale object: " + entity
								+ ", retrying attempt: " + retries);

						Object updatedEntity = repository.get(entity);
						// figure out what changed

						// get the setter on the command and pass the updated
						// object
						for (Method method : getCommandInterface(command.getClass())
								.getDeclaredMethods()) {
							log.info(method.toGenericString());
							if ((method.getParameterTypes().length == 1)
									&& method.getParameterTypes()[0].isAssignableFrom(entity
											.getClass())) {
								method.setAccessible(true);
								method.invoke(command, updatedEntity);
								break;
							}
						}
					} else {
						log.error(e + " the entity was null in the exception and could "
								+ "not be recovered.", e);
					}
				}
			} catch (StaleObjectStateException e) {
				// must catch hibernate and/or spring exceptions
				// because they are thrown from the commit and not
				// wrapped by the exception adapters on the repositories

				// TODO: this is mostly likely caused by the object being edited
				// by the command as the command reloads indirect objects.
				// Ideally we could check to see if the object properties being
				// changed were changed in another transaction, and if not
				// reload the object and rerun the command, otherwise fail
				thrown[retries] = e;
				retries++;
				if (retries > 2) {
					throw e;
				} else {
					log.info(getCommandInterfaceName(command.getClass())
							+ " failed due to a stale object: " + e.getEntityName() + "#"
							+ e.getIdentifier() + ", retrying attempt: " + retries);
				}
            } catch (ObjectOptimisticLockingFailureException e) {
				// must catch hibernate and/or spring exceptions
				// because they are thrown from the commit and not
				// wrapped by the exception adapters on the repositories

				// TODO: this is mostly likely caused by the object being edited
				// by the command as the command reloads indirect objects.
				// Ideally we could check to see if the object properties being
				// changed were changed in another transaction, and if not
				// reload the object and rerun the command, otherwise fail
				thrown[retries] = e;
				retries++;
				if (retries > 2) {
					throw e;
				} else {
					log.info(getCommandInterfaceName(command.getClass())
							+ " failed due to a stale object: " + e.getPersistentClassName() + "#"
							+ e.getIdentifier() + ", retrying attempt: " + retries);
				}
			} catch (Exception e) {
				if (isEntityKeyClash(e) && retries < 2) {
					// #542: as above, for a clash raised at commit rather than by the repository.
					thrown[retries] = e;
					retries++;
					log.info(getCommandInterfaceName(command.getClass())
							+ " drew an entity key already in use, retrying attempt: " + retries);
					continue;
				}
				log.error("unhandled exception in command handler: " + e, e);
				throw e;
			}
		}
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
