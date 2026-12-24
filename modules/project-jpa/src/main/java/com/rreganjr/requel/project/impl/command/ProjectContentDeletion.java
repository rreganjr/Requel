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

import java.util.HashSet;
import java.util.Set;

import com.rreganjr.command.Command;
import com.rreganjr.platform.command.CascadeAuthorizable;
import com.rreganjr.platform.command.EditCommand;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.command.DeleteAnnotationGroupCommand;
import com.rreganjr.requel.annotation.command.RemoveAnnotationFromAnnotatableCommand;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectTeam;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.DeleteActorCommand;
import com.rreganjr.requel.project.command.DeleteGlossaryTermCommand;
import com.rreganjr.requel.project.command.DeleteGoalCommand;
import com.rreganjr.requel.project.command.DeleteReportGeneratorCommand;
import com.rreganjr.requel.project.command.DeleteScenarioCommand;
import com.rreganjr.requel.project.command.DeleteScenarioStepCommand;
import com.rreganjr.requel.project.command.DeleteStakeholderCommand;
import com.rreganjr.requel.project.command.DeleteStoryCommand;
import com.rreganjr.requel.project.command.DeleteUseCaseCommand;
import com.rreganjr.requel.project.impl.UserStakeholderImpl;

/**
 * #610: deletes what a project holds, as steps of the command that asks: a project delete, or a
 * restore over the project, which keeps the project row and imports a baseline into it. Each
 * entity goes through its own {@code Delete*Command}, authorized by the asking command's
 * permission ({@link CascadeAuthorizable}), so there is one tested way to delete an entity.
 *
 * <p>
 * The order survives MySQL's foreign keys (#247): use cases (which delete their own scenarios and
 * steps) before the remaining steps and scenarios, containers before the goals, actors and stories
 * they hold, and glossary terms after the entities that refer to them.
 */
final class ProjectContentDeletion {

	private final AbstractProjectCommand owner;
	private Project project;
	private final User editedBy;

	/**
	 * @param owner    the command the deletes are steps of; it holds the project row's lock
	 * @param project  the managed project
	 * @param editedBy the acting user
	 */
	ProjectContentDeletion(AbstractProjectCommand owner, Project project, User editedBy) {
		this.owner = owner;
		this.project = project;
		this.editedBy = editedBy;
	}

	/**
	 * First, what a project has most of: its annotations and its plain steps, each together. One
	 * command at a time, each re-reading what it touched, they were most of the time a delete took
	 * (#610). What follows still sweeps up one that is added meanwhile.
	 *
	 * <p>
	 * This clears the session, so nothing loaded before it may be used after it.
	 *
	 * @param keptAnnotationIds annotations to leave: the ones on stakeholders that stay
	 * @return the project, read again
	 */
	Project deleteAnnotationsAndSteps(AnnotationRepository annotationRepository,
			Set<Long> keptAnnotationIds) {
		annotationRepository.deleteAnnotations(annotationRepository
				.findAnnotationIdsByGroupingObject(project).stream()
				.filter(id -> !keptAnnotationIds.contains(id)).toList());
		owner.getProjectRepository().deletePlainSteps(project);
		owner.getProjectRepository().flushAndClear();
		project = owner.getProjectRepository().get(project);
		return project;
	}

