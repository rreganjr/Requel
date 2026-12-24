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
package com.rreganjr.requel.project.command;

import com.rreganjr.command.CommandFactory;

/**
 * @author ron
 */
public interface ProjectCommandFactory extends CommandFactory {

	/**
	 * @return a new EditProjectCommand for creating or editing a project.
	 */
	public EditProjectCommand newEditProjectCommand();

	/**
	 * @return a new DeleteProjectCommand for deleting a project and all of its
	 *         contents (issue #240).
	 */
	public DeleteProjectCommand newDeleteProjectCommand();

	/**
	 * @return a new ExportProjectCommand for exporting a project to xml.
	 */
	public ExportProjectCommand newExportProjectCommand();

	/**
	 * @return a new ImportProjectCommand for importing a new or updating an
	 *         existing project from xml.
	 */
	public ImportProjectCommand newImportProjectCommand();

	/**
	 * @return a new RepairProjectStakeholdersCommand for restoring creator
	 *         stakeholder rows lost by older project-creating paths (issue #256).
	 */
	public RepairProjectStakeholdersCommand newRepairProjectStakeholdersCommand();

	/**
	 * @return a new EditStakeholderCommand for creating or editing a
	 *         stakeholder.
	 */
	public EditUserStakeholderCommand newEditUserStakeholderCommand();

	/**
	 * @return a new EditNonUserStakeholderCommand for creating or editing a
	 *         non-user stakeholder.
	 */
	public EditNonUserStakeholderCommand newEditNonUserStakeholderCommand();

	/**
	 * @return a new EditGoalCommand for creating or editing a goal.
	 */
	public EditGoalCommand newEditGoalCommand();

	/**
	 * @return a new EditGoalRelationCommand for creating or editing a
	 *         relationship between goals.
	 */
	public EditGoalRelationCommand newEditGoalRelationCommand();

	/**
	 * @return a new AddGoalToGoalContainerCommand for adding a goal to a goal
	 *         container.
	 */
	public AddGoalToGoalContainerCommand newAddGoalToGoalContainerCommand();

	/**
	 * @return a new RemoveGoalFromGoalContainerCommand for removing a goal from
	 *         a goal container.
	 */
	public RemoveGoalFromGoalContainerCommand newRemoveGoalFromGoalContainerCommand();

	/**
	 * @return a new EditStoryCommand for creating or editing a Story.
	 */
	public EditStoryCommand newEditStoryCommand();

	/**
	 * @return a new AddStoryToStoryContainerCommand for adding a Story to a
	 *         Story container.
	 */
	public AddStoryToStoryContainerCommand newAddStoryToStoryContainerCommand();

	/**
	 * @return a new RemoveStoryFromStoryContainerCommand for removing a Story
	 *         from a Story container.
	 */
	public RemoveStoryFromStoryContainerCommand newRemoveStoryFromStoryContainerCommand();

	/**
	 * @return a new EditActorCommand for creating or editing an Actor.
	 */
	public EditActorCommand newEditActorCommand();

	/**
	 * @return a new AddActorToActorContainerCommand for adding an Actor to an
	 *         Actor container.
	 */
	public AddActorToActorContainerCommand newAddActorToActorContainerCommand();

	/**
	 * @return a new RemoveActorFromActorContainerCommand for removing an Actor
	 *         from an Actor container.
	 */
	public RemoveActorFromActorContainerCommand newRemoveActorFromActorContainerCommand();

	/**
	 * @return a new EditGlossaryTermCommand for creating or editing a glossary
	 *         term.
	 */
	public EditGlossaryTermCommand newEditGlossaryTermCommand();

	/**
	 * Moved here from {@code DictionaryCommandFactory} by issue #312: the command is authorized
	 * against the project whose dictionary it writes, so its implementation has to live where a
	 * {@code Project} is visible, and {@code dictionary-jpa} is below {@code project-domain} in the
	 * module graph.
	 *
	 * @return a new EditDictionaryWordCommand for adding a word to a project's dictionary.
	 */
	public EditProjectDictionaryWordCommand newEditDictionaryWordCommand();

	/**
	 * @return a new command adding a word to a project's dictionary from its Dictionary page,
	 *         gated on {@code Project[Edit]} (issue #319).
	 */
	public AddProjectDictionaryWordCommand newAddProjectDictionaryWordCommand();

	/**
	 * @return a new command removing one word from a project's dictionary, gated on
	 *         {@code Project[Edit]} (issue #319).
	 */
	public DeleteProjectDictionaryWordCommand newDeleteProjectDictionaryWordCommand();

	/**
	 * @return a new command that stops ignoring an assistant finding; requires
	 *         {@code Project[Edit]} (issue #320).
	 */
	public DeleteIgnoredFindingCommand newDeleteIgnoredFindingCommand();

	/**
	 * @return a new command that re-runs the assistants on every text entity of a project;
	 *         requires {@code Annotation[Edit]} (issue #268).
	 */
	public AnalyzeProjectCommand newAnalyzeProjectCommand();

