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

import java.util.List;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.validator.EntityValidationException;
import com.rreganjr.platform.command.CascadeAuthorizable;
import java.util.HashSet;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.NoSuchPositionException;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.DeletePositionCommand;
import com.rreganjr.requel.annotation.command.RemoveAnnotationFromAnnotatableCommand;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorContainer;
import com.rreganjr.requel.project.ActorUse;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.DeleteActorCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.command.RemoveGoalFromGoalContainerCommand;
import com.rreganjr.requel.project.command.RemoveActorFromActorContainerCommand;
import com.rreganjr.requel.project.impl.AddActorPosition;
import com.rreganjr.requel.project.impl.StepImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;

/**
 * Delete a actor from a project, cleaning up references from other project
 * entities, actor relations and annotations.
 * 
 * @author ron
 */
@Controller("deleteActorCommand")
@Scope("prototype")
public class DeleteActorCommandImpl extends AbstractDeleteProjectEntityCommand implements
		DeleteActorCommand, AuthorizableCommand, ProjectScopedCommand {

	private Actor actor;

	/**
	 * @param assistantManager
	 * @param userRepository
	 * @param projectRepository
	 * @param projectCommandFactory
	 * @param annotationCommandFactory
	 * @param commandHandler
	 */
	@Autowired
	public DeleteActorCommandImpl(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public void setActor(Actor actor) {
		this.actor = actor;
	}

	protected Actor getActor() {
		return actor;
	}

	@Override
	public void execute() throws Exception {
		Actor actor = getRepository().get(getActor());
		// #296: refuse before touching anything if the caller read an older version.
		refuseStaleDelete(Actor.class, actor, actor.getVersion());
		// #630: from what the use cases and stories say, since the actor's referers can lack one. An
		// actor that some item still had as its primary actor was then reported deleted and wasn't.
		List<ActorUse> uses = getProjectRepository().findActorUses(actor.getProjectOrDomain(), actor);
		for (ActorUse use : uses) {
			if (use.primary() && ActorUse.USE_CASE.equals(use.entityType())) {
				// #341: a validation error (INVALID_INPUT, 422) rather than a RuntimeException,
				// which callers saw as a server failure.
				throw EntityValidationException.validationFailed(Actor.class, "actorId",
						"The actor \"" + actor.getDescription() + "\" is the primary actor for \"UseCase: "
								+ use.name()
								+ "\" and cannot be deleted unless the use case is deleted first.");
			}
		}
		User editedBy = getRepository().get(getEditedBy());
		// #583: the relationships at this actor go with it.
		deleteRelationshipsAt(actor, editedBy);
		// #468: a step whose role names this actor goes back to plain wording ("Operator ends the
		// room"), so it keeps its meaning; refused if that wording is already another step's name.
		releaseStepsNamingActor(actor);

		// #247: the former "proactive" native DELETE FROM annotation_annotatable WHERE
		// annotatable_id = ? that lived here was removed. It full-scanned and X-locked the
		// whole join table (no index on annotatable_id; two concurrent actor deletes
		// deadlocked each other in the e2e suite) and, lacking annotatable_type, also unlinked
		// every other entity type sharing the actor's numeric id. The typed, index-backed
		// sweep now runs in removeAllAnnotationsBeforeDelete() right before delete(actor).

		Set<Annotation> annotations = new HashSet<Annotation>(actor.getAnnotations());
		for (Annotation annotation : annotations) {
			RemoveAnnotationFromAnnotatableCommand removeAnnotationFromAnnotatableCommand = CascadeAuthorizable.cascade(this,
					getAnnotationCommandFactory().newRemoveAnnotationFromAnnotatableCommand());
			removeAnnotationFromAnnotatableCommand.setEditedBy(editedBy);
			removeAnnotationFromAnnotatableCommand.setAnnotatable(actor);
			removeAnnotationFromAnnotatableCommand.setAnnotation(annotation);
			getCommandHandler().execute(removeAnnotationFromAnnotatableCommand);
		}
		// remove this entity as a referer to any terms
		// #386: by native delete; removing from the @ManyToAny referers set fails in Hibernate.
		getProjectRepository().removeGlossaryTermReferer(null, actor);
		// #247: an actor is a GoalContainer (actor_goals). Detach its goals first, or each goal's
		// @ManyToAny referers (goals_goalcontainers, no DB FK) keeps pointing at the deleted
		// actor and a later DeleteGoal merge()s a removed container.
		Set<Goal> heldGoals = new HashSet<Goal>(actor.getGoals());
		for (Goal goal : heldGoals) {
			RemoveGoalFromGoalContainerCommand removeGoalFromGoalContainerCommand = getProjectCommandFactory()
					.newRemoveGoalFromGoalContainerCommand();
			removeGoalFromGoalContainerCommand.setEditedBy(editedBy);
			CascadeAuthorizable.cascade(this, removeGoalFromGoalContainerCommand);
			removeGoalFromGoalContainerCommand.setGoal(goal);
			removeGoalFromGoalContainerCommand.setGoalContainer(actor);
			getCommandHandler().execute(removeGoalFromGoalContainerCommand);
		}
		Set<ActorContainer> actorReferers = new HashSet<ActorContainer>(actor.getReferers());
		for (ActorUse use : uses) {
			if (ActorUse.USE_CASE.equals(use.entityType())) {
				actorReferers.add(getProjectRepository().findById(UseCase.class, use.id()));
			} else {
				Story story = getProjectRepository().findById(Story.class, use.id());
				if (use.primary()) {
					// A story doesn't need a primary actor, so it is left without one.
					story.setPrimaryActor(null);
				}
				actorReferers.add(story);
			}
		}
		for (ActorContainer actorContainer : actorReferers) {
			RemoveActorFromActorContainerCommand removeActorFromActorContainerCommand = getProjectCommandFactory()
					.newRemoveActorFromActorContainerCommand();
			removeActorFromActorContainerCommand.setEditedBy(editedBy);
			// #75: a step of this operation, authorized by its permission (CascadeAuthorizable).
			CascadeAuthorizable.cascade(this, removeActorFromActorContainerCommand);
			removeActorFromActorContainerCommand.setActor(actor);
			removeActorFromActorContainerCommand.setActorContainer(actorContainer);
			getCommandHandler().execute(removeActorFromActorContainerCommand);
		}
		try {
			AddActorPosition actorPosition = getProjectRepository().findAddActorPosition(
					actor.getProjectOrDomain(), actor.getName());
			DeletePositionCommand deletePositionCommand = getAnnotationCommandFactory()
					.newDeletePositionCommand();
			deletePositionCommand.setEditedBy(getEditedBy());
			deletePositionCommand.setPosition(actorPosition);
			// #75: a step of this operation, authorized by its permission (CascadeAuthorizable).
			CascadeAuthorizable.cascade(this, deletePositionCommand);
			getCommandHandler().execute(deletePositionCommand);
		} catch (NoSuchPositionException e) {
		}

		// Ensure all relationship rows are flushed before deleting the actor so FK
		// constraints on annotation_annotatable (and others) don't block the delete.
		getRepository().flush();

		actor.getProjectOrDomain().getActors().remove(actor);
		// #247: clear any annotation link committed since this entity was loaded.
		removeAllAnnotationsBeforeDelete(actor, editedBy);
		getRepository().delete(actor);
	}

	private void releaseStepsNamingActor(Actor actor) {
		List<Step> steps = getProjectRepository().findStepsNamingActor(actor);
		for (Step step : steps) {
			String wording = StepNames.render(step, null);
			try {
				Step existing = getProjectRepository()
						.findStepByProjectOrDomainAndName(step.getProjectOrDomain(), wording);
				if (!existing.equals(step)) {
					throw EntityValidationException.validationFailed(Actor.class, "actorId",
							"The actor \"" + actor.getName() + "\" is named by \"" + wording
									+ "\", which would go back to plain wording on delete, but "
									+ (existing instanceof Scenario ? "scenario " : "step ")
									+ existing.getId() + " already has that name. Change one of"
									+ " them first.");
				}
			} catch (NoSuchEntityException e) {
				// The wording is free.
			}
			StepImpl impl = (StepImpl) org.hibernate.Hibernate.unproxy(step);
			impl.setName(wording);
			impl.setActorRole(null);
		}
	}

	@Override
	public Project getProject() {
		if (actor != null && actor.getProjectOrDomain() instanceof Project project) return project;
		return null;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(Actor.class, "Delete");
	}
}
