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

import java.util.HashSet;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.command.CascadeAuthorizable;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.RemoveAnnotationFromAnnotatableCommand;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.command.DeleteModelRelationshipCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;

/**
 * Issue #583: delete a relationship, with the annotations only it carries and its glossary term
 * links. Its ends and the use cases it cites stay.
 */
@Controller("deleteModelRelationshipCommand")
@Scope("prototype")
public class DeleteModelRelationshipCommandImpl extends AbstractDeleteProjectEntityCommand
		implements DeleteModelRelationshipCommand, AuthorizableCommand, ProjectScopedCommand {

	private ModelRelationship relationship;

	@Autowired
	public DeleteModelRelationshipCommandImpl(AssistantFacade assistantManager,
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
	public void execute() throws Exception {
		ModelRelationship current = getRepository().get(relationship);
		refuseStaleDelete(ModelRelationship.class, current, current.getVersion());
		User editedBy = getRepository().get(getEditedBy());
		Set<Annotation> annotations = new HashSet<>(current.getAnnotations());
		for (Annotation annotation : annotations) {
			RemoveAnnotationFromAnnotatableCommand remove = CascadeAuthorizable.cascade(this,
					getAnnotationCommandFactory().newRemoveAnnotationFromAnnotatableCommand());
			remove.setEditedBy(editedBy);
			remove.setAnnotatable(current);
			remove.setAnnotation(annotation);
			getCommandHandler().execute(remove);
		}
		getProjectRepository().removeGlossaryTermReferer(null, current);
		getRepository().flush();
		current.getUseCases().clear();
		current.getProjectOrDomain().getModelRelationships().remove(current);
		removeAllAnnotationsBeforeDelete(current, editedBy);
		getRepository().delete(current);
		getRepository().flush();
	}

	@Override
	public Project getProject() {
		return relationship != null && relationship.getProjectOrDomain() instanceof Project project
				? project : null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(ModelRelationship.class, "Delete");
	}
}
