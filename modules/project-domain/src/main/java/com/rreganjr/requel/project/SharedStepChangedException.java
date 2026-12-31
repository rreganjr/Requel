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
 * #628: a scenario was to use its own copy of a shared step, and since the copy was started the step
 * has left the scenario, or this scenario has become the only one that uses it. Replacing it would
 * then add a step nobody asked for, or delete the original, so nothing is saved. A 409 with its own
 * code, so the scenario editor can say what changed and offer to cancel the copy.
 */
public class SharedStepChangedException extends RuntimeException {
	private static final long serialVersionUID = 1L;

	/** The {@code error} code of the 409. */
	public static final String CODE = "SHARED_STEP_CHANGED";

	private SharedStepChangedException(String message) {
		super(message);
	}

	/** The step is no longer one of the scenario's steps, so there is nothing to replace. */
	public static SharedStepChangedException notInTheScenario(String stepName) {
		return new SharedStepChangedException("The step '" + stepName + "' is no longer in this scenario, so a"
				+ " copy can't take its place. Nothing was saved.");
	}

	/** No other scenario uses the step any more, so replacing it here would delete it. */
	public static SharedStepChangedException onlyUsedHere(String stepName) {
		return new SharedStepChangedException("No other scenario uses the step '" + stepName + "' any more, so"
				+ " replacing it with a copy would delete it. Nothing was saved.");
	}

	/** The step isn't in the project any more. */
	public static SharedStepChangedException notInTheProject(Long stepId) {
		return new SharedStepChangedException("The step to copy (id " + stepId + ") is no longer in this"
				+ " project. Nothing was saved.");
	}
}
