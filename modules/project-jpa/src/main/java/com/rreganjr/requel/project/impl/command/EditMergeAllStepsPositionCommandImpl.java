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
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.impl.command.EditPositionCommandImpl;
import com.rreganjr.requel.project.StepMerge;
import com.rreganjr.requel.project.command.EditMergeAllStepsPositionCommand;
import com.rreganjr.requel.project.impl.MergeAllStepsPosition;

/**
 * #613: create or edit a {@link MergeAllStepsPosition}. An issue has at most one, so with no
 * position given the one on the issue is updated: a re-run of the step-sequence check updates it
 * in place.
 */
@Controller("editMergeAllStepsPositionCommand")
@Scope("prototype")
public class EditMergeAllStepsPositionCommandImpl extends EditPositionCommandImpl implements
		EditMergeAllStepsPositionCommand {

	private List<StepMerge> merges = List.of();

	@Autowired
	public EditMergeAllStepsPositionCommandImpl(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory, AnnotationRepository repository) {
		super(commandHandler, annotationCommandFactory, repository);
	}

	@Override
	public void setMerges(List<StepMerge> merges) {
		this.merges = List.copyOf(merges);
	}

	@Override
	public void execute() throws Exception {
		User editedBy = getRepository().get(getEditedBy());
		Issue issue = getRepository().get(getIssue());
		MergeAllStepsPosition position = (org.hibernate.Hibernate.unproxy(super.getPosition())
				instanceof MergeAllStepsPosition given) ? given : null;
		if (position == null && issue != null) {
			position = existingMergeAll(issue);
		}
		if (position == null) {
			position = getRepository().persist(new MergeAllStepsPosition(getText(), editedBy, merges));
		} else {
			position.setText(getText());
			position.setMerges(merges);
			position = getRepository().merge(position);
		}
		if (issue != null) {
			position.getIssues().add(issue);
		}
		setPosition(position);
		// add the position to the issue after it has been merged so that if it is a proxy it
		// will be unwrapped by the framework.
		if (issue != null) {
			issue.getPositions().add(position);
			setIssue(issue);
		}
	}

	private MergeAllStepsPosition existingMergeAll(Issue issue) {
		for (Position candidate : issue.getPositions()) {
			if (org.hibernate.Hibernate.unproxy(candidate) instanceof MergeAllStepsPosition mergeAll) {
				return mergeAll;
			}
		}
		return null;
	}
}
