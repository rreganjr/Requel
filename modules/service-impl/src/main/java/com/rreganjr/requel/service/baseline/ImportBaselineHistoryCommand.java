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
package com.rreganjr.requel.service.baseline;

import com.rreganjr.command.CommandMetadata;
import com.rreganjr.command.CommandMetadataAware;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.service.api.dto.BaselineHistoryImportDto;
import com.rreganjr.requel.service.api.dto.ImportBaselineHistoryInput;

/**
 * #649: imports a baseline history archive into a project. Needs what taking a baseline does.
 */
public class ImportBaselineHistoryCommand
		implements AuthorizableCommand, ProjectScopedCommand, CommandMetadataAware {

	private final BaselineHistoryService service;
	private final Project project;
	private final boolean confirmOtherProject;
	private BaselineHistoryService.Archive archive;
	private User editedBy;
	private CommandMetadata commandMetadata;
	private BaselineHistoryImportDto result;

	ImportBaselineHistoryCommand(BaselineHistoryService service, Project project,
			boolean confirmOtherProject) {
		this.service = service;
		this.project = project;
		this.confirmOtherProject = confirmOtherProject;
	}

	void setArchive(BaselineHistoryService.Archive archive) {
		this.archive = archive;
	}

	@Override
	public void execute() {
		if (archive == null) {
			throw new IllegalArgumentException(
					"The archive is missing: upload it, or send it as contentBase64.");
		}
		result = service.importInto(project, archive, confirmOtherProject);
		// The audit log records the input, and the archive has no place in it.
		if (commandMetadata != null
				&& commandMetadata.getInput() instanceof ImportBaselineHistoryInput input) {
			commandMetadata.setInput(new ImportBaselineHistoryInput(input.projectName(),
					input.confirmOtherProject(), null));
		}
	}

	public BaselineHistoryImportDto getResult() {
		return result;
	}

	@Override
	public Project getProject() {
		return project;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(Project.class, "Edit");
	}

	@Override
	public User getEditedBy() {
		return editedBy;
	}

	@Override
	public void setEditedBy(User editedBy) {
		this.editedBy = editedBy;
	}

	@Override
	public CommandMetadata getCommandMetadata() {
		return commandMetadata;
	}

	@Override
	public void setCommandMetadata(CommandMetadata commandMetadata) {
		this.commandMetadata = commandMetadata;
	}
}
