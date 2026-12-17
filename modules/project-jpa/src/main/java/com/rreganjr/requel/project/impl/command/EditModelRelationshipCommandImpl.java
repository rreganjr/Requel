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
import java.util.Collection;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ModelRelationshipEnds;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.AnalysisRequestSource;
import com.rreganjr.requel.project.command.EditModelRelationshipCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.ModelRelationshipImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/**
 * Issue #583: create a relationship between an actor or element and another, within the end
 * rules and one per direction, or edit its description, technology and use cases. Each refusal
 * names the rule. #609: the ends can change (a swap, or a new end) under the same rules.
 */
@Controller("editModelRelationshipCommand")
@Scope("prototype")
public class EditModelRelationshipCommandImpl extends AbstractEditProjectOrDomainEntityCommand
		implements EditModelRelationshipCommand, AuthorizableCommand, ProjectScopedCommand,
		AnalysisRequestSource {

	private ModelRelationship relationship;
	private ProjectOrDomainEntity from;
	private ProjectOrDomainEntity to;
	private String text;
	private String technology;
	private Collection<UseCase> useCases;

	@Autowired
	public EditModelRelationshipCommandImpl(AssistantFacade assistantManager,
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
	public void setFrom(ProjectOrDomainEntity from) {
		this.from = from;
	}

	@Override
	public void setTo(ProjectOrDomainEntity to) {
		this.to = to;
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
	public void setUseCases(Collection<UseCase> useCases) {
		this.useCases = useCases;
	}

	@Override
	public void execute() {
		User editedBy = getProjectRepository().get(getEditedBy());
		ModelRelationshipImpl existing = relationship == null ? null
				: (ModelRelationshipImpl) getProjectRepository().get(relationship);
		existing = checkExpectedVersion(existing);
		if (existing == null) {
			create(editedBy);
			return;
		}
		if ((from != null && !sameEnd(from, existing.getFrom()))
				|| (to != null && !sameEnd(to, existing.getTo()))) {
			changeEnds(existing);
		}
		apply(existing);
		setModelRelationship(getProjectRepository().merge(existing));
	}

	private void create(User editedBy) {
		if (from == null || to == null) {
			throw invalid(from == null ? "fromId" : "toId",
					"A relationship needs a from and a to: an actor or a solution element each.");
		}
		ProjectOrDomainEntity fromEnd = getProjectRepository().get(from);
		ProjectOrDomainEntity toEnd = getProjectRepository().get(to);
		ProjectOrDomain projectOrDomain = getProjectOrDomain() != null
				? getRepository().get(getProjectOrDomain())
				: fromEnd.getProjectOrDomain();
		for (ProjectOrDomainEntity end : List.of(fromEnd, toEnd)) {
			if (!end.getProjectOrDomain().getId().equals(projectOrDomain.getId())) {
				throw invalid(end == fromEnd ? "fromId" : "toId", end.getName() + " is in another project.");
			}
		}
		String problem = ModelRelationshipEnds.endsProblem(fromEnd, toEnd);
		if (problem == null) {
			problem = ModelRelationshipEnds.duplicateProblem(fromEnd, toEnd,
					projectOrDomain.getModelRelationships(), null);
		}
		if (problem != null) {
			throw invalid("toId", problem);
		}
		ModelRelationshipImpl created = new ModelRelationshipImpl(projectOrDomain, editedBy, fromEnd,
				toEnd, text == null ? "" : text);
		apply(created);
		created = getProjectRepository().persist(created);
		projectOrDomain.getModelRelationships().add(created);
		setModelRelationship(created);
	}

	/**
	 * #609: a swap, or a changed end, under the same rules as a new relationship: the ends must be
	 * the project's, allowed together, and not already related that way by another relationship.
	 */
	private void changeEnds(ModelRelationshipImpl existing) {
		ProjectOrDomainEntity fromEnd = from == null ? existing.getFrom() : getProjectRepository().get(from);
		ProjectOrDomainEntity toEnd = to == null ? existing.getTo() : getProjectRepository().get(to);
		ProjectOrDomain projectOrDomain = existing.getProjectOrDomain();
		for (ProjectOrDomainEntity end : List.of(fromEnd, toEnd)) {
			if (!end.getProjectOrDomain().getId().equals(projectOrDomain.getId())) {
				throw invalid(end == fromEnd ? "fromId" : "toId", end.getName() + " is in another project.");
			}
		}
		String problem = ModelRelationshipEnds.endsProblem(fromEnd, toEnd);
		if (problem == null) {
			problem = ModelRelationshipEnds.duplicateProblem(fromEnd, toEnd,
					projectOrDomain.getModelRelationships(), existing);
		}
		if (problem != null) {
			throw invalid("toId", problem.replace("; add the use case to it.", "."));
		}
		existing.changeEnds(fromEnd, toEnd);
	}

	private void apply(ModelRelationshipImpl target) {
		if (text != null) {
			target.setText(text);
		}
		if (technology != null) {
			target.setTechnology(technology.isBlank() ? null : technology.strip());
		}
		if (useCases != null) {
			List<UseCase> loaded = new ArrayList<>();
			for (UseCase useCase : useCases) {
				UseCase current = getProjectRepository().get(useCase);
				if (!current.getProjectOrDomain().getId().equals(target.getProjectOrDomain().getId())) {
					throw invalid("useCaseIds", current.getName() + " is in another project.");
				}
				loaded.add(current);
			}
			target.getUseCases().clear();
			target.getUseCases().addAll(loaded);
		}
	}

	private static boolean sameEnd(ProjectOrDomainEntity a, ProjectOrDomainEntity b) {
		return a != null && b != null && a.getId().equals(b.getId())
				&& ModelRelationshipEnds.typeOf(a) != null
				&& ModelRelationshipEnds.typeOf(a).equals(ModelRelationshipEnds.typeOf(b));
	}

	private static EntityValidationException invalid(String field, String message) {
		return EntityValidationException.validationFailed(ModelRelationship.class, field, message);
	}

	@Override
	public void invokeAnalysis() {
		// The command handler dispatches through AnalysisRequestSource (#43).
	}

	@Override
	public ProjectOrDomainEntity getAnalysisTarget() {
		return getModelRelationship();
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
		for (ProjectOrDomainEntity e : java.util.Arrays.asList(relationship, from, to)) {
			if (e != null && e.getProjectOrDomain() instanceof Project project) {
				return project;
			}
		}
		return null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(ModelRelationship.class, "Edit");
	}
}
