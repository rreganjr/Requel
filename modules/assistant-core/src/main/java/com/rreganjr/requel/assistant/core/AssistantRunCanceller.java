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
package com.rreganjr.requel.assistant.core;

import java.util.Objects;

import org.springframework.stereotype.Component;

import com.rreganjr.requel.project.ProjectRunCanceller;

/**
 * Issue #610: the assistant side of {@link ProjectRunCanceller}, over the run store.
 */
@Component
public class AssistantRunCanceller implements ProjectRunCanceller {

	private final AssistantRunStore runStore;

	public AssistantRunCanceller(AssistantRunStore runStore) {
		this.runStore = Objects.requireNonNull(runStore, "runStore");
	}

	@Override
	public int cancelRuns(Long projectId, String reason) {
		return runStore.cancelForProject(projectId, reason);
	}
}
