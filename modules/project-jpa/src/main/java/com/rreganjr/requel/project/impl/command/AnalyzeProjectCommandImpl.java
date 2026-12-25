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
package com.rreganjr.requel.project.impl.command;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.SwitchableAssistantCatalog;
import com.rreganjr.requel.project.command.AnalyzeProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/**
 * Issue #268: see {@link AnalyzeProjectCommand}. {@link #execute()} only checks that the project
 * exists; the analysis is queued by the command handler once this command has succeeded.
 */
@Controller("analyzeProjectCommand")
@Scope("prototype")
public class AnalyzeProjectCommandImpl extends AbstractProjectCommand
		implements AnalyzeProjectCommand, AuthorizableCommand {

	private Project project;
	private User editedBy;
	private List<String> assistantIds;
	private List<String> selection;
	private SwitchableAssistantCatalog catalog;

	@Autowired
	public AnalyzeProjectCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Autowired(required = false)
	public void setCatalog(SwitchableAssistantCatalog catalog) {
		this.catalog = catalog;
	}

	@Override
	public void setProject(Project project) {
		this.project = project;
	}

	@Override
	public Project getProject() {
		return project;
	}

	@Override
	public void setAssistantIds(List<String> assistantIds) {
		this.assistantIds = assistantIds;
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
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(Annotation.class, "Edit");
	}

	@Override
	public void execute() throws Exception {
		if (project == null) {
			throw EntityValidationException.emptyRequiredProperty(Project.class, null, "project",
					EntityExceptionActionType.Updating);
		}
		project = getProjectRepository().get(project);
		selection = assistantIds == null ? null : validSelection();
	}

	/**
	 * Issue #638: the requested checks, each once. An empty list is refused rather than read as
	 * "the defaults", which is what leaving it out means.
	 */
	private List<String> validSelection() {
		if (assistantIds.isEmpty()) {
			throw invalidSelection("choose at least one check to run");
		}
		List<String> eligible = catalog == null ? List.of()
				: catalog.automaticChecks(project.getId()).stream()
						.map(SwitchableAssistantCatalog.SwitchableAssistant::assistantId).toList();
		Set<String> chosen = new LinkedHashSet<>();
		for (String assistantId : assistantIds) {
			if (assistantId == null || assistantId.isBlank()) {
				throw invalidSelection("a check id can't be blank");
			}
			if (!eligible.contains(assistantId)) {
				throw invalidSelection("\"" + assistantId + "\" is not one of the project's automatic"
						+ " checks: " + String.join(", ", eligible));
			}
			chosen.add(assistantId);
		}
		return List.copyOf(chosen);
	}

	private static EntityValidationException invalidSelection(String message) {
		return EntityValidationException.validationFailed(Project.class, "assistantIds", message);
	}

	@Override
	public Project getAnalysisProject() {
		return project;
	}

	@Override
	public User getAnalysisTriggeredBy() {
		return editedBy;
	}

	@Override
	public Optional<List<String>> getAnalysisSelection() {
		return Optional.ofNullable(selection);
	}
}
