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

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.Reviewable;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.ReviewCommand;
import com.rreganjr.requel.project.impl.AbstractReviewableEntity;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;

/**
 * #501: the shared part of SetReviewStatus, Approve and RevokeApproval: the entity, the
 * optimistic-lock check and the authorization on the entity's own type. A status change is not a
 * wording change, so none of them asks for analysis.
 */
public abstract class AbstractReviewCommand extends AbstractEditProjectCommand
		implements ReviewCommand, ProjectScopedCommand, AuthorizableCommand {

	private Reviewable entity;
	private Integer expectedVersion;

	@Autowired
	protected AbstractReviewCommand(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	/** Edit for a status change, Approve for approving and revoking. */
	protected abstract String requiredPermission();

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		// The catalog asks a command created with no input; the inputs' @CommandDescription
		// states the real, per-type requirement for it.
		Class<?> type = entity == null ? Reviewable.class : entity.getProjectOrDomainEntityInterface();
		return new RequiresStakeholderPermission(type, requiredPermission());
	}

	@Override
	public void setEntity(Reviewable entity) {
		this.entity = entity;
	}

	@Override
	public Reviewable getEntity() {
		return entity;
	}

	@Override
	public void setExpectedVersion(Integer expectedVersion) {
		this.expectedVersion = expectedVersion;
	}

	@Override
	public Project getProject() {
		return entity != null && entity.getProjectOrDomain() instanceof Project project ? project
				: null;
	}

	/** Not final: the commands are proxied beans, and a final method runs on the proxy itself. */
	@Override
	public void execute() throws Exception {
		AbstractReviewableEntity current = (AbstractReviewableEntity) getProjectRepository().get(entity);
		if (expectedVersion != null && expectedVersion.intValue() != current.getVersion()) {
			throw EntityLockException.staleEntity(current.getClass(), current,
					EntityExceptionActionType.Updating);
		}
		change(current);
		setEntity((Reviewable) getRepository().merge(current));
	}

	/** Make the change on the managed entity. */
	protected abstract void change(AbstractReviewableEntity entity) throws Exception;
}
