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
 * #500: what took a {@link Baseline}. MANUAL baselines are named and kept until deleted; DAILY,
 * PRE_IMPORT and PRE_RESTORE ones are automatic and pruned to {@code requel.baselines.auto.keep} per project.
 */
public enum BaselineTrigger {
	/** Taken by a user, with a name. */
	MANUAL,
	/** Taken by the daily job because the project changed since its latest baseline. */
	DAILY,
	/** Taken by an import before it writes over an existing project. */
	PRE_IMPORT,
	/** #610: taken before a baseline is restored over the project. */
	PRE_RESTORE
}
