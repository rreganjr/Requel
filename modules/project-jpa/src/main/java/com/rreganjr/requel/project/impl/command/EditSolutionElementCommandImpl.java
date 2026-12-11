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

import java.util.Locale;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.project.command.AnalysisRequestSource;
import com.rreganjr.requel.project.command.EditSolutionElementCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.SolutionElementImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/**
 * Issue #582: create or edit a solution element, within the level rules: a container sits in a
 * system, a component in a container, a module in a component or a module; a system has no
 * parent; only a system can be external; names are unique among siblings. Each refusal says which
 * rule. The kind is fixed once created and the parent changes through Move.
 */
@Controller("editSolutionElementCommand")
@Scope("prototype")
public class EditSolutionElementCommandImpl extends AbstractEditProjectOrDomainEntityCommand
		implements EditSolutionElementCommand, AuthorizableCommand, ProjectScopedCommand,
		AnalysisRequestSource {

	private SolutionElement solutionElement;
	private SolutionElementKind kind;
	private SolutionElement parent;
	private String text;
	private String technology;
	private Boolean external;

	@Autowired
	public EditSolutionElementCommandImpl(AssistantFacade assistantManager,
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
	public void setKind(SolutionElementKind kind) {
		this.kind = kind;
	}

	@Override
	public void setParent(SolutionElement parent) {
		this.parent = parent;
	}

	@Override
	public void setText(String text) {
		this.text = text;
	}

	@Override
	public void setTechnology(String technology) {
		this.technology = technology;
	}

	@Override
	public void setExternal(Boolean external) {
		this.external = external;
	}

	@Override
	public void execute() {
		User editedBy = getProjectRepository().get(getEditedBy());
		SolutionElementImpl element = solutionElement == null ? null
				: (SolutionElementImpl) getProjectRepository().get(solutionElement);
		element = checkExpectedVersion(element);
		if (element == null) {
			create(editedBy);
			return;
		}
		if (kind != null && kind != element.getKind()) {
			throw invalid("kind", "The kind of " + element.getName() + " is " + element.getKind()
					+ " and can't change; delete it and create a " + kind + " instead.");
		}
		String name = getName() != null ? getName().strip() : element.getName();
		requireName(name);
		if (!name.equals(element.getName())) {
			requireUniqueAmongSiblings(element.getProjectOrDomain(), element.getParent(), name,
					element);
			element.setName(name);
		}
		if (text != null) {
			element.setText(text);
		}
		if (technology != null) {
			element.setTechnology(technology.isBlank() ? null : technology.strip());
		}
		if (external != null) {
			String problem = element.getKind().externalProblem(name, external);
			if (problem != null) {
				throw invalid("external", problem);
			}
			element.setExternal(external);
		}
		setSolutionElement(getProjectRepository().merge(element));
	}

	private void create(User editedBy) {
		if (kind == null) {
			throw invalid("kind", "A kind is required: SYSTEM, CONTAINER, COMPONENT or MODULE.");
		}
		String name = getName() == null ? null : getName().strip();
		requireName(name);
		SolutionElement parentElement = parent == null ? null : getProjectRepository().get(parent);
		ProjectOrDomain projectOrDomain = getProjectOrDomain() != null
				? getRepository().get(getProjectOrDomain())
				: parentElement != null ? parentElement.getProjectOrDomain() : null;
		if (projectOrDomain == null) {
			throw invalid("projectName", "A project is required.");
		}
		if (parentElement != null
				&& !parentElement.getProjectOrDomain().getId().equals(projectOrDomain.getId())) {
			throw invalid("parentId", parentElement.getName() + " is in another project.");
		}
		String problem = kind.placementProblem(name, parentElement);
		if (problem != null) {
			throw invalid("parentId", problem);
		}
		boolean isExternal = Boolean.TRUE.equals(external);
		problem = kind.externalProblem(name, isExternal);
		if (problem != null) {
			throw invalid("external", problem);
		}
		requireUniqueAmongSiblings(projectOrDomain, parentElement, name, null);
		SolutionElementImpl element = new SolutionElementImpl(projectOrDomain, editedBy, name,
				text == null ? "" : text, kind, parentElement);
		element.setTechnology(technology == null || technology.isBlank() ? null : technology.strip());
		element.setExternal(isExternal);
		element = getProjectRepository().persist(element);
		projectOrDomain.getSolutionElements().add(element);
		if (parentElement != null) {
			parentElement.getChildren().add(element);
		}
		setSolutionElement(element);
	}

	private void requireName(String name) {
		if (name == null || name.isBlank()) {
			throw invalid(FIELD_NAME, "A name is required.");
		}
	}

	/** Refuses a name a sibling already has (any case), saying where. */
	static void requireUniqueAmongSiblings(ProjectOrDomain projectOrDomain, SolutionElement parent,
			String name, SolutionElement self) {
		Long parentId = parent == null ? null : parent.getId();
		String lower = name.toLowerCase(Locale.ROOT);
		for (SolutionElement sibling : projectOrDomain.getSolutionElements()) {
			Long siblingParentId = sibling.getParent() == null ? null : sibling.getParent().getId();
			boolean sameParent = parentId == null ? siblingParentId == null : parentId.equals(siblingParentId);
			if (sameParent && sibling != self && (self == null || !sibling.getId().equals(self.getId()))
					&& sibling.getName() != null
					&& sibling.getName().toLowerCase(Locale.ROOT).equals(lower)) {
				throw EntityValidationException.validationFailed(SolutionElement.class, FIELD_NAME,
						"There is already a " + sibling.getKind() + " named " + sibling.getName()
								+ " in " + (parent == null ? projectOrDomain.getName() : parent.getName())
								+ ".");
			}
		}
	}

	private static EntityValidationException invalid(String field, String message) {
		return EntityValidationException.validationFailed(SolutionElement.class, field, message);
	}

	@Override
	public void invokeAnalysis() {
		// The command handler dispatches through AnalysisRequestSource (#43).
	}

	@Override
	public ProjectOrDomainEntity getAnalysisTarget() {
		return getSolutionElement();
	}

	@Override
	public User getAnalysisTriggeredBy() {
		return getEditedBy();
	}

	@Override
	public Project getProject() {
		if (getProjectOrDomain() instanceof Project project) {
			return project;
		}
		if (solutionElement != null && solutionElement.getProjectOrDomain() instanceof Project project) {
			return project;
		}
		if (parent != null && parent.getProjectOrDomain() instanceof Project project) {
			return project;
		}
		return null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(SolutionElement.class, "Edit");
	}
}
