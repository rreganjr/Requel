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

import com.rreganjr.platform.command.EditCommand;
import com.rreganjr.requel.project.Project;

/**
 * #500: import a baseline's XML as a new project, through the project import. Gated like import
 * (the {@code createProjects} role permission), and the user must also be able to read the
 * baseline's project.
 */
public interface RestoreBaselineCommand extends EditCommand {

	/** The project the baseline belongs to. */
	void setProject(Project project);

	void setBaselineId(Long baselineId);

	/**
	 * The new project's name. Null or blank means {@code <project> (<baseline name or date>)}; a
	 * taken name gets " (n)", as import does.
	 */
	void setNewName(String newName);

	/** @return the new project */
	Project getRestoredProject();
}
