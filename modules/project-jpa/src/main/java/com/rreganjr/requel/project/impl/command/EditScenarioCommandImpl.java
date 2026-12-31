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

import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.CascadeAuthorizable;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SharedStepChangedException;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.command.DeleteScenarioStepCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.ScenarioImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;

/**
 * @author ron
 */
@Controller("editScenarioCommand")
@Scope("prototype")
public class EditScenarioCommandImpl extends EditScenarioStepCommandImpl implements
		EditScenarioCommand {

	private List<EditScenarioStepCommand> editStepCommands;

	/**
	 * @param assistantManager
	 * @param userRepository
	 * @param projectRepository
	 * @param projectCommandFactory
	 * @param annotationCommandFactory
	 * @param commandHandler
	 */
	@Autowired
	public EditScenarioCommandImpl(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	@Override
	public Scenario getScenario() {
		return (Scenario) getStep();
	}

	@Override
	public void setScenario(Scenario scenario) {
		setStep(scenario);
	}

	@Override
	public void setStepCommands(List<EditScenarioStepCommand> editStepCommands) {
		this.editStepCommands = editStepCommands;
	}

	protected List<EditScenarioStepCommand> getStepCommands() {
		return editStepCommands;
	}

	@Override
	public void execute() throws Exception {
		List<EditScenarioStepCommand> stepEditCommands = new ArrayList<EditScenarioStepCommand>(
				getStepCommands() != null ? getStepCommands() : java.util.Collections.emptyList());
		for (int index = 0; index < stepEditCommands.size(); index++) {
			EditScenarioStepCommand stepCommand = stepEditCommands.get(index);
			if (stepCommand.isReferenceOnly()) {
				// #628: only its place in the list is this scenario's; the step is left as it is.
				stepCommand.setStep(getProjectRepository().get(stepCommand.getStep()));
				continue;
			}
			// disable analysis of the steps as they will get analyzed
			// when the whole scenario is analyzed.
			stepCommand.setAnalysisEnabled(false);
			stepEditCommands.set(index, getCommandHandler().execute(stepCommand));
		}
		User editedBy = getProjectRepository().get(getEditedBy());
		ScenarioImpl scenarioImpl = (ScenarioImpl) getScenario();
		ProjectOrDomain projectOrDomain = getRepository().get(getProjectOrDomain());

		// Issue #254: one guard for both, inherited from EditScenarioStepCommandImpl. The check
		// that used to live here looked only at scenarios, so a scenario named after an existing
		// plain step slipped past it and produced the same opaque "ProjectOrDomainEntity" message
		// the ticket reports for steps. Steps and scenarios share one table and one name
		// constraint, so the lookup has to span both. Null names are still skipped (issue #251).
		refuseNameCollision(projectOrDomain, scenarioImpl);

		// Enforce the caller-supplied optimistic-lock version on update (issue #108).
		scenarioImpl = checkExpectedVersion(scenarioImpl);

		boolean creating = (scenarioImpl == null);
		if (creating) {
			scenarioImpl = getProjectRepository().persist(
					new ScenarioImpl(projectOrDomain, editedBy, getName(), getText(),
							getScenarioType()));
		} else {
			if (getName() != null) {
				scenarioImpl.setName(getName());
			}
			// Null leaves the text and type as they are; "" clears the text (issue #316). This
			// also stops EditUseCaseCommandImpl's nested update, which never sets text, from
			// wiping the scenario's text on every use-case save.
			if (getText() != null) {
				scenarioImpl.setText(getText());
			}
			if (getScenarioType() != null) {
				scenarioImpl.setType(getScenarioType());
			}
		}
		// #468: a scenario's name can have an actor role too.
		applyActorRole(scenarioImpl, projectOrDomain);
		// TODO: merge is failing because the use cases in the
		// usedByUseCases property are my proxies and hibernate throws an
		// IllegalArgumentException: Unknown entity:
		// com.rreganjr.requel.project.impl.UseCaseImpl$$EnhancerByCGLIB$$b1ba12b8
		for (Scenario usingScenario : scenarioImpl.getUsingScenarios()) {
			usingScenario = getRepository().get(usingScenario);
		}

		scenarioImpl = getProjectRepository().merge(scenarioImpl);
		// Issue #325: on update, null step commands leave the step list as it is; a list, even an
		// empty one, replaces it. It used to be replaced unconditionally, so any edit that sent
		// no steps (a use-case save, a spelling fix) deleted them all.
		List<Step> droppedSteps = new ArrayList<Step>();
		if (creating || (getStepCommands() != null)) {
			List<Step> previousSteps = new ArrayList<Step>(scenarioImpl.getSteps());
			refuseChangedCopies(stepEditCommands, previousSteps, scenarioImpl);
			scenarioImpl.getSteps().clear();
			for (EditScenarioStepCommand executedCommand : stepEditCommands) {
				Step step = executedCommand.getStep();
				scenarioImpl.getSteps().add(step);
				step.getUsingScenarios().add(scenarioImpl);
			}
			for (Step previous : previousSteps) {
				// A dropped sub-scenario is a standalone scenario and stays.
				if (!(previous instanceof Scenario) && !scenarioImpl.getSteps().contains(previous)
						&& !droppedSteps.contains(previous)) {
					previous.getUsingScenarios().remove(scenarioImpl);
					droppedSteps.add(previous);
				}
			}
		}
		setScenario(getProjectRepository().merge(scenarioImpl));
		deleteUnusedSteps(droppedSteps, (Scenario) getScenario(), editedBy);
		// #455: this scenario is analyzed as the target. Its name decides how it counts in the
		// scenarios that use it as a step, and its steps' names in the other scenarios that share
		// them, so those are re-checked too.
		if (isAnalysisEnabled()) {
			Scenario scenario = (Scenario) getScenario();
			List<Step> involved = new ArrayList<Step>();
			involved.add(scenario);
			for (Step step : scenario.getSteps()) {
				if (!(step instanceof Scenario)) {
					involved.add(step);
				}
			}
			setStepSequenceTargets(scenariosUsing(involved, scenario));
		} else {
			setStepSequenceTargets(List.of());
		}
	}

	/**
	 * #628: a new step that takes the place of a shared one was offered because other scenarios keep
	 * the original. That is checked again here, in the transaction that replaces it: if the step has
	 * left this scenario, or this is the last scenario that uses it (so replacing it would delete it),
	 * nothing is saved. A copy whose original is also kept in this scenario replaces nothing.
	 */
	private void refuseChangedCopies(List<EditScenarioStepCommand> stepCommands,
			List<Step> previousSteps, Scenario scenario) {
		List<Step> steps = stepCommands.stream().map(EditScenarioStepCommand::getStep).toList();
		for (EditScenarioStepCommand stepCommand : stepCommands) {
			Step original = stepCommand.getCopiedStep();
			if (original == null || steps.contains(original)) {
				continue;
			}
			if (!previousSteps.contains(original)) {
				throw SharedStepChangedException.notInTheScenario(original.getName());
			}
			if (!getProjectRepository().isStepUsedByAnotherScenario(original, scenario)) {
				throw SharedStepChangedException.onlyUsedHere(original.getName());
			}
		}
	}

	/**
	 * Issue #325: a plain step dropped from the list used to stay in the table, attached to no
	 * scenario, still holding its name in the shared step/scenario unique key and blocking
	 * DeleteProject on MySQL. Delete it unless another scenario still uses it. The delete is a
	 * step of this edit, authorized by Scenario[Edit] (#75): the step was this scenario's alone.
	 */
	private void deleteUnusedSteps(List<Step> droppedSteps, Scenario scenario, User editedBy)
			throws Exception {
		for (Step step : droppedSteps) {
			if (!getProjectRepository().isStepUsedByAnotherScenario(step, scenario)) {
				DeleteScenarioStepCommand command = getProjectCommandFactory()
						.newDeleteScenarioStepCommand();
				command.setScenarioStep(step);
				command.setEditedBy(editedBy);
				CascadeAuthorizable.cascade(this, command);
				getCommandHandler().execute(command);
			}
		}
	}

	@Override
	public void invokeAnalysis() {
		if (isAnalysisEnabled()) {
			getAssistantManager().analyzeScenario(getScenario());
		}
	}
}
