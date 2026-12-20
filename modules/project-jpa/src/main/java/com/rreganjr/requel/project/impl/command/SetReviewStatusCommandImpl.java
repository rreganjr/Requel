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
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ReviewStatus;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.SetReviewStatusCommand;
import com.rreganjr.requel.project.impl.AbstractReviewableEntity;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;

/** #501: Draft ↔ In review. Needs Edit on the entity's type. */
@Controller("setReviewStatusCommand")
@Scope("prototype")
public class SetReviewStatusCommandImpl extends AbstractReviewCommand implements SetReviewStatusCommand {

	private ReviewStatus status;

	@Autowired
	public SetReviewStatusCommandImpl(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public void setStatus(ReviewStatus status) {
		this.status = status;
	}

	@Override
	public ReviewStatus getStatus() {
		return status;
	}

	@Override
	protected String requiredPermission() {
		return "Edit";
	}

	@Override
	protected void change(AbstractReviewableEntity entity) {
		if (status == null || status == ReviewStatus.Approved) {
			throw new IllegalArgumentException(
					"status must be Draft or InReview; use Approve to approve");
		}
		if (entity.getReviewStatus() == ReviewStatus.Approved) {
			throw new IllegalArgumentException(
					"\"" + entity.getName() + "\" is approved; use RevokeApproval to change its status");
		}
		entity.setReviewStatus(status);
	}
}
