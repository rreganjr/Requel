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

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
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
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.command.DeleteSolutionElementCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;

/**
 * Issue #582: delete a solution element and every element under it, deepest first, so the
 * {@code parent_id} foreign key never points at a deleted row. Each element's annotations and
 * glossary term links go first, as for the other entities.
 */
@Controller("deleteSolutionElementCommand")
@Scope("prototype")
public class DeleteSolutionElementCommandImpl extends AbstractDeleteProjectEntityCommand
		implements DeleteSolutionElementCommand, AuthorizableCommand, ProjectScopedCommand {

	private SolutionElement solutionElement;

	@Autowired
	public DeleteSolutionElementCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public void setSolutionElement(SolutionElement solutionElement) {
		this.solutionElement = solutionElement;
	}

	@Override
	public void execute() throws Exception {
		SolutionElement element = getRepository().get(solutionElement);
		refuseStaleDelete(SolutionElement.class, element, element.getVersion());
		User editedBy = getRepository().get(getEditedBy());
		List<SolutionElement> deepestFirst = new ArrayList<>();
		collect(element, deepestFirst);
		for (SolutionElement doomed : deepestFirst) {
			delete(doomed, editedBy);
		}
	}

	/** The subtree in post-order: every child before its parent. */
	static void collect(SolutionElement element, List<SolutionElement> into) {
		for (SolutionElement child : new ArrayList<>(element.getChildren())) {
			collect(child, into);
		}
		into.add(element);
	}

	private void delete(SolutionElement element, User editedBy) throws Exception {
		// #583: the relationships at this element go with it.
		deleteRelationshipsAt(element, editedBy);
		Set<Annotation> annotations = new HashSet<>(element.getAnnotations());
		for (Annotation annotation : annotations) {
			RemoveAnnotationFromAnnotatableCommand remove = CascadeAuthorizable.cascade(this,
					getAnnotationCommandFactory().newRemoveAnnotationFromAnnotatableCommand());
			remove.setEditedBy(editedBy);
			remove.setAnnotatable(element);
			remove.setAnnotation(annotation);
			getCommandHandler().execute(remove);
		}
		// #386: term referers by native delete, as the other deletes do.
		getProjectRepository().removeGlossaryTermReferer(null, element);
		getRepository().flush();
		if (element.getParent() != null) {
			element.getParent().getChildren().remove(element);
		}
		element.getProjectOrDomain().getSolutionElements().remove(element);
		// #247: clear any annotation link committed since this entity was loaded.
		removeAllAnnotationsBeforeDelete(element, editedBy);
		getRepository().delete(element);
		getRepository().flush();
	}

	@Override
	public Project getProject() {
		return solutionElement != null && solutionElement.getProjectOrDomain() instanceof Project project
				? project : null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(SolutionElement.class, "Delete");
	}
}
