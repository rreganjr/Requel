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
package com.rreganjr.requel.command;

import java.sql.SQLException;

import org.hibernate.Hibernate;
import org.hibernate.exception.LockTimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.stereotype.Component;

import com.rreganjr.command.Command;
import com.rreganjr.command.RetryGuard;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.AssistantProjectGate;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;

import jakarta.persistence.Entity;
import jakarta.persistence.EntityManager;

/**
 * #659: a retried command takes its project's lock first, the one every assistant run takes before it
 * saves its findings (#279). It waits for a run that is saving, and the next one waits for it, so it
 * can't lose to the assistants a second time. Only for a retry: taking it every time would make all
 * the edits in a project wait for each other.
 */
@Component("projectRetryGuard")
public class ProjectRetryGuard implements RetryGuard {

	private static final Logger log = LoggerFactory.getLogger(ProjectRetryGuard.class);

	private final AssistantProjectGate projectGate;
	private final EntityManager entityManager;

	public ProjectRetryGuard(AssistantProjectGate projectGate, EntityManager entityManager) {
		this.projectGate = projectGate;
		this.entityManager = entityManager;
	}

	/**
	 * A web request has one session for all its attempts (open-in-view), and the authorization check
	 * reads the project into it before the lock is taken. Nothing is unsaved in it at either point.
	 */
	@Override
	public void forget() {
		entityManager.clear();
	}

	@Override
	public Object current(Object value) {
		Object entity = Hibernate.unproxy(EntityProxyInterceptor.unwrap(value));
		if (entity == null || AnnotationUtils.findAnnotation(entity.getClass(), Entity.class) == null) {
			return value;
		}
		Object id = entityManager.getEntityManagerFactory().getPersistenceUnitUtil().getIdentifier(entity);
		Object current = id == null ? null : Hibernate.unproxy(entityManager.find(entity.getClass(), id));
		if (current == null) {
			return value; // not saved yet, or deleted meanwhile: the command finds that out itself
		}
		if (EntityProxyInterceptor.isEntityProxy(value)) {
			// The wrapper reads what isn't loaded when it is asked for it, so keep it.
			EntityProxyInterceptor.replaceEntity(value, current);
			return value;
		}
		// Read without a session, it couldn't load anything more. The command keeps the one it has until
		// its transaction starts.
		return entityManager.contains(current) ? current : value;
	}

	@Override
	public Runnable lock(Command command) {
		Long projectId = projectId(command);
		return projectId == null ? null : () -> {
			if (projectGate.acquire(EntityRef.of("Project", projectId)) == AssistantProjectGate.State.BUSY) {
				// The failed statement has already doomed this transaction, so stop here. The cause says
				// it was a wait, which isn't retried.
				throw EntityLockException.concurrentUpdate(
						new LockTimeoutException("could not lock Project#" + projectId,
								new SQLException("lock wait timeout"), null),
						Project.class, null, EntityExceptionActionType.Updating);
			}
			// A project that is gone: the command fails by itself and says so.
		};
	}

	private static Long projectId(Command command) {
		if (!(command instanceof ProjectScopedCommand scoped)) {
			return null;
		}
		try {
			Project project = scoped.getProject();
			return project == null ? null : project.getId();
		} catch (RuntimeException e) {
			log.debug("no project to lock for {}: {}", command.getClass().getSimpleName(), e.toString());
			return null;
		}
	}
}
