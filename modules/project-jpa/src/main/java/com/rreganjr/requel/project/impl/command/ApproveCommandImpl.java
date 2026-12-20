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

import java.util.Date;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.ApprovalBlockedException;
import com.rreganjr.requel.project.ApprovalBlockers;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Reviewable;
import com.rreganjr.requel.project.command.ApproveCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.AbstractReviewableEntity;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;

/**
 * #501: approve the entity as it now reads, recording the approver, the time and a fingerprint of
 * the wording. Re-approving (a changed approval, say) replaces the record. Needs Approve on the
 * entity's type; refused while a must-resolve issue on it (or, for a scenario, on a step) is open.
 */
@Controller("approveCommand")
@Scope("prototype")
public class ApproveCommandImpl extends AbstractReviewCommand implements ApproveCommand {

	@Autowired
	public ApproveCommandImpl(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	protected String requiredPermission() {
		return "Approve";
	}

	@Override
	protected void change(AbstractReviewableEntity entity) {
		Reviewable reviewable = (Reviewable) entity;
		List<ApprovalBlockers.Blocker> blockers = ApprovalBlockers.of(reviewable);
		if (!blockers.isEmpty()) {
			throw new ApprovalBlockedException(reviewable, blockers);
		}
		User approver = getRepository().get(getEditedBy());
		entity.approve(approver, new Date());
	}
}
