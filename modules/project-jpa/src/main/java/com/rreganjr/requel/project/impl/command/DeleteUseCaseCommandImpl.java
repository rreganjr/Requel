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

import com.rreganjr.platform.command.CascadeAuthorizable;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.RemoveAnnotationFromAnnotatableCommand;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.DeleteUseCaseCommand;
import com.rreganjr.requel.project.command.DeleteScenarioCommand;
import com.rreganjr.requel.project.command.DeleteScenarioStepCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.RemoveActorFromActorContainerCommand;
import com.rreganjr.requel.project.command.RemoveGoalFromGoalContainerCommand;
import com.rreganjr.requel.project.command.RemoveStoryFromStoryContainerCommand;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;

/**
 * Delete a usecase from a project, cleaning up references from other project
 * entities, usecase relations and annotations.
 * 
 * @author ron
 */
@Controller("deleteUseCaseCommand")
@Scope("prototype")
public class DeleteUseCaseCommandImpl extends AbstractDeleteProjectEntityCommand implements
		DeleteUseCaseCommand, ProjectScopedCommand, AuthorizableCommand {

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(com.rreganjr.requel.project.UseCase.class, "Delete");
	}

	private UseCase usecase;

	/**
	 * @param assistantManager
	 * @param userRepository
	 * @param projectRepository
	 * @param projectCommandFactory
	 * @param annotationCommandFactory
	 * @param commandHandler
	 */
	@Autowired
	public DeleteUseCaseCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public void setUseCase(UseCase usecase) {
		this.usecase = usecase;
	}

	protected UseCase getUseCase() {
		return usecase;
	}

	@Override
	public void execute() throws Exception {
		UseCase usecase = getRepository().get(getUseCase());
		// #296: refuse before touching anything if the caller read an older version.
		refuseStaleDelete(UseCase.class, usecase, usecase.getVersion());
		User editedBy = getRepository().get(getEditedBy());
		Set<Annotation> annotations = new HashSet<Annotation>(usecase.getAnnotations());
		for (Annotation annotation : annotations) {
			RemoveAnnotationFromAnnotatableCommand removeAnnotationFromAnnotatableCommand = CascadeAuthorizable.cascade(this,
					getAnnotationCommandFactory().newRemoveAnnotationFromAnnotatableCommand());
			removeAnnotationFromAnnotatableCommand.setEditedBy(editedBy);
			removeAnnotationFromAnnotatableCommand.setAnnotatable(usecase);
			removeAnnotationFromAnnotatableCommand.setAnnotation(annotation);
			getCommandHandler().execute(removeAnnotationFromAnnotatableCommand);
		}
		// remove this entity as a referer to any terms
		// #386: by native delete; removing from the @ManyToAny referers set fails in Hibernate.
		getProjectRepository().removeGlossaryTermReferer(null, usecase);
		// #583: relationships that cite this use case stop citing it; they stay.
		for (com.rreganjr.requel.project.ModelRelationship relationship : usecase.getProjectOrDomain()
				.getModelRelationships()) {
			relationship.getUseCases().removeIf(u -> u.getId().equals(usecase.getId()));
		}
		Set<Actor> actors = new HashSet<Actor>(usecase.getActors());
		actors.add(usecase.getPrimaryActor());
		for (Actor actor : actors) {
			RemoveActorFromActorContainerCommand removeActorFromActorContainerCommand = getProjectCommandFactory()
					.newRemoveActorFromActorContainerCommand();
			removeActorFromActorContainerCommand.setActor(actor);
			removeActorFromActorContainerCommand.setActorContainer(usecase);
			removeActorFromActorContainerCommand.setEditedBy(getEditedBy());
			// #75: a step of this operation, authorized by its permission (CascadeAuthorizable).
			CascadeAuthorizable.cascade(this, removeActorFromActorContainerCommand);
			getCommandHandler().execute(removeActorFromActorContainerCommand);
		}
		Set<Goal> goals = new HashSet<Goal>(usecase.getGoals());
		for (Goal goal : goals) {
			RemoveGoalFromGoalContainerCommand removeGoalFromGoalContainerCommand = getProjectCommandFactory()
					.newRemoveGoalFromGoalContainerCommand();
			removeGoalFromGoalContainerCommand.setGoal(goal);
			removeGoalFromGoalContainerCommand.setGoalContainer(usecase);
			removeGoalFromGoalContainerCommand.setEditedBy(getEditedBy());
			// #75: a step of this operation, authorized by its permission (CascadeAuthorizable).
			CascadeAuthorizable.cascade(this, removeGoalFromGoalContainerCommand);
			getCommandHandler().execute(removeGoalFromGoalContainerCommand);
		}
		Set<Story> stories = new HashSet<Story>(usecase.getStories());
		for (Story story : stories) {
			RemoveStoryFromStoryContainerCommand removeStoryFromStoryContainerCommand = getProjectCommandFactory()
					.newRemoveStoryFromStoryContainerCommand();
			removeStoryFromStoryContainerCommand.setStory(story);
			removeStoryFromStoryContainerCommand.setStoryContainer(usecase);
			removeStoryFromStoryContainerCommand.setEditedBy(getEditedBy());
			// #75: a step of this operation, authorized by its permission (CascadeAuthorizable).
			CascadeAuthorizable.cascade(this, removeStoryFromStoryContainerCommand);
			getCommandHandler().execute(removeStoryFromStoryContainerCommand);
		}
		// #247: capture the use-case's own scenarios (primary + additional) before deleting it. They and
		// their steps are rows in the `scenarios` table that don't go with the use-case row.
		Set<Scenario> ownedScenarios = new HashSet<Scenario>();
		if (usecase.getScenario() != null) {
			ownedScenarios.add(usecase.getScenario());
		}
		ownedScenarios.addAll(usecase.getAdditionalScenarios());

		for (Scenario scenario : getProjectRepository().findScenariosUsedByUseCase(usecase)) {
			// TODO: add command RemoveUsecaseFromScenario
			scenario.getUsingUseCases().remove(usecase);
		}
		// delete the use-case first: removing the use-case row also removes its own
		// use_cases.scenario_id FK value and its usecase_scenarios join rows, so the orphaned
		// scenarios below can then be deleted without FK conflicts.
		usecase.getProjectOrDomain().getUseCases().remove(usecase);
		// #247: clear any annotation link committed since this entity was loaded.
		removeAllAnnotationsBeforeDelete(usecase, editedBy);
		getRepository().delete(usecase);
		// #247: flush so the use-case row (and its usecase_scenarios / usecase_* join rows) are gone
		// before the queries below ask what still uses its scenarios.
		getRepository().flush();

		// #247: now delete the scenarios that belonged only to this use-case, together with their
		// steps. Scenario- and step-rows share the `scenarios` table (single-table inheritance) and
		// the same pods FK, so both must go. Mirror the DeleteProject walk: gather each owned
		// scenario plus any nested scenario-steps, delete plain steps first, then the scenarios.
		Map<Long, Step> ownedScenariosAndSteps = new LinkedHashMap<Long, Step>();
		Deque<Scenario> toExamine = new ArrayDeque<Scenario>();
		for (Scenario ownedScenario : ownedScenarios) {
			Scenario managedScenario = getRepository().get(ownedScenario);
			ownedScenariosAndSteps.put(managedScenario.getId(), managedScenario);
			toExamine.add(managedScenario);
		}
		while (!toExamine.isEmpty()) {
			for (Step step : toExamine.pop().getSteps()) {
				if (ownedScenariosAndSteps.putIfAbsent(step.getId(), step) == null
						&& step instanceof Scenario nested) {
					toExamine.add(nested);
				}
			}
		}
		ownedScenariosAndSteps.keySet().removeAll(usedElsewhere(ownedScenariosAndSteps.keySet()));
		for (Step step : ownedScenariosAndSteps.values()) {
			if (!(step instanceof Scenario)) {
				DeleteScenarioStepCommand deleteStepCommand = getProjectCommandFactory()
						.newDeleteScenarioStepCommand();
				deleteStepCommand.setScenarioStep(step);
				deleteStepCommand.setEditedBy(getEditedBy());
				CascadeAuthorizable.cascade(this, deleteStepCommand);
				getCommandHandler().execute(deleteStepCommand);
			}
		}
		for (Step step : ownedScenariosAndSteps.values()) {
			if (step instanceof Scenario scenario) {
				DeleteScenarioCommand deleteScenarioCommand = getProjectCommandFactory()
						.newDeleteScenarioCommand();
				deleteScenarioCommand.setScenario(scenario);
				deleteScenarioCommand.setEditedBy(getEditedBy());
				CascadeAuthorizable.cascade(this, deleteScenarioCommand);
				getCommandHandler().execute(deleteScenarioCommand);
			}
		}
	}

	/**
	 * #701: the ones of these scenarios and steps that must stay, because something that isn't being
	 * deleted uses them: another use case, a story, another scenario, or one of these that stays itself.
	 */
	private Set<Long> usedElsewhere(Set<Long> scenarioAndStepIds) {
		Set<Long> kept = getProjectRepository().findScenarioIdsUsedByUseCasesOrStories(scenarioAndStepIds);
		Map<Long, Set<Long>> users = getProjectRepository().findUsingScenarioIds(scenarioAndStepIds);
		boolean foundMore = true;
		while (foundMore) {
			foundMore = false;
			for (Map.Entry<Long, Set<Long>> entry : users.entrySet()) {
				if (entry.getValue().stream()
						.anyMatch(user -> kept.contains(user) || !scenarioAndStepIds.contains(user))) {
					foundMore |= kept.add(entry.getKey());
				}
			}
		}
		return kept;
	}

	@Override
	public Project getProject() {
		if (usecase != null && usecase.getProjectOrDomain() instanceof Project project) return project;
		return null;
	}

}
