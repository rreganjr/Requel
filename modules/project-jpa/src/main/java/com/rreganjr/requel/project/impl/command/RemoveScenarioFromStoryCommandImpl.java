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
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.command.RemoveScenarioFromStoryCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.ScenarioImpl;
import com.rreganjr.requel.project.impl.StoryImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.EntityValidationException;

/**
 * #578: removes a scenario from the ones that realize a story. The scenario itself stays; removing one
 * the story doesn't have changes nothing.
 */
@Controller("removeScenarioFromStoryCommand")
@Scope("prototype")
public class RemoveScenarioFromStoryCommandImpl extends AbstractEditProjectCommand
		implements RemoveScenarioFromStoryCommand, ProjectScopedCommand, AuthorizableCommand {

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(Story.class, "Edit");
	}

	@Autowired
	public RemoveScenarioFromStoryCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	private Story story;
	private Scenario scenario;

	@Override public Story getStory() { return story; }
	@Override public void setStory(Story story) { this.story = story; }
	@Override public Scenario getScenario() { return scenario; }
	@Override public void setScenario(Scenario scenario) { this.scenario = scenario; }

	@Override
	public void execute() {
		StoryImpl storyImpl = (StoryImpl) getProjectRepository().get(getStory());
		ScenarioImpl scenarioImpl = (ScenarioImpl) getProjectRepository().get(getScenario());
		if (!storyImpl.getProjectOrDomain().getId().equals(scenarioImpl.getProjectOrDomain().getId())) {
			throw EntityValidationException.validationFailed(Story.class, "scenarioId",
					"\"" + scenarioImpl.getName() + "\" is in another project than the story \""
							+ storyImpl.getName() + "\".");
		}
		Long scenarioId = scenarioImpl.getId();
		storyImpl.getScenarios().removeIf(s -> scenarioId.equals(s.getId()));
		getRepository().merge(storyImpl);
		setStory(storyImpl);
		setScenario(scenarioImpl);
	}

	@Override
	public Project getProject() {
		if (story != null && story.getProjectOrDomain() instanceof Project project) return project;
		if (scenario != null && scenario.getProjectOrDomain() instanceof Project project) return project;
		return null;
	}
}
