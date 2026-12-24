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
package com.rreganjr.requel.project.impl.command;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.zip.GZIPInputStream;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.CascadeAuthorizable;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.RestoreBaselineCommand;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;
import com.rreganjr.validator.ValidationLimits;

/**
 * #500: see {@link RestoreBaselineCommand}. The baseline is the project export, so restoring it is
 * an ordinary import of that XML under a new name, run as a step of this command.
 */
@Controller("restoreBaselineCommand")
@Scope("prototype")
public class RestoreBaselineCommandImpl extends AbstractBaselineCommand
		implements RestoreBaselineCommand {

	private Long baselineId;
	private String newName;
	private Project restoredProject;

	@Autowired
	public RestoreBaselineCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public void setBaselineId(Long baselineId) {
		this.baselineId = baselineId;
	}

	@Override
	public void setNewName(String newName) {
		this.newName = newName;
	}

	@Override
	public Project getRestoredProject() {
		return restoredProject;
	}

	/** Gated like project import: restoring creates a project. */
	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new AuthorizationRequirement.RequiresRolePermission(
				ProjectUserRole.createProjects.getName());
	}

	@Override
	public void execute() throws Exception {
		requireProject(EntityExceptionActionType.Creating);
		if (!canRead(getProject(), getEditedBy())) {
			throw new AuthorizationException("You do not have access to this project.");
		}
		Baseline baseline = requireBaseline(baselineId, EntityExceptionActionType.Creating);
		byte[] xmlGz = getBaselineStore().readXmlGz(getProject().getId(), baselineId).orElseThrow();

		ImportProjectCommand importCommand = CascadeAuthorizable.cascade(this,
				getProjectCommandFactory().newImportProjectCommand());
		importCommand.setEditedBy(getEditedBy());
		importCommand.setName(restoredName(baseline));
		importCommand.setPasswordsIgnored(true);
		try (InputStream xml = new GZIPInputStream(new ByteArrayInputStream(xmlGz))) {
			importCommand.setInputStream(xml);
			getCommandHandler().execute(importCommand);
		}
		restoredProject = importCommand.getProject();
	}

	private String restoredName(Baseline baseline) {
		String name = newName == null ? "" : newName.trim();
		if (name.isEmpty()) {
			String label = baseline.getName() != null ? baseline.getName()
					: "baseline " + new SimpleDateFormat("yyyy-MM-dd").format(baseline.getDateCreated());
			name = getProject().getName() + " (" + label + ")";
		}
		// Leave room for the " (n)" import adds when the name is taken.
		int max = ValidationLimits.ARTIFACT_NAME_MAX - 6;
		return name.length() > max ? name.substring(0, max).trim() : name;
	}

	/**
	 * The same rule as the project reads: a system administrator reads every project, anyone else
	 * the projects they are a user stakeholder on.
	 */
	private static boolean canRead(Project project, User user) {
		if (user == null) {
			return false;
		}
		if (user.hasRole(SystemAdminUserRole.class)) {
			return true;
		}
		for (Stakeholder stakeholder : project.getStakeholders()) {
			if (stakeholder instanceof UserStakeholder && stakeholder.matchesUser(user)) {
				return true;
			}
		}
		return false;
	}
}
