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
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineRecorder;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.command.CreateBaselineCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;

/**
 * #500: see {@link CreateBaselineCommand}. The export, hashing and storing are the
 * {@link BaselineRecorder}'s, which the daily job and the import's PRE_IMPORT baseline share.
 */
@Controller("createBaselineCommand")
@Scope("prototype")
public class CreateBaselineCommandImpl extends AbstractBaselineCommand
		implements CreateBaselineCommand {

	private String name;
	private Baseline baseline;
	private BaselineRecorder baselineRecorder;

	@Autowired
	public CreateBaselineCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Autowired
	public void setBaselineRecorder(BaselineRecorder baselineRecorder) {
		this.baselineRecorder = baselineRecorder;
	}

	@Override
	public void setName(String name) {
		this.name = name;
	}

	@Override
	public Baseline getBaseline() {
		return baseline;
	}

	@Override
	public void execute() throws Exception {
		requireProject(EntityExceptionActionType.Creating);
		String trimmed = requireName(name, EntityExceptionActionType.Creating);
		baseline = baselineRecorder.take(getProject(), BaselineTrigger.MANUAL, trimmed,
				getEditedBy());
	}
}
