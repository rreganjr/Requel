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
package com.rreganjr.requel.project.command;

import java.util.List;
import java.util.Map;
import java.util.Set;

import com.rreganjr.platform.command.EditCommand;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.RestorePart;

/**
 * #610: put a project's requirements content back to what a baseline holds, in the project itself.
 * The project keeps its id, name and baselines, and gets a {@code PRE_RESTORE} baseline first. Each
 * {@link RestorePart} is replaced only when it is asked for. Everything happens in one transaction.
 *
 * <p>
 * It deletes everything the project holds, so it needs what deleting the project does:
 * {@code Project[Delete]}, or the system administrator role.
 */
public interface RestoreBaselineOverProjectCommand
		extends EditCommand, ProjectScopedCommand, ProjectAnalysisRequestSource {

	void setProject(Project project);

	void setBaselineId(Long baselineId);

	/** The project version the caller saw; null skips the check. */
	void setExpectedVersion(Integer expectedVersion);

	/** The settings to replace as well; null or empty restores the requirements content only. */
	void setRestoreParts(Set<RestorePart> parts);

	/** @return the settings that were replaced */
	Set<RestorePart> getRestoreParts();

	/** @return the baseline of the project as it was before the restore */
	Baseline getPreRestoreBaseline();

	/** @return how many of each entity type came back, by type name, in display order */
	Map<String, Integer> getRestoredCounts();

	/**
	 * @return the baseline's stakeholders whose user account no longer exists, by username. A
	 *         restore never creates an account.
	 */
	List<String> getSkippedStakeholders();

	/**
	 * @return the goal links that couldn't be restored because their stakeholder is no longer in
	 *         the project
	 */
	List<DroppedStakeholderLinks> getDroppedStakeholderLinks();

	/** The goals a stakeholder that wasn't restored had in the baseline. */
	record DroppedStakeholderLinks(String stakeholder, List<String> goals) {
	}
}
