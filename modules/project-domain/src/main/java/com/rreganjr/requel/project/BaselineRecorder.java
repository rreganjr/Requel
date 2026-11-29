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
package com.rreganjr.requel.project;

import com.rreganjr.platform.identity.User;

/**
 * #500: takes a baseline of a project as it is now. Implemented in service-impl, where the export
 * and the Emit fingerprint both are; the project commands (CreateBaseline, and the import's
 * PRE_IMPORT baseline) reach it through this interface.
 */
public interface BaselineRecorder {

	/**
	 * Export the project, store it as a baseline and, for an automatic baseline, prune the
	 * project's automatic ones to the configured number.
	 *
	 * @param name      required for {@link BaselineTrigger#MANUAL}, null otherwise
	 * @param createdBy who took it, or null for the daily job
	 */
	Baseline take(Project project, BaselineTrigger trigger, String name, User createdBy);
}
