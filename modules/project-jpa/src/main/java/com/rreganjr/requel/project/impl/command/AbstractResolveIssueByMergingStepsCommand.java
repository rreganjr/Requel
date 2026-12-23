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

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import org.hibernate.Hibernate;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.impl.command.ResolveIssueCommandImpl;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepMerge;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.validator.EntityValidationException;

/**
 * Resolves the step-sequence issue on a scenario by merging its steps: one pair (#472), or every
 * pair the check offered (#613). Each merge gives its first step the merged name and takes the
 * second out of the scenario. The merges are worked out on the list of steps first, then saved
 * together through one {@code EditScenario} (which authorizes itself as Scenario[Edit], refuses a
 * name another step has, and deletes a dropped step when no other scenario uses it), so either
 * all of them are made or none is. Then the issue is resolved.
 *
 * <p>
 * Refused, on {@code positionId}, when a merge's two steps are no longer in the scenario one after
 * the other (renamed or reordered since), or when its first step is now used by another scenario
 * too, since renaming it would rename it there.
 */
abstract class AbstractResolveIssueByMergingStepsCommand extends ResolveIssueCommandImpl {

	private final ProjectCommandFactory projectCommandFactory;

	protected AbstractResolveIssueByMergingStepsCommand(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory,
			ProjectCommandFactory projectCommandFactory, AnnotationRepository repository) {
		super(commandHandler, annotationCommandFactory, repository);
		this.projectCommandFactory = projectCommandFactory;
	}

	/** The position's merges, in the order they are made. */
	protected abstract List<StepMerge> getMerges();

	/** A step that stays in the scenario, and the name it ends up with. */
	private static final class Kept {
		private final Step step;
		private String name;

		private Kept(Step step) {
			this.step = step;
			this.name = step.getName();
		}
	}

	@Override
	public void execute() throws Exception {
		validate();
		Issue issue = getRepository().get(getIssue());
		User editedBy = getRepository().get(getEditedBy());
		Scenario scenario = scenarioOf(issue);

		List<Kept> steps = new ArrayList<>();
		scenario.getSteps().forEach(step -> steps.add(new Kept(step)));
		for (StepMerge merge : getMerges()) {
			apply(merge, steps, scenario);
		}

		EditScenarioCommand edit = projectCommandFactory.newEditScenarioCommand();
		edit.setEditedBy(editedBy);
		edit.setProjectOrDomain(scenario.getProjectOrDomain());
		edit.setScenario(scenario);
		List<EditScenarioStepCommand> stepCommands = new ArrayList<>();
		for (Kept kept : steps) {
			EditScenarioStepCommand stepCommand = projectCommandFactory
					.newEditScenarioStepCommand();
			stepCommand.setEditedBy(editedBy);
			stepCommand.setProjectOrDomain(scenario.getProjectOrDomain());
			stepCommand.setStep(kept.step);
			stepCommand.setName(kept.name);
			stepCommand.setText(kept.step.getText());
			if (kept.step.getType() != null) {
				stepCommand.setScenarioTypeName(kept.step.getType().name());
			}
			stepCommands.add(stepCommand);
		}
		edit.setStepCommands(stepCommands);
		getCommandHandler().execute(edit);
		super.execute();
	}

	/** Makes one merge on the list, seeing the names the merges before it gave. */
	private static void apply(StepMerge merge, List<Kept> steps, Scenario scenario) {
		int first = -1;
		for (int index = 0; index + 1 < steps.size(); index++) {
			if (Objects.equals(steps.get(index).name, merge.expectedName())
					&& Objects.equals(steps.get(index + 1).name, merge.expectedSecondName())) {
				first = index;
				break;
			}
		}
		if (first < 0) {
			throw EntityValidationException.validationFailed(Issue.class, "positionId",
					"\"" + scenario.getName() + "\" no longer has \"" + merge.expectedName()
							+ "\" followed by \"" + merge.expectedSecondName()
							+ "\", so this merge no longer applies. Re-run the analysis for a"
							+ " current one.");
		}
		Kept kept = steps.get(first);
		if (kept.step.getUsingScenarios().stream().anyMatch(other -> !other.equals(scenario))) {
			throw EntityValidationException.validationFailed(Issue.class, "positionId",
					"\"" + kept.step.getName() + "\" is also used by another scenario, and"
							+ " merging would rename it there too.");
		}
		kept.name = merge.proposedName();
		steps.remove(first + 1);
	}

	/** The scenario the issue is on, or the annotatable given, which must be a scenario. */
	private Scenario scenarioOf(Issue issue) {
		if (getAnnotatable() != null) {
			Annotatable annotatable = getRepository().get(getAnnotatable());
			if (Hibernate.unproxy(annotatable) instanceof Scenario scenario) {
				return scenario;
			}
			throw EntityValidationException.validationFailed(Issue.class, "positionId",
					"A merge resolves an issue on a scenario.");
		}
		for (Annotatable annotatable : issue.getAnnotatables()) {
			if (Hibernate.unproxy(annotatable) instanceof Scenario scenario) {
				return scenario;
			}
		}
		throw EntityValidationException.validationFailed(Issue.class, "positionId",
				"A merge resolves an issue on a scenario, and issue " + issue.getId()
						+ " isn't on one.");
	}

	@Override
	protected void validate() {
		super.validate();
		List<StepMerge> merges = getMerges();
		if (merges.isEmpty() || merges.stream()
				.anyMatch(merge -> merge.proposedName() == null || merge.proposedName().isBlank())) {
			throw EntityValidationException.emptyRequiredProperty(Hibernate.getClass(getPosition()),
					getPosition(), "proposedName", EntityExceptionActionType.Updating);
		}
	}
}
