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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/** Issue #583: cite one more use case on a relationship; citing one it already cites does nothing. */
@Controller("addUseCaseToRelationshipCommand")
@Scope("prototype")
public class AddUseCaseToRelationshipCommandImpl extends AbstractEditProjectCommand
		implements AddUseCaseToRelationshipCommand, ProjectScopedCommand, AuthorizableCommand {

	private ModelRelationship relationship;
	private UseCase useCase;

	@Autowired
	public AddUseCaseToRelationshipCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public void setModelRelationship(ModelRelationship relationship) {
		this.relationship = relationship;
	}

	@Override
	public ModelRelationship getModelRelationship() {
		return relationship;
	}

	@Override
	public void setUseCase(UseCase useCase) {
		this.useCase = useCase;
	}

	@Override
	public void execute() {
		ModelRelationship current = getProjectRepository().get(relationship);
		UseCase cited = getProjectRepository().get(useCase);
		if (!current.getProjectOrDomain().getId().equals(cited.getProjectOrDomain().getId())) {
			throw EntityValidationException.validationFailed(ModelRelationship.class, "useCaseId",
					cited.getName() + " is in another project than " + current.getName() + ".");
		}
		Long id = cited.getId();
		if (current.getUseCases().stream().noneMatch(u -> id.equals(u.getId()))) {
			current.getUseCases().add(cited);
		}
		setModelRelationship(getRepository().merge(current));
	}

	@Override
	public Project getProject() {
		return relationship != null && relationship.getProjectOrDomain() instanceof Project project
				? project : null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(ModelRelationship.class, "Edit");
	}
}
