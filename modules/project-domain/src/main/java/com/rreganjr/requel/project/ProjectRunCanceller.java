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

/**
 * #610: cancels a project's queued and running assistant runs. The interface is in the domain so
 * the restore (project-jpa) can call it; assistant-core implements it.
 */
public interface ProjectRunCanceller {

	/**
	 * Cancel every run of the project that hasn't finished. Call it while holding the project
	 * row's write lock: a run takes the same lock before it writes its findings, and then sees
	 * that it was cancelled.
	 *
	 * @param reason what the run history says about it
	 * @return how many runs were cancelled
	 */
	int cancelRuns(Long projectId, String reason);
}
