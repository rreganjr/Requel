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

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.BaselineImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/**
 * #500: what the baseline commands share: the project, the user, the store, and the
 * {@code Project[Edit]} requirement that taking, renaming and deleting a baseline need.
 */
public abstract class AbstractBaselineCommand extends AbstractProjectCommand
		implements AuthorizableCommand {

	private Project project;
	private User editedBy;
	private BaselineStore baselineStore;

	protected AbstractBaselineCommand(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@org.springframework.beans.factory.annotation.Autowired
	public void setBaselineStore(BaselineStore baselineStore) {
		this.baselineStore = baselineStore;
	}

	protected BaselineStore getBaselineStore() {
		return baselineStore;
	}

	public void setProject(Project project) {
		this.project = project;
	}

	public Project getProject() {
		return project;
	}

	public User getEditedBy() {
		return editedBy;
	}

	public void setEditedBy(User editedBy) {
		this.editedBy = editedBy;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(Project.class, "Edit");
	}

	protected void requireProject(EntityExceptionActionType action) {
		if (project == null) {
			throw EntityValidationException.emptyRequiredProperty(Project.class, null, "project",
					action);
		}
	}

	/** The baseline with this id in the command's project, or a not-found error. */
	protected Baseline requireBaseline(Long baselineId, EntityExceptionActionType action) {
		if (baselineId == null) {
			throw EntityValidationException.emptyRequiredProperty(BaselineImpl.class, null,
					"baselineId", action);
		}
		return baselineStore.find(project.getId(), baselineId).orElseThrow(
				() -> NoSuchEntityException.byQuery(BaselineImpl.class, "id", baselineId));
	}

	/** A trimmed name, or a validation error when it's blank or too long. */
	protected static String requireName(String name, EntityExceptionActionType action) {
		String trimmed = name == null ? "" : name.trim();
		if (trimmed.isEmpty()) {
			throw EntityValidationException.emptyRequiredProperty(BaselineImpl.class, null, "name",
					action);
		}
		if (trimmed.length() > com.rreganjr.validator.ValidationLimits.ARTIFACT_NAME_MAX) {
			throw new IllegalArgumentException("A baseline name is at most "
					+ com.rreganjr.validator.ValidationLimits.ARTIFACT_NAME_MAX + " characters.");
		}
		return trimmed;
	}
}
