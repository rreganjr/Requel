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
package com.rreganjr.repository.jpa;

import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityExceptionAdapter;
import com.rreganjr.platform.exception.EntityLockException;

/**
 * Converts every kind of lock failure raised while a transaction runs (a deadlock, a lock wait, a
 * row changed by another transaction). #659: not a stale version, which only the commands' own
 * version checks raise; that one is never retried.
 *
 * @author ron
 */
public class OptimisticLockExceptionAdapter implements EntityExceptionAdapter {

	/*
	 * (non-Javadoc)
	 * 
	 * @see com.rreganjr.platform.exception.EntityExceptionAdapter#convert(java.lang.Throwable,
	 *      java.lang.Class, java.lang.Object,
	 *      com.rreganjr.requel.EntityExceptionActionType)
	 */
	@Override
	public EntityLockException convert(Throwable original, Class<?> entityType, Object entity,
			EntityExceptionActionType actionType) {
		return EntityLockException.concurrentUpdate(original, entityType, entity, actionType);
	}

}
