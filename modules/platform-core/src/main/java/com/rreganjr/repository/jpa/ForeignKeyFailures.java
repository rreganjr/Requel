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
package com.rreganjr.repository.jpa;

import java.sql.SQLException;
import java.util.Set;

/**
 * #659: tells a foreign-key failure from the other constraint failures, by the database's own error
 * code. A command that read its data before another transaction committed can break a foreign key
 * without being at fault: a delete meets an annotation saved after it looked for them, or an edit
 * refers to something just deleted. Run again, it sees the change.
 */
public final class ForeignKeyFailures {

	/** MySQL 1451 (the row is still referred to) and 1452 (the row referred to is gone). */
	private static final Set<Integer> MYSQL = Set.of(1451, 1452);
	/** The same two in H2. */
	private static final Set<Integer> H2 = Set.of(23503, 23506);

	private ForeignKeyFailures() {
	}

	/** Whether {@code failure} or one of its causes is a foreign-key failure. */
	public static boolean isForeignKeyFailure(Throwable failure) {
		for (Throwable t = failure; t != null; t = t.getCause() == t ? null : t.getCause()) {
			if (t instanceof SQLException sql
					&& (MYSQL.contains(sql.getErrorCode()) || H2.contains(sql.getErrorCode()))) {
				return true;
			}
		}
		return false;
	}
}
