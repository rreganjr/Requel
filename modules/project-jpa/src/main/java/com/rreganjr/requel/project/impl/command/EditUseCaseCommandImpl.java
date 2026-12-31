/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025, 2026 Ron Regan Jr. All Rights Reserved.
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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.validator.EntityValidationException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.AnalysisRequestSource;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.exception.NoSuchActorException;
import com.rreganjr.requel.project.impl.UseCaseImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;

/**
 * @author ron
 */
@Controller("editUseCaseCommand")
@Scope("prototype")
public class EditUseCaseCommandImpl extends AbstractEditProjectOrDomainEntityCommand implements
		EditUseCaseCommand, AnalysisRequestSource, com.rreganjr.requel.project.ProjectScopedCommand, com.rreganjr.platform.command.AuthorizableCommand {

	@Override
	public com.rreganjr.requel.project.Project getProject() {
		return (getProjectOrDomain() instanceof com.rreganjr.requel.project.Project p) ? p : null;
	}

	@Override
	public com.rreganjr.platform.command.AuthorizationRequirement getAuthorizationRequirement() {
		return new com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission(com.rreganjr.requel.project.UseCase.class, "Edit");
	}

	private UseCase usecase;
	private String primaryActorName;
	private String text;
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
	public EditUseCaseCommandImpl(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
	}

	public UseCase getUseCase() {
		return usecase;
	}

	public void setUseCase(UseCase usecase) {
		this.usecase = usecase;
	}

	public void setPrimaryActorName(String primaryActorName) {
		this.primaryActorName = primaryActorName;
	}

	protected String getPrimaryActorName() {
		return primaryActorName;
	}

	protected String getText() {
		return text;
	}

	public void setText(String text) {
		this.text = text;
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
		ProjectOrDomain projectOrDomain = getRepository().get(getProjectOrDomain());
		User editedBy = getRepository().get(getEditedBy());
		UseCaseImpl usecaseImpl = (UseCaseImpl) getUseCase();

		// check for uniqueness (skip when name is absent — edit-only-description scenario)
		if (getName() != null && !getName().trim().isEmpty()) {
			try {
				UseCase existing = getProjectRepository().findUseCaseByProjectOrDomainAndName(
						projectOrDomain, getName());
				if (usecaseImpl == null) {
					throw EntityException.uniquenessConflict(UseCase.class, existing, FIELD_NAME,
							EntityExceptionActionType.Creating);
				} else if (!existing.equals(usecaseImpl)) {
					throw EntityException.uniquenessConflict(UseCase.class, existing, FIELD_NAME,
							EntityExceptionActionType.Updating);
				}
			} catch (NoSuchEntityException e) {
			}
		}

		// Enforce the caller-supplied optimistic-lock version on update (issue #108).
		usecaseImpl = checkExpectedVersion(usecaseImpl);

		// Issue #325: a use case must have a primary actor (usecases.primary_actor_id is NOT
		// NULL), so a blank name is refused rather than cleared. Null leaves it as it is.
		if (getPrimaryActorName() != null && getPrimaryActorName().trim().isEmpty()) {
			throw EntityValidationException.validationFailed(UseCase.class, "primaryActorName",
					"a use case needs a primary actor");
		}
		Actor primaryActor = null;
		if (getPrimaryActorName() != null && !getPrimaryActorName().trim().isEmpty()) {
			try {
				primaryActor = getProjectRepository().findActorByProjectOrDomainAndName(
						projectOrDomain, getPrimaryActorName());
			} catch (NoSuchActorException e) {
				EditActorCommand editActorCommand = getProjectCommandFactory().newEditActorCommand();
				editActorCommand.setName(getPrimaryActorName());
				editActorCommand.setActorContainer(projectOrDomain);
				editActorCommand.setEditedBy(editedBy);
				editActorCommand.setProjectOrDomain(projectOrDomain);
				// don't analyze the actor because it only has a name at this point.
				editActorCommand.setAnalysisEnabled(false);
				primaryActor = getCommandHandler().execute(editActorCommand).getActor();
			}
		}

		if (usecaseImpl == null) {
			EditScenarioCommand editScenarioCommand = getProjectCommandFactory()
					.newEditScenarioCommand();
			editScenarioCommand.setEditedBy(editedBy);
			editScenarioCommand.setName(getName());
			editScenarioCommand.setProjectOrDomain(projectOrDomain);
			editScenarioCommand.setScenarioTypeName(ScenarioType.Primary.name());
			editScenarioCommand.setStepCommands(getStepCommands());
			// the scenario will be analyzed when the use case is analyzed.
			editScenarioCommand.setAnalysisEnabled(false);
			editScenarioCommand = getCommandHandler().execute(editScenarioCommand);
			usecaseImpl = getProjectRepository().persist(
					new UseCaseImpl(projectOrDomain, primaryActor, editedBy, getName(), getText(),
							editScenarioCommand.getScenario()));
		} else {
			String previousName = usecaseImpl.getName();
			if (getName() != null) {
				usecaseImpl.setName(getName());
			}
			if (getText() != null) {
				usecaseImpl.setText(getText());
			}
			usecaseImpl = getProjectRepository().merge(usecaseImpl);
			Actor existingPrimaryActor = getRepository().get(usecaseImpl.getPrimaryActor());
			if (primaryActor != null) {
				if ((existingPrimaryActor != null) && !primaryActor.equals(existingPrimaryActor)
						&& !usecaseImpl.getActors().contains(existingPrimaryActor)) {
					// #630: by native delete, as EditStory does; removing from the @ManyToAny referers set
					// fails in Hibernate. One that is also an additional actor still belongs to the use case.
					getProjectRepository().removeActorContainerFromActorJoinTable(
							existingPrimaryActor.getId(), usecaseImpl.getId(),
							"com.rreganjr.requel.project.UseCase");
				}
				usecaseImpl.setPrimaryActor(primaryActor);
			}
			// Issue #325: this nested edit used to run on every save with the use case's name and
			// the caller's step list, so a UI save (which sends no steps) wiped the primary
			// scenario's steps and renamed it back to the use-case name. It now runs only when
			// there is something to do: steps were supplied, the use case has no primary scenario
			// yet (the editor's "create primary scenario" relies on this), or the use case was
			// renamed and its scenario still carried the old name.
			Scenario scenario = getRepository().get(usecaseImpl.getScenario());
			boolean renamed = (getName() != null) && !getName().equals(previousName);
			boolean syncName = renamed && (scenario != null)
					&& scenario.getName().equals(previousName);
			if ((scenario == null) || (getStepCommands() != null) || syncName) {
				EditScenarioCommand editScenarioCommand = getProjectCommandFactory()
						.newEditScenarioCommand();
				editScenarioCommand.setScenario(scenario);
				editScenarioCommand.setEditedBy(editedBy);
				editScenarioCommand.setProjectOrDomain(projectOrDomain);
				if (scenario == null) {
					editScenarioCommand.setName(usecaseImpl.getName());
					editScenarioCommand.setScenarioTypeName(ScenarioType.Primary.name());
				} else if (syncName) {
					editScenarioCommand.setName(getName());
				}
				editScenarioCommand.setStepCommands(getStepCommands());
				// the scenario will be analyzed when the use case is analyzed.
				editScenarioCommand.setAnalysisEnabled(false);
				editScenarioCommand = getCommandHandler().execute(editScenarioCommand);
				if (usecaseImpl.getScenario() == null) {
					usecaseImpl.setScenario(editScenarioCommand.getScenario());
					usecaseImpl = getProjectRepository().merge(usecaseImpl);
				}
			}
		}
		if (projectOrDomain != null) {
			projectOrDomain.getUseCases().add(usecaseImpl);
		}
		if (primaryActor != null) {
			primaryActor.getReferers().add(usecaseImpl);
		}
		setUseCase(usecaseImpl);
	}

	/**
	 * Legacy fallback. The UseCase path is migrated to the assistant SPI (issue #43):
	 * the command-handler layer detects {@link AnalysisRequestSource} and dispatches
	 * through {@code AnalysisRequestDispatcher}, so this method is normally not
	 * invoked for use cases. It is retained as a safe fallback.
	 *
	 * <p>
	 * Note: the legacy {@code analyzeUseCase} also cascaded analysis to the use
	 * case's primary actor and scenario. Under the SPI's per-target model those
	 * entities are analyzed when they themselves are edited, so the cascade is not
	 * reproduced.
	 */
	@Override
	public void invokeAnalysis() {
		if (isAnalysisEnabled()) {
			getAssistantManager().analyzeUseCase(getUseCase());
		}
	}

	@Override
	public ProjectOrDomainEntity getAnalysisTarget() {
		return getUseCase();
	}

	@Override
	public User getAnalysisTriggeredBy() {
		return getEditedBy();
	}
}
