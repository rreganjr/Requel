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

/**
 * #659: readies a command that has lost a race for another attempt, and keeps other transactions out
 * of its way while it runs. Without the lock a slow command in a busy project can lose every attempt.
 */
public interface RetryGuard {

	/** Drop whatever the request's session has read, so what is read next is current. */
	void forget();

	/**
	 * The entity as it is now. The first attempt may have changed the one the command was given, and
	 * the rollback doesn't undo that in memory.
	 *
	 * @param value anything a command holds
	 * @return the current entity; the value itself when it isn't a saved entity, or is gone
	 */
	Object current(Object value);

	/**
	 * Called before the transaction of the next attempt starts.
	 *
	 * @param command the command about to be run again
	 * @return takes the lock, or null when there is none for the command. It has to run first in the new
	 *         transaction: on MySQL a transaction reads the data as it was at its first ordinary read,
	 *         so a lock taken after one would be followed by old data.
	 */
	Runnable lock(Command command);
}