	/** The requirements: everything but the stakeholders, teams, annotations and settings. */
	void deleteRequirements() throws Exception {
		// 0) #583 Relationships, before the actors, elements and use cases at their ends.
		for (com.rreganjr.requel.project.ModelRelationship relationship : new java.util.ArrayList<>(
				project.getModelRelationships())) {
			com.rreganjr.requel.project.command.DeleteModelRelationshipCommand command =
					owner.getProjectCommandFactory().newDeleteModelRelationshipCommand();
			command.setModelRelationship(relationship);
			executeStep(command);
		}

		// 1) Use-cases first (#247). DeleteUseCase deletes the use-case's own primary and
		// additional scenarios (and their steps) with it: scenarios a use case owns are not
		// reliably reachable from project.getScenarios(), and one that IS also there must
		// not be deleted while usecases.scenario_id / usecase_scenarios still reference it.
		for (UseCase useCase : new HashSet<UseCase>(project.getUseCases())) {
			DeleteUseCaseCommand command = owner.getProjectCommandFactory().newDeleteUseCaseCommand();
			command.setUseCase(useCase);
			executeStep(command);
		}

		// 2) Remaining scenarios and steps. Delete plain (non-scenario) steps first, then
		// every scenario-typed entity (top-level plus any nested as a step).
		// Walk scenarios and their steps via the domain interfaces (the impl's
		// getAllScenariosAndSteps() is not exposed on Project).
		Set<Step> allScenariosAndSteps = new HashSet<Step>(project.getScenarios());
		// Issue #325: plus every step row that carries this project's id, found by query. A step
		// dropped from a scenario's list before #325 was never deleted, so no scenario reaches
		// it, and on MySQL the leftover row's projectordomain_id FK refused the final delete.
		allScenariosAndSteps.addAll(owner.getProjectRepository().findStepsByProjectOrDomain(project));
		java.util.Deque<Scenario> toExamine = new java.util.ArrayDeque<Scenario>(
				project.getScenarios());
		while (!toExamine.isEmpty()) {
			Scenario current = toExamine.pop();
			for (Step step : current.getSteps()) {
				if (allScenariosAndSteps.add(step) && step instanceof Scenario nested) {
					toExamine.add(nested);
				}
			}
		}
		for (Step step : allScenariosAndSteps) {
			if (!(step instanceof Scenario)) {
				DeleteScenarioStepCommand command = owner.getProjectCommandFactory()
						.newDeleteScenarioStepCommand();
				command.setScenarioStep(step);
				executeStep(command);
			}
		}
		Set<Scenario> scenarios = new HashSet<Scenario>(project.getScenarios());
		for (Step step : allScenariosAndSteps) {
			if (step instanceof Scenario scenario) {
				scenarios.add(scenario);
			}
		}
		for (Scenario scenario : scenarios) {
			DeleteScenarioCommand command = owner.getProjectCommandFactory().newDeleteScenarioCommand();
			command.setScenario(scenario);
			executeStep(command);
		}

		// 3) Stories.
		for (Story story : new HashSet<Story>(project.getStories())) {
			DeleteStoryCommand command = owner.getProjectCommandFactory().newDeleteStoryCommand();
			command.setStory(story);
			executeStep(command);
		}

		// 4) Actors.
		for (Actor actor : new HashSet<Actor>(project.getActors())) {
			DeleteActorCommand command = owner.getProjectCommandFactory().newDeleteActorCommand();
			command.setActor(actor);
			executeStep(command);
		}

		// 4b) #582 Solution elements: each system takes its subtree, deepest first.
		for (com.rreganjr.requel.project.SolutionElement element : new java.util.ArrayList<>(
				project.getSolutionElements())) {
			if (element.getParent() != null) {
				continue;
			}
			com.rreganjr.requel.project.command.DeleteSolutionElementCommand command =
					owner.getProjectCommandFactory().newDeleteSolutionElementCommand();
			command.setSolutionElement(element);
			executeStep(command);
		}

		// 5) Goals (containers above have emptied their referer sets).
		for (Goal goal : new HashSet<Goal>(project.getGoals())) {
			DeleteGoalCommand command = owner.getProjectCommandFactory().newDeleteGoalCommand();
			command.setGoal(goal);
			executeStep(command);
		}

		// 6) Glossary terms (after the entities that refer to them).
		for (GlossaryTerm term : new HashSet<GlossaryTerm>(project.getGlossaryTerms())) {
			DeleteGlossaryTermCommand command = owner.getProjectCommandFactory()
					.newDeleteGlossaryTermCommand();
			command.setGlossaryTerm(term);
			executeStep(command);
		}

		// 7) Report generators.
		for (ReportGenerator reportGenerator : new HashSet<ReportGenerator>(
				project.getReportGenerators())) {
			DeleteReportGeneratorCommand command = owner.getProjectCommandFactory()
					.newDeleteReportGeneratorCommand();
			command.setReportGenerator(reportGenerator);
			executeStep(command);
		}
	}

