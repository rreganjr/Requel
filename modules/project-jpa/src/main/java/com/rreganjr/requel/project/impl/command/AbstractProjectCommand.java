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

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.RemoveAllAnnotationsFromAnnotatableCommand;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.command.AbstractUserCommand;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.CascadeAuthorizable;

/**
 * @author ron
 */
public abstract class AbstractProjectCommand extends AbstractUserCommand
		implements CascadeAuthorizable {

	private AuthorizableCommand authorizingCommand;

	/** #75: the command this one is a step of, or null when it runs on its own. */
	@Override
	public AuthorizableCommand getAuthorizingCommand() {
		return authorizingCommand;
	}

	@Override
	public void setAuthorizingCommand(AuthorizableCommand authorizingCommand) {
		this.authorizingCommand = authorizingCommand;
	}

	private final CommandHandler commandHandler;
	private final ProjectCommandFactory projectCommandFactory;
	private final AnnotationCommandFactory annotationCommandFactory;
	private final ProjectRepository projectRepository;
	private final AssistantFacade assistantManager;

	protected AbstractProjectCommand(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(userRepository);
		this.assistantManager = assistantManager;
		this.projectRepository = projectRepository;
		this.projectCommandFactory = projectCommandFactory;
		this.annotationCommandFactory = annotationCommandFactory;
		this.commandHandler = commandHandler;
	}

	protected ProjectRepository getProjectRepository() {
		return projectRepository;
	}

	protected AssistantFacade getAssistantManager() {
		return assistantManager;
	}

	protected ProjectCommandFactory getProjectCommandFactory() {
		return projectCommandFactory;
	}

	protected AnnotationCommandFactory getAnnotationCommandFactory() {
		return annotationCommandFactory;
	}

	/**
	 * #583: delete every relationship with {@code end} (an actor or a solution element) at either
	 * end, as steps of this command, before the end itself goes.
	 */
	protected void deleteRelationshipsAt(com.rreganjr.requel.project.ProjectOrDomainEntity end,
			com.rreganjr.platform.identity.User editedBy) throws Exception {
		String type = com.rreganjr.requel.project.ModelRelationshipEnds.typeOf(end);
		java.util.List<com.rreganjr.requel.project.ModelRelationship> doomed = new java.util.ArrayList<>();
		for (com.rreganjr.requel.project.ModelRelationship relationship : end.getProjectOrDomain()
				.getModelRelationships()) {
			if (isEnd(relationship.getFrom(), end, type) || isEnd(relationship.getTo(), end, type)) {
				doomed.add(relationship);
			}
		}
		for (com.rreganjr.requel.project.ModelRelationship relationship : doomed) {
			com.rreganjr.requel.project.command.DeleteModelRelationshipCommand delete = getProjectCommandFactory()
					.newDeleteModelRelationshipCommand();
			delete.setEditedBy(editedBy);
			com.rreganjr.platform.command.CascadeAuthorizable.cascade(this, delete);
			delete.setModelRelationship(relationship);
			getCommandHandler().execute(delete);
		}
	}

	private static boolean isEnd(com.rreganjr.requel.project.ProjectOrDomainEntity candidate,
			com.rreganjr.requel.project.ProjectOrDomainEntity end, String type) {
		return candidate != null && candidate.getId() != null && candidate.getId().equals(end.getId())
				&& type != null && type.equals(com.rreganjr.requel.project.ModelRelationshipEnds.typeOf(candidate));
	}

	protected CommandHandler getCommandHandler() {
		return commandHandler;
	}

	private com.rreganjr.requel.project.IgnoredFindingStore ignoredFindingStore;

	/**
	 * Issue #320: setter-injected so the many subclass constructors don't change; commands are
	 * created through the application context, so every project command gets it. Null in unit
	 * tests that construct a command directly.
	 */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setIgnoredFindingStore(
			com.rreganjr.requel.project.IgnoredFindingStore ignoredFindingStore) {
		this.ignoredFindingStore = ignoredFindingStore;
	}

	protected com.rreganjr.requel.project.IgnoredFindingStore getIgnoredFindingStore() {
		return ignoredFindingStore;
	}

	private com.rreganjr.requel.project.ProvenanceStore provenanceStore;
	private com.rreganjr.requel.project.ProjectAssistantDefinitions assistantDefinitions;
	private com.rreganjr.requel.project.ProjectAssistantSettingsStore assistantSettingsStore;

	/**
	 * Issue #371: setter-injected for the same reason as the ignored-finding store. Null in unit
	 * tests that construct a command directly.
	 */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setAssistantDefinitions(
			com.rreganjr.requel.project.ProjectAssistantDefinitions assistantDefinitions) {
		this.assistantDefinitions = assistantDefinitions;
	}

	protected com.rreganjr.requel.project.ProjectAssistantDefinitions getAssistantDefinitions() {
		return assistantDefinitions;
	}

	/** Issue #371: likewise. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setAssistantSettingsStore(
			com.rreganjr.requel.project.ProjectAssistantSettingsStore assistantSettingsStore) {
		this.assistantSettingsStore = assistantSettingsStore;
	}

	protected com.rreganjr.requel.project.ProjectAssistantSettingsStore getAssistantSettingsStore() {
		return assistantSettingsStore;
	}

	/**
	 * Issue #272: setter-injected for the same reason as the ignored-finding store. Null in unit
	 * tests that construct a command directly.
	 */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setProvenanceStore(com.rreganjr.requel.project.ProvenanceStore provenanceStore) {
		this.provenanceStore = provenanceStore;
	}

	protected com.rreganjr.requel.project.ProvenanceStore getProvenanceStore() {
		return provenanceStore;
	}

	/**
	 * #247: the last step before {@code getRepository().delete(entity)} in every
	 * project-entity delete. Unlinks the entity from every annotation using the
	 * database's current state (index-backed native deletes) and deletes the
	 * annotations left orphaned, so an annotation a background assistant linked to
	 * the entity after this command loaded it cannot fail the delete with a
	 * {@code <table>_annotations} foreign-key violation. Runs as a step of the delete,
	 * authorized by the delete's own permission (#75).
	 *
	 * @param entity
	 *            the managed entity about to be deleted.
	 * @param editedBy
	 *            the acting user.
	 * @throws Exception
	 */
	protected void removeAllAnnotationsBeforeDelete(Annotatable entity, User editedBy)
			throws Exception {
		// Issue #320: the entity's ignored findings go with it. They are keyed by entity type and
		// id, like the assistant findings, so nothing else would ever remove them.
		if (ignoredFindingStore != null
				&& entity instanceof com.rreganjr.requel.project.ProjectOrDomainEntity projectEntity) {
			ignoredFindingStore.deleteForTarget(
					projectEntity.getProjectOrDomainEntityInterface().getSimpleName(),
					projectEntity.getId());
		}
		// Issue #272: so do its source links, keyed the same way.
		if (provenanceStore != null
				&& entity instanceof com.rreganjr.requel.project.ProjectOrDomainEntity projectEntity) {
			provenanceStore.deleteForTarget(
					projectEntity.getProjectOrDomainEntityInterface().getSimpleName(),
					projectEntity.getId());
		}
		RemoveAllAnnotationsFromAnnotatableCommand command = getAnnotationCommandFactory()
				.newRemoveAllAnnotationsFromAnnotatableCommand();
		command.setAnnotatable(entity);
		command.setEditedBy(editedBy);
		CascadeAuthorizable.cascade(this, command);
		getCommandHandler().execute(command);
	}
}
