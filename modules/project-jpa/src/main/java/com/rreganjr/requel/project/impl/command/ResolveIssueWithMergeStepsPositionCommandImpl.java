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

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.StepMerge;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.MergeStepsPosition;

/** Issue #472: resolve the step-sequence issue on a scenario by merging two of its steps. */
@Controller("resolveIssueWithMergeStepsPositionCommand")
@Scope("prototype")
public class ResolveIssueWithMergeStepsPositionCommandImpl extends AbstractResolveIssueByMergingStepsCommand {

	@Autowired
	public ResolveIssueWithMergeStepsPositionCommandImpl(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory,
			ProjectCommandFactory projectCommandFactory, AnnotationRepository repository) {
		super(commandHandler, annotationCommandFactory, projectCommandFactory, repository);
	}

	@Override
	protected MergeStepsPosition getPosition() {
		return (MergeStepsPosition) org.hibernate.Hibernate.unproxy(super.getPosition());
	}

	@Override
	protected List<StepMerge> getMerges() {
		MergeStepsPosition position = getPosition();
		return List.of(new StepMerge(position.getProposedName(), position.getExpectedName(),
				position.getExpectedSecondName()));
	}
}