	/**
	 * The stakeholders, user and non-user alike, and then the teams. This severs the project
	 * association only; no User row is ever deleted (see DeleteStakeholder).
	 *
	 * @param kept a stakeholder to leave, out of any team, or null to delete them all
	 */
	void deleteStakeholdersAndTeams(Stakeholder kept) throws Exception {
		if (kept instanceof UserStakeholderImpl keptUser) {
			keptUser.setTeam(null);
		}
		for (Stakeholder stakeholder : new HashSet<Stakeholder>(project.getStakeholders())) {
			if (kept != null && kept.getId().equals(stakeholder.getId())) {
				continue;
			}
			DeleteStakeholderCommand command = owner.getProjectCommandFactory()
					.newDeleteStakeholderCommand();
			command.setStakeholder(stakeholder);
			executeStep(command);
		}

		// Teams have no per-entity command. Detach members (a @ManyToMany join) and delete the
		// team row.
		for (ProjectTeam team : new HashSet<ProjectTeam>(project.getTeams())) {
			ProjectTeam managedTeam = owner.getProjectRepository().get(team);
			managedTeam.getMembers().clear();
			project.getTeams().remove(team);
			owner.removeAllAnnotationsBeforeDelete(managedTeam, editedBy);
			owner.getProjectRepository().delete(managedTeam);
		}
	}

	/**
	 * The annotations on the project itself, and every other one still grouped under it.
	 *
	 * @param keptAnnotationIds annotations to leave: the ones on stakeholders that stay
	 */
	void deleteAnnotations(Set<Long> keptAnnotationIds) throws Exception {
		// The project's own annotations.
		for (Annotation annotation : new HashSet<Annotation>(project.getAnnotations())) {
			RemoveAnnotationFromAnnotatableCommand command = CascadeAuthorizable.cascade(owner,
					owner.getAnnotationCommandFactory().newRemoveAnnotationFromAnnotatableCommand());
			command.setEditedBy(editedBy);
			command.setAnnotatable(project);
			command.setAnnotation(annotation);
			owner.getCommandHandler().execute(command);
		}

		// Whatever is still grouped under the project: annotations an assistant filed
		// against an entity deleted before its findings were applied, or left unlinked by
		// earlier bugs. annotations.grouping_object_id is an @Any with no foreign key, so a
		// survivor is an orphan row - and, if it was loaded during the cascade, a commit
		// failure ("references an unsaved transient instance of 'null'"). #247.
		DeleteAnnotationGroupCommand deleteAnnotationGroup = owner.getAnnotationCommandFactory()
				.newDeleteAnnotationGroupCommand();
		deleteAnnotationGroup.setGroupingObject(project);
		deleteAnnotationGroup.setKeptAnnotationIds(keptAnnotationIds);
		deleteAnnotationGroup.setEditedBy(editedBy);
		CascadeAuthorizable.cascade(owner, deleteAnnotationGroup);
		owner.getCommandHandler().execute(deleteAnnotationGroup);
	}

	/**
	 * Run a step: attribute it to the acting user and authorize it by the owner's requirement
	 * (issue #75) rather than the child's own permission. Everything in the project is the
	 * project's to delete.
	 */
	private void executeStep(EditCommand command) throws Exception {
		command.setEditedBy(editedBy);
		CascadeAuthorizable.cascade(owner, command);
		owner.getCommandHandler().execute((Command) command);
	}
}