	/**
	 * @return a new command switching one of a project's assistants on or off; requires
	 *         {@code Project[Edit]} (issue #268).
	 */
	public EditProjectAssistantSettingCommand newEditProjectAssistantSettingCommand();

	/** Issue #264: create one of the project's own assistant definitions. */
	public AssistantDefinitionCommand.Create newCreateAssistantDefinitionCommand();

	/** Issue #264: edit one of the project's assistant definitions. */
	public AssistantDefinitionCommand.Edit newEditAssistantDefinitionCommand();

	/** Issue #264: copy a bundled assistant definition into the project. */
	public AssistantDefinitionCommand.Fork newForkAssistantDefinitionCommand();

	/** Issue #264: drop the project's copy of a bundled assistant definition. */
	public AssistantDefinitionCommand.Revert newRevertAssistantDefinitionCommand();

	/** Issue #264: delete one of the project's own assistant definitions. */
	public AssistantDefinitionCommand.Delete newDeleteAssistantDefinitionCommand();

	/**
	 * @return a new command switching one of a project's data-handling settings (remote AI
	 *         providers, redaction categories) on or off; requires {@code Project[Edit]}
	 *         (issue #262).
	 */
	public EditProjectDataHandlingSettingCommand newEditProjectDataHandlingSettingCommand();

	/**
	 * @return a new command creating or updating a project's external source; requires
	 *         {@code Project[Edit]} (issue #272).
	 */
	public RecordSourceCommand newRecordSourceCommand();

	/**
	 * @return a new command linking an entity to a fragment of a source; requires the entity's
	 *         {@code Edit} (issue #272).
	 */
	public LinkSourceCommand newLinkSourceCommand();

	/**
	 * @return a new command removing an entity's link to a source; requires the entity's
	 *         {@code Edit} (issue #272).
	 */
	public UnlinkSourceCommand newUnlinkSourceCommand();

	/**
	 * @return a new command creating or updating an entity from a fragment of a source, raising a
	 *         conflict instead of overwriting a Requel edit; requires the entity's {@code Edit}
	 *         (issue #272).
	 */
	public UpsertFromSourceCommand newUpsertFromSourceCommand();

	/**
	 * @return a new command deleting a project source that nothing was derived from; requires
	 *         {@code Project[Edit]} (issue #273).
	 */
	public DeleteSourceCommand newDeleteSourceCommand();

	/**
	 * @return a new command recording that one source defers to another; requires
	 *         {@code Project[Edit]} (issue #273).
	 */
	public AddSourceAuthorityCommand newAddSourceAuthorityCommand();

	/**
	 * @return a new command removing a "defers to" edge between sources; requires
	 *         {@code Project[Edit]} (issue #273).
	 */
	public RemoveSourceAuthorityCommand newRemoveSourceAuthorityCommand();

	/**
	 * @return a new command adding an installation-wide dictionary word; administrators only
	 *         (issue #319).
	 */
	public AddInstallDictionaryWordCommand newAddInstallDictionaryWordCommand();

	/**
	 * @return a new command removing an installation-wide dictionary word; administrators only
	 *         (issue #319).
	 */
	public DeleteInstallDictionaryWordCommand newDeleteInstallDictionaryWordCommand();

	/**
	 * @return a new AddGlossaryTermRefererCommand for recording that an entity mentions an
	 *         existing glossary term, without the caller needing GlossaryTerm[Edit] (#302).
	 */
	public AddGlossaryTermRefererCommand newAddGlossaryTermRefererCommand();

	/**
	 * @return a new EditAddWordToGlossaryPositionCommand for creating or
	 *         editing a position for adding a term to the project glossary.
	 */
	public EditAddWordToGlossaryPositionCommand newEditAddWordToGlossaryPositionCommand();

	/**
	 * @return a new EditAddActorToProjectPositionCommand for creating or
	 *         editing a position for adding an actor to the project.
	 */
	public EditAddActorToProjectPositionCommand newEditAddActorToProjectPositionCommand();

	/**
	 * Issue #472: a position that merges two steps of a scenario; assistant-internal.
	 */
	public EditMergeStepsPositionCommand newEditMergeStepsPositionCommand();

	/**
	 * #613: a position that makes every merge a step-sequence issue offers; assistant-internal.
	 */
	public EditMergeAllStepsPositionCommand newEditMergeAllStepsPositionCommand();

	/**
	 * #468: a position that gives a step or scenario an actor role; assistant-internal.
	 */
	public EditSetStepActorPositionCommand newEditSetStepActorPositionCommand();

	/**
	 * #468: a position that adds an actor to a use case; assistant-internal.
	 */
	public EditAddActorToUseCasePositionCommand newEditAddActorToUseCasePositionCommand();

	/**
	 * @return a new ReplaceGlossaryTermCommand for replacing the term name in
	 *         the referring entities with the name of the canonical term.
	 */
	public ReplaceGlossaryTermCommand newReplaceGlossaryTermCommand();

	/**
	 * @return a new EditUseCaseCommand for creating or editing a usecase.
	 */
	public EditUseCaseCommand newEditUseCaseCommand();

