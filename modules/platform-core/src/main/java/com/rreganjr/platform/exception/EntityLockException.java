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
package com.rreganjr.platform.exception;

/**
 * @author ron
 */
public class EntityLockException extends EntityException {
	static final long serialVersionUID = 0;

	protected static String MSG_STALE_ENTITY = "The %s is out of date.";
	protected static String MSG_CONCURRENT_UPDATE = "This item is being updated. Try again in a moment.";

	/**
	 * The caller's version of the entity is old: refused, and never retried (#345). For a race with
	 * another transaction use {@link #concurrentUpdate}.
	 *
	 * @param entityType
	 * @param entity
	 * @param actionType
	 * @return
	 */
	public static StaleVersionException staleEntity(Class<?> entityType, Object entity,
			EntityExceptionActionType actionType) {
		return new StaleVersionException(entityType, entity, actionType,
				MSG_STALE_ENTITY,
				(entityType == null ? "item" : entityType.getSimpleName()));
	}

	/**
	 * #633: as {@link #staleEntity(Class, Object, EntityExceptionActionType)}, for a caller that sent
	 * something other than a version to compare, with a message that says what is different.
	 *
	 * @param format a {@link String#format} string, with its arguments after it
	 */
	public static StaleVersionException staleEntity(Class<?> entityType, Object entity,
			EntityExceptionActionType actionType, String format, Object... messageArgs) {
		return new StaleVersionException(entityType, entity, actionType, format, messageArgs);
	}

	/**
	 * #659: another transaction got in the way while this one was running: a deadlock, a lock wait,
	 * or a row it changed first. The caller's version may still be current, so
	 * {@code RetryOnLockFailuresCommandHandler} runs the command again. The message is what the user
	 * sees when that doesn't help.
	 *
	 * @param cause the database's or Hibernate's own exception, for the log
	 * @param entityType may be null
	 * @param entity may be null
	 * @param actionType
	 * @return
	 */
	public static EntityLockException concurrentUpdate(Throwable cause, Class<?> entityType,
			Object entity, EntityExceptionActionType actionType) {
		return new EntityLockException(cause, entityType, entity, null, null, actionType,
				MSG_CONCURRENT_UPDATE);
	}

	/**
	 * @param format
	 * @param args
	 */
	protected EntityLockException(Class<?> entityType, Object entity, String entityPropertyName,
			Object entityValue, EntityExceptionActionType actionType, String format,
			Object... messageArgs) {
		super(entityType, entity, entityPropertyName, entityValue, actionType, format, messageArgs);
	}

	/**
	 * @param cause
	 * @param format
	 * @param args
	 */
	protected EntityLockException(Throwable cause, Class<?> entityType, Object entity,
			String entityPropertyName, Object entityValue, EntityExceptionActionType actionType,
			String format, Object... messageArgs) {
		super(cause, entityType, entity, entityPropertyName, entityValue, actionType, format,
				messageArgs);
	}
}
