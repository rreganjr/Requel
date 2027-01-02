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
package com.rreganjr.requel.project.command;

import java.io.InputStream;

import com.rreganjr.requel.command.AnalyzableEditCommand;
import com.rreganjr.requel.project.Project;

/**
 * Import the contents of a project to create a new project or to update an
 * existing project from a supplied input stream.
 * 
 * @author ron
 */
public interface ImportProjectCommand extends AnalyzableEditCommand {

	/**
	 * @param project -
	 *            the project to update from the contents of the input stream.
	 *            Leave null to create a new project.
	 */
	public void setProject(Project project);

	/**
	 * @return the created or updated project.
	 */
	public Project getProject();

	/**
	 * @param inputStream -
	 *            the stream to read the project contents from. It is read to its end at once, so that
	 *            the command can be run again (#708), and the caller closes it.
	 */
	public void setInputStream(InputStream inputStream);

	/**
	 * @param name -
	 *            over ride the name of the project being imported.
	 */
	public void setName(String name);

	/**
	 * #610: import a baseline back into the project it was taken of, whose content the caller has
	 * just deleted, instead of adding a file to a project. No baseline is taken, no account is
	 * created, nobody is made a stakeholder, and each {@link com.rreganjr.requel.project.RestorePart}
	 * is read from the file only when it is in {@code parts}. Stakeholders still in the project
	 * are kept and matched to the file's.
	 *
	 * @param parts the settings to take from the file; null for an ordinary import
	 */
	public void setRestoreParts(java.util.Set<com.rreganjr.requel.project.RestorePart> parts);

	/**
	 * #649: ignore the password hashes in the file, which an administrator's import otherwise gives
	 * to the accounts it creates. A baseline has none (#444), unless someone wrote it by hand and
	 * imported it, and then they know the passwords.
	 */
	public void setPasswordsIgnored(boolean ignored);

	/**
	 * #649: whether the baseline being restored was imported from an archive. The user ids in its
	 * file may then be another server's, so a creator it gives only by id isn't looked up here.
	 */
	public void setRestoringImportedBaseline(boolean imported);

	/** #610: see {@link RestoreBaselineOverProjectCommand#getSkippedStakeholders()}. */
	public java.util.List<String> getSkippedStakeholders();

	/** #610: see {@link RestoreBaselineOverProjectCommand#getDroppedStakeholderLinks()}. */
	public java.util.List<RestoreBaselineOverProjectCommand.DroppedStakeholderLinks> getDroppedStakeholderLinks();
}