	public AddScenarioToUseCaseCommand newAddScenarioToUseCaseCommand();

	public RemoveScenarioFromUseCaseCommand newRemoveScenarioFromUseCaseCommand();

	/** #578 */
	public AddScenarioToStoryCommand newAddScenarioToStoryCommand();

	/** #578 */
	public RemoveScenarioFromStoryCommand newRemoveScenarioFromStoryCommand();

	public SetPrimaryScenarioOnUseCaseCommand newSetPrimaryScenarioOnUseCaseCommand();

	/** #501 */
	public SetReviewStatusCommand newSetReviewStatusCommand();

	/** #501 */
	public ApproveCommand newApproveCommand();

	/** #501 */
	public RevokeApprovalCommand newRevokeApprovalCommand();

	/** #500 */
	public CreateBaselineCommand newCreateBaselineCommand();

	/** #500 */
	public EditBaselineCommand newEditBaselineCommand();

	/** #500 */
	public DeleteBaselineCommand newDeleteBaselineCommand();

	/** #500 */
	public RestoreBaselineCommand newRestoreBaselineCommand();

	/** #610: restore a baseline over the project it was taken of. */
	RestoreBaselineOverProjectCommand newRestoreBaselineOverProjectCommand();

	/**
	 * @return a new EditScenarioCommand for creating or editing a scenario.
	 */
	public EditScenarioCommand newEditScenarioCommand();

	/**
	 * @return a new EditScenarioStepCommand for creating or editing a scenario
	 *         step.
	 */
	public EditScenarioStepCommand newEditScenarioStepCommand();

	/**
	 * @return a new CopyUseCaseCommand for creating a copy of an existing
	 *         usecase.
	 */
	public CopyUseCaseCommand newCopyUseCaseCommand();

	/**
	 * @return a new CopyStoryCommand for creating a copy of an existing story.
	 */
	public CopyStoryCommand newCopyStoryCommand();

	/**
	 * @return a new CopyActorCommand for creating a copy of an existing actor.
	 */
	public CopyActorCommand newCopyActorCommand();

	/**
	 * @return a new CopyGoalCommand for creating a copy of an existing goal.
	 */
	public CopyGoalCommand newCopyGoalCommand();

	/**
	 * @return a new CopyScenarioCommand for creating a copy of an existing
	 *         scenario.
	 */
	public CopyScenarioCommand newCopyScenarioCommand();

	/**
	 * @return a new CopyScenarioCommand for creating a copy of an existing
	 *         scenario.
	 */
	public CopyScenarioStepCommand newCopyScenarioStepCommand();

	/**
	 * @return a new ConvertStepToScenarioCommand for converting a step into a
	 *         scenario.
	 */
	public ConvertStepToScenarioCommand newConvertStepToScenarioCommand();

	/**
	 * @return a new EditReportGeneratorCommand for creating or editing a report
	 *         generator.
	 */
	public EditReportGeneratorCommand newEditReportGeneratorCommand();

	/**
	 * @return a new GenerateReportCommand for generating a report for a
	 *         project.
	 */
	public GenerateReportCommand newGenerateReportCommand();

	public DeleteActorCommand newDeleteActorCommand();

	/** Issue #582. */
	public EditSolutionElementCommand newEditSolutionElementCommand();

	/** Issue #582. */
	public MoveSolutionElementCommand newMoveSolutionElementCommand();

	/** Issue #582. */
	public DeleteSolutionElementCommand newDeleteSolutionElementCommand();

	/** Issue #583. */
	public EditModelRelationshipCommand newEditModelRelationshipCommand();

	/** Issue #583. */
	public DeleteModelRelationshipCommand newDeleteModelRelationshipCommand();

	/** Issue #583. */
	public AddUseCaseToRelationshipCommand newAddUseCaseToRelationshipCommand();

	/** Issue #583. */
	public RemoveUseCaseFromRelationshipCommand newRemoveUseCaseFromRelationshipCommand();

	public DeleteGlossaryTermCommand newDeleteGlossaryTermCommand();

	/**
	 * Issue #348: replace a glossary term's synonym with its name in the term's referers.
	 *
	 * @return a new {@link ReplaceTermTextCommand}
	 */
	public ReplaceTermTextCommand newReplaceTermTextCommand();

	public DeleteReportGeneratorCommand newDeleteReportGeneratorCommand();

	public DeleteScenarioCommand newDeleteScenarioCommand();

	public DeleteScenarioStepCommand newDeleteScenarioStepCommand();

	public DeleteStakeholderCommand newDeleteStakeholderCommand();

	public DeleteStoryCommand newDeleteStoryCommand();

	public DeleteUseCaseCommand newDeleteUseCaseCommand();

	public DeleteGoalCommand newDeleteGoalCommand();

	public DeleteGoalRelationCommand newDeleteGoalRelationCommand();

	public RemoveUnneedLexicalIssuesCommand newRemoveUnneedLexicalIssuesCommand();
}
