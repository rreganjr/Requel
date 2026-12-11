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
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.command.MoveSolutionElementCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.SolutionElementImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/**
 * Issue #582: put a solution element, with its subtree, under another parent within the level
 * rules. A move into its own subtree is refused.
 */
@Controller("moveSolutionElementCommand")
@Scope("prototype")
public class MoveSolutionElementCommandImpl extends AbstractEditProjectCommand
		implements MoveSolutionElementCommand, ProjectScopedCommand, AuthorizableCommand {

	private SolutionElement solutionElement;
	private SolutionElement parent;

	@Autowired
	public MoveSolutionElementCommandImpl(AssistantFacade assistantManager,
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
	public SolutionElement getSolutionElement() {
		return solutionElement;
	}

	@Override
	public void setParent(SolutionElement parent) {
		this.parent = parent;
	}

	@Override
	public void execute() {
		SolutionElementImpl element = (SolutionElementImpl) getProjectRepository().get(solutionElement);
		SolutionElement newParent = parent == null ? null : getProjectRepository().get(parent);
		if (newParent != null
				&& !newParent.getProjectOrDomain().getId().equals(element.getProjectOrDomain().getId())) {
			throw invalid(newParent.getName() + " is in another project.");
		}
		for (SolutionElement up = newParent; up != null; up = up.getParent()) {
			if (up.getId().equals(element.getId())) {
				throw invalid("Can't move " + element.getName() + " into "
						+ (up == newParent ? "itself" : newParent.getName() + ", which is inside it")
						+ ".");
			}
		}
		String problem = element.getKind().placementProblem(element.getName(), newParent);
		if (problem != null) {
			throw invalid(problem);
		}
		SolutionElement oldParent = element.getParent();
		Long oldId = oldParent == null ? null : oldParent.getId();
		Long newId = newParent == null ? null : newParent.getId();
		if (oldId == null ? newId == null : oldId.equals(newId)) {
			setSolutionElement(element);
			return;
		}
		EditSolutionElementCommandImpl.requireUniqueAmongSiblings(element.getProjectOrDomain(),
				newParent, element.getName(), element);
		refuseRelationshipsBrokenBy(element, newParent);
		if (oldParent != null) {
			oldParent.getChildren().remove(element);
		}
		element.setParent(newParent);
		if (newParent != null) {
			newParent.getChildren().add(element);
		}
		setSolutionElement(getProjectRepository().merge(element));
	}

	/**
	 * #583: refuses the move when it would put one end of a relationship inside the other,
	 * naming the relationship.
	 */
	private static void refuseRelationshipsBrokenBy(SolutionElement moved, SolutionElement newParent) {
		for (com.rreganjr.requel.project.ModelRelationship relationship : moved.getProjectOrDomain()
				.getModelRelationships()) {
			if (relationship.getFrom() instanceof SolutionElement a
					&& relationship.getTo() instanceof SolutionElement b
					&& (isAncestorAfterMove(a, b, moved, newParent)
							|| isAncestorAfterMove(b, a, moved, newParent))) {
				throw invalid("Moving " + moved.getName() + " there would put " + relationship.getName()
						+ (relationship.getEntityKey() == null ? "" : " (" + relationship.getEntityKey() + ")")
						+ " inside one of its own ends; delete that relationship first.");
			}
		}
	}

	/** Whether {@code ancestor} would be above {@code element} once {@code moved} sits in {@code newParent}. */
	private static boolean isAncestorAfterMove(SolutionElement ancestor, SolutionElement element,
			SolutionElement moved, SolutionElement newParent) {
		SolutionElement up = element.getId().equals(moved.getId()) ? newParent : element.getParent();
		while (up != null) {
			if (up.getId().equals(ancestor.getId())) {
				return true;
			}
			up = up.getId().equals(moved.getId()) ? newParent : up.getParent();
		}
		return false;
	}

	private static EntityValidationException invalid(String message) {
		return EntityValidationException.validationFailed(SolutionElement.class, "parentId", message);
	}

	@Override
	public Project getProject() {
		return solutionElement != null && solutionElement.getProjectOrDomain() instanceof Project project
				? project : null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(SolutionElement.class, "Edit");
	}
}
