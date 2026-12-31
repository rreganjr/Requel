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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.AbstractCommandFactory;
import com.rreganjr.requel.project.command.EditProjectDictionaryWordCommand;
import com.rreganjr.requel.project.command.AddInstallDictionaryWordCommand;
import com.rreganjr.requel.project.command.AddProjectDictionaryWordCommand;
import com.rreganjr.requel.project.command.DeleteInstallDictionaryWordCommand;
import com.rreganjr.requel.project.command.DeleteProjectDictionaryWordCommand;
import com.rreganjr.command.CommandFactoryStrategy;
import com.rreganjr.requel.project.command.AddActorToActorContainerCommand;
import com.rreganjr.requel.project.command.AddGoalToGoalContainerCommand;
import com.rreganjr.requel.project.command.AddScenarioToUseCaseCommand;
import com.rreganjr.requel.project.command.AddStoryToStoryContainerCommand;
import com.rreganjr.requel.project.command.RemoveScenarioFromUseCaseCommand;
import com.rreganjr.requel.project.command.SetPrimaryScenarioOnUseCaseCommand;
import com.rreganjr.requel.project.command.ConvertStepToScenarioCommand;
import com.rreganjr.requel.project.command.CopyActorCommand;
import com.rreganjr.requel.project.command.CopyGoalCommand;
import com.rreganjr.requel.project.command.CopyScenarioCommand;
import com.rreganjr.requel.project.command.CopyScenarioStepCommand;
import com.rreganjr.requel.project.command.CopyStoryCommand;
import com.rreganjr.requel.project.command.CopyUseCaseCommand;
import com.rreganjr.requel.project.command.DeleteActorCommand;
import com.rreganjr.requel.project.command.DeleteGlossaryTermCommand;
import com.rreganjr.requel.project.command.ReplaceTermTextCommand;
import com.rreganjr.requel.project.command.DeleteGoalCommand;
import com.rreganjr.requel.project.command.DeleteGoalRelationCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteReportGeneratorCommand;
import com.rreganjr.requel.project.command.DeleteScenarioCommand;
import com.rreganjr.requel.project.command.DeleteScenarioStepCommand;
import com.rreganjr.requel.project.command.DeleteStakeholderCommand;
import com.rreganjr.requel.project.command.DeleteStoryCommand;
import com.rreganjr.requel.project.command.DeleteUseCaseCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditAddActorToProjectPositionCommand;
import com.rreganjr.requel.project.command.EditMergeAllStepsPositionCommand;
import com.rreganjr.requel.project.command.EditMergeStepsPositionCommand;
import com.rreganjr.requel.project.command.EditSetStepActorPositionCommand;
import com.rreganjr.requel.project.command.EditAddActorToUseCasePositionCommand;
import com.rreganjr.requel.project.command.EditAddWordToGlossaryPositionCommand;
import com.rreganjr.requel.project.command.AddGlossaryTermRefererCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditGoalRelationCommand;
import com.rreganjr.requel.project.command.EditNonUserStakeholderCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditReportGeneratorCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditStoryCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.command.RepairProjectStakeholdersCommand;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.GenerateReportCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.RemoveActorFromActorContainerCommand;
import com.rreganjr.requel.project.command.RemoveGoalFromGoalContainerCommand;
import com.rreganjr.requel.project.command.RemoveStoryFromStoryContainerCommand;
import com.rreganjr.requel.project.command.RemoveUnneedLexicalIssuesCommand;
import com.rreganjr.requel.project.command.ReplaceGlossaryTermCommand;

/**
 * An implementation of ProjectCommandFactory.
 * 
 * @author ron
 */
@Controller("projectCommandFactory")
@Scope("singleton")
public class ProjectCommandFactoryImpl extends AbstractCommandFactory implements
		ProjectCommandFactory {

	/**
	 * @param creationStrategy -
	 *            the strategy to use for creating new Command instances
	 */
	@Autowired
	public ProjectCommandFactoryImpl(CommandFactoryStrategy creationStrategy) {
		super(creationStrategy);
	}

	@Override
	public EditProjectCommand newEditProjectCommand() {
		return (EditProjectCommand) getCreationStrategy().newInstance(EditProjectCommandImpl.class);
	}

	@Override
	public DeleteProjectCommand newDeleteProjectCommand() {
		return (DeleteProjectCommand) getCreationStrategy().newInstance(
				DeleteProjectCommandImpl.class);
	}

	@Override
	public ExportProjectCommand newExportProjectCommand() {
		return (ExportProjectCommand) getCreationStrategy().newInstance(
				ExportProjectCommandImpl.class);
	}

	@Override
	public ImportProjectCommand newImportProjectCommand() {
		return (ImportProjectCommand) getCreationStrategy().newInstance(
				ImportProjectStreamingCommandImpl.class);
	}

	@Override
	public RepairProjectStakeholdersCommand newRepairProjectStakeholdersCommand() {
		return (RepairProjectStakeholdersCommand) getCreationStrategy().newInstance(
				RepairProjectStakeholdersCommandImpl.class);
	}

	@Override
	public EditUserStakeholderCommand newEditUserStakeholderCommand() {
		return (EditUserStakeholderCommand) getCreationStrategy().newInstance(
				EditUserStakeholderCommandImpl.class);
	}

	@Override
	public EditNonUserStakeholderCommand newEditNonUserStakeholderCommand() {
		return (EditNonUserStakeholderCommand) getCreationStrategy().newInstance(
				EditNonUserStakeholderCommandImpl.class);
	}

	@Override
	public EditGoalCommand newEditGoalCommand() {
		return (EditGoalCommand) getCreationStrategy().newInstance(EditGoalCommandImpl.class);
	}

	@Override
	public EditGoalRelationCommand newEditGoalRelationCommand() {
		return (EditGoalRelationCommand) getCreationStrategy().newInstance(
				EditGoalRelationCommandImpl.class);
	}

	@Override
	public AddGoalToGoalContainerCommand newAddGoalToGoalContainerCommand() {
		return (AddGoalToGoalContainerCommand) getCreationStrategy().newInstance(
				AddGoalToGoalContainerCommandImpl.class);
	}

	@Override
	public RemoveGoalFromGoalContainerCommand newRemoveGoalFromGoalContainerCommand() {
		return (RemoveGoalFromGoalContainerCommand) getCreationStrategy().newInstance(
				RemoveGoalFromGoalContainerCommandImpl.class);
	}

	@Override
	public EditStoryCommand newEditStoryCommand() {
		return (EditStoryCommand) getCreationStrategy().newInstance(EditStoryCommandImpl.class);
	}

	@Override
	public AddStoryToStoryContainerCommand newAddStoryToStoryContainerCommand() {
		return (AddStoryToStoryContainerCommand) getCreationStrategy().newInstance(
				AddStoryToStoryContainerCommandImpl.class);
	}

	@Override
	public RemoveStoryFromStoryContainerCommand newRemoveStoryFromStoryContainerCommand() {
		return (RemoveStoryFromStoryContainerCommand) getCreationStrategy().newInstance(
				RemoveStoryFromStoryContainerCommandImpl.class);
	}

	@Override
	public EditActorCommand newEditActorCommand() {
		return (EditActorCommand) getCreationStrategy().newInstance(EditActorCommandImpl.class);
	}

	@Override
	public AddActorToActorContainerCommand newAddActorToActorContainerCommand() {
		return (AddActorToActorContainerCommand) getCreationStrategy().newInstance(
				AddActorToActorContainerCommandImpl.class);
	}

	@Override
	public RemoveActorFromActorContainerCommand newRemoveActorFromActorContainerCommand() {
		return (RemoveActorFromActorContainerCommand) getCreationStrategy().newInstance(
				RemoveActorFromActorContainerCommandImpl.class);
	}

	public EditGlossaryTermCommand newEditGlossaryTermCommand() {
		return (EditGlossaryTermCommand) getCreationStrategy().newInstance(
				EditGlossaryTermCommandImpl.class);
	}

	public EditProjectDictionaryWordCommand newEditDictionaryWordCommand() {
		return (EditProjectDictionaryWordCommand) getCreationStrategy().newInstance(
				EditDictionaryWordCommandImpl.class);
	}

	@Override
	public AddProjectDictionaryWordCommand newAddProjectDictionaryWordCommand() {
		return (AddProjectDictionaryWordCommand) getCreationStrategy().newInstance(
				AddProjectDictionaryWordCommandImpl.class);
	}

	@Override
	public DeleteProjectDictionaryWordCommand newDeleteProjectDictionaryWordCommand() {
		return (DeleteProjectDictionaryWordCommand) getCreationStrategy().newInstance(
				DeleteProjectDictionaryWordCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.DeleteIgnoredFindingCommand newDeleteIgnoredFindingCommand() {
		return (com.rreganjr.requel.project.command.DeleteIgnoredFindingCommand) getCreationStrategy()
				.newInstance(DeleteIgnoredFindingCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.EditProjectAssistantSettingCommand newEditProjectAssistantSettingCommand() {
		return (com.rreganjr.requel.project.command.EditProjectAssistantSettingCommand) getCreationStrategy()
				.newInstance(EditProjectAssistantSettingCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AssistantDefinitionCommand.Create newCreateAssistantDefinitionCommand() {
		return (com.rreganjr.requel.project.command.AssistantDefinitionCommand.Create) getCreationStrategy()
				.newInstance(AssistantDefinitionCommandImpl.CreateImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AssistantDefinitionCommand.Edit newEditAssistantDefinitionCommand() {
		return (com.rreganjr.requel.project.command.AssistantDefinitionCommand.Edit) getCreationStrategy()
				.newInstance(AssistantDefinitionCommandImpl.EditImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AssistantDefinitionCommand.Fork newForkAssistantDefinitionCommand() {
		return (com.rreganjr.requel.project.command.AssistantDefinitionCommand.Fork) getCreationStrategy()
				.newInstance(AssistantDefinitionCommandImpl.ForkImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AssistantDefinitionCommand.Revert newRevertAssistantDefinitionCommand() {
		return (com.rreganjr.requel.project.command.AssistantDefinitionCommand.Revert) getCreationStrategy()
				.newInstance(AssistantDefinitionCommandImpl.RevertImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AssistantDefinitionCommand.Delete newDeleteAssistantDefinitionCommand() {
		return (com.rreganjr.requel.project.command.AssistantDefinitionCommand.Delete) getCreationStrategy()
				.newInstance(AssistantDefinitionCommandImpl.DeleteImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.EditProjectDataHandlingSettingCommand newEditProjectDataHandlingSettingCommand() {
		return (com.rreganjr.requel.project.command.EditProjectDataHandlingSettingCommand) getCreationStrategy()
				.newInstance(EditProjectDataHandlingSettingCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RecordSourceCommand newRecordSourceCommand() {
		return (com.rreganjr.requel.project.command.RecordSourceCommand) getCreationStrategy()
				.newInstance(RecordSourceCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.LinkSourceCommand newLinkSourceCommand() {
		return (com.rreganjr.requel.project.command.LinkSourceCommand) getCreationStrategy()
				.newInstance(LinkSourceCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.UnlinkSourceCommand newUnlinkSourceCommand() {
		return (com.rreganjr.requel.project.command.UnlinkSourceCommand) getCreationStrategy()
				.newInstance(UnlinkSourceCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.UpsertFromSourceCommand newUpsertFromSourceCommand() {
		return (com.rreganjr.requel.project.command.UpsertFromSourceCommand) getCreationStrategy()
				.newInstance(UpsertFromSourceCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.DeleteSourceCommand newDeleteSourceCommand() {
		return (com.rreganjr.requel.project.command.DeleteSourceCommand) getCreationStrategy()
				.newInstance(DeleteSourceCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AddSourceAuthorityCommand newAddSourceAuthorityCommand() {
		return (com.rreganjr.requel.project.command.AddSourceAuthorityCommand) getCreationStrategy()
				.newInstance(AddSourceAuthorityCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RemoveSourceAuthorityCommand newRemoveSourceAuthorityCommand() {
		return (com.rreganjr.requel.project.command.RemoveSourceAuthorityCommand) getCreationStrategy()
				.newInstance(RemoveSourceAuthorityCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AnalyzeProjectCommand newAnalyzeProjectCommand() {
		return (com.rreganjr.requel.project.command.AnalyzeProjectCommand) getCreationStrategy()
				.newInstance(AnalyzeProjectCommandImpl.class);
	}

	@Override
	public AddInstallDictionaryWordCommand newAddInstallDictionaryWordCommand() {
		return (AddInstallDictionaryWordCommand) getCreationStrategy().newInstance(
				AddInstallDictionaryWordCommandImpl.class);
	}

	@Override
	public DeleteInstallDictionaryWordCommand newDeleteInstallDictionaryWordCommand() {
		return (DeleteInstallDictionaryWordCommand) getCreationStrategy().newInstance(
				DeleteInstallDictionaryWordCommandImpl.class);
	}

	public AddGlossaryTermRefererCommand newAddGlossaryTermRefererCommand() {
		return (AddGlossaryTermRefererCommand) getCreationStrategy().newInstance(
				AddGlossaryTermRefererCommandImpl.class);
	}

	public EditAddWordToGlossaryPositionCommand newEditAddWordToGlossaryPositionCommand() {
		return (EditAddWordToGlossaryPositionCommand) getCreationStrategy().newInstance(
				EditAddWordToGlossaryPositionCommandImpl.class);
	}

	@Override
	public EditAddActorToProjectPositionCommand newEditAddActorToProjectPositionCommand() {
		return (EditAddActorToProjectPositionCommand) getCreationStrategy().newInstance(
				EditAddActorToProjectPositionCommandImpl.class);
	}

	@Override
	public EditMergeStepsPositionCommand newEditMergeStepsPositionCommand() {
		return (EditMergeStepsPositionCommand) getCreationStrategy().newInstance(
				EditMergeStepsPositionCommandImpl.class);
	}

	@Override
	public EditMergeAllStepsPositionCommand newEditMergeAllStepsPositionCommand() {
		return (EditMergeAllStepsPositionCommand) getCreationStrategy().newInstance(
				EditMergeAllStepsPositionCommandImpl.class);
	}

	@Override
	public EditSetStepActorPositionCommand newEditSetStepActorPositionCommand() {
		return (EditSetStepActorPositionCommand) getCreationStrategy().newInstance(
				EditSetStepActorPositionCommandImpl.class);
	}

	@Override
	public EditAddActorToUseCasePositionCommand newEditAddActorToUseCasePositionCommand() {
		return (EditAddActorToUseCasePositionCommand) getCreationStrategy().newInstance(
				EditAddActorToUseCasePositionCommandImpl.class);
	}

	@Override
	public ReplaceGlossaryTermCommand newReplaceGlossaryTermCommand() {
		return (ReplaceGlossaryTermCommand) getCreationStrategy().newInstance(
				ReplaceGlossaryTermCommandImpl.class);
	}

	@Override
	public EditUseCaseCommand newEditUseCaseCommand() {
		return (EditUseCaseCommand) getCreationStrategy().newInstance(EditUseCaseCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AddScenarioToStoryCommand newAddScenarioToStoryCommand() {
		return (com.rreganjr.requel.project.command.AddScenarioToStoryCommand) getCreationStrategy()
				.newInstance(AddScenarioToStoryCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RemoveScenarioFromStoryCommand newRemoveScenarioFromStoryCommand() {
		return (com.rreganjr.requel.project.command.RemoveScenarioFromStoryCommand) getCreationStrategy()
				.newInstance(RemoveScenarioFromStoryCommandImpl.class);
	}

	@Override
	public AddScenarioToUseCaseCommand newAddScenarioToUseCaseCommand() {
		return (AddScenarioToUseCaseCommand) getCreationStrategy().newInstance(AddScenarioToUseCaseCommandImpl.class);
	}

	@Override
	public RemoveScenarioFromUseCaseCommand newRemoveScenarioFromUseCaseCommand() {
		return (RemoveScenarioFromUseCaseCommand) getCreationStrategy().newInstance(RemoveScenarioFromUseCaseCommandImpl.class);
	}

	@Override
	public SetPrimaryScenarioOnUseCaseCommand newSetPrimaryScenarioOnUseCaseCommand() {
		return (SetPrimaryScenarioOnUseCaseCommand) getCreationStrategy().newInstance(SetPrimaryScenarioOnUseCaseCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.SetReviewStatusCommand newSetReviewStatusCommand() {
		return (com.rreganjr.requel.project.command.SetReviewStatusCommand) getCreationStrategy()
				.newInstance(SetReviewStatusCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.ApproveCommand newApproveCommand() {
		return (com.rreganjr.requel.project.command.ApproveCommand) getCreationStrategy()
				.newInstance(ApproveCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RevokeApprovalCommand newRevokeApprovalCommand() {
		return (com.rreganjr.requel.project.command.RevokeApprovalCommand) getCreationStrategy()
				.newInstance(RevokeApprovalCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.CreateBaselineCommand newCreateBaselineCommand() {
		return (com.rreganjr.requel.project.command.CreateBaselineCommand) getCreationStrategy()
				.newInstance(CreateBaselineCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.EditBaselineCommand newEditBaselineCommand() {
		return (com.rreganjr.requel.project.command.EditBaselineCommand) getCreationStrategy()
				.newInstance(EditBaselineCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.DeleteBaselineCommand newDeleteBaselineCommand() {
		return (com.rreganjr.requel.project.command.DeleteBaselineCommand) getCreationStrategy()
				.newInstance(DeleteBaselineCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RestoreBaselineCommand newRestoreBaselineCommand() {
		return (com.rreganjr.requel.project.command.RestoreBaselineCommand) getCreationStrategy()
				.newInstance(RestoreBaselineCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RestoreBaselineOverProjectCommand newRestoreBaselineOverProjectCommand() {
		return (com.rreganjr.requel.project.command.RestoreBaselineOverProjectCommand) getCreationStrategy()
				.newInstance(RestoreBaselineOverProjectCommandImpl.class);
	}

	@Override
	public CopyUseCaseCommand newCopyUseCaseCommand() {
		return (CopyUseCaseCommand) getCreationStrategy().newInstance(CopyUseCaseCommandImpl.class);
	}

	@Override
	public CopyStoryCommand newCopyStoryCommand() {
		return (CopyStoryCommand) getCreationStrategy().newInstance(CopyStoryCommandImpl.class);
	}

	@Override
	public CopyActorCommand newCopyActorCommand() {
		return (CopyActorCommand) getCreationStrategy().newInstance(CopyActorCommandImpl.class);
	}

	@Override
	public CopyGoalCommand newCopyGoalCommand() {
		return (CopyGoalCommand) getCreationStrategy().newInstance(CopyGoalCommandImpl.class);
	}

	@Override
	public EditScenarioCommand newEditScenarioCommand() {
		return (EditScenarioCommand) getCreationStrategy().newInstance(
				EditScenarioCommandImpl.class);
	}

	@Override
	public CopyScenarioCommand newCopyScenarioCommand() {
		return (CopyScenarioCommand) getCreationStrategy().newInstance(
				CopyScenarioCommandImpl.class);
	}

	@Override
	public CopyScenarioStepCommand newCopyScenarioStepCommand() {
		return (CopyScenarioStepCommand) getCreationStrategy().newInstance(
				CopyScenarioStepCommandImpl.class);
	}

	@Override
	public EditScenarioStepCommand newEditScenarioStepCommand() {
		return (EditScenarioStepCommand) getCreationStrategy().newInstance(
				EditScenarioStepCommandImpl.class);
	}

	@Override
	public ConvertStepToScenarioCommand newConvertStepToScenarioCommand() {
		return (ConvertStepToScenarioCommand) getCreationStrategy().newInstance(
				ConvertStepToScenarioCommandImpl.class);
	}

	@Override
	public EditReportGeneratorCommand newEditReportGeneratorCommand() {
		return (EditReportGeneratorCommand) getCreationStrategy().newInstance(
				EditReportGeneratorCommandImpl.class);
	}

	@Override
	public GenerateReportCommand newGenerateReportCommand() {
		return (GenerateReportCommand) getCreationStrategy().newInstance(
				GenerateReportCommandImpl.class);
	}

	@Override
	public DeleteActorCommand newDeleteActorCommand() {
		return (DeleteActorCommand) getCreationStrategy().newInstance(DeleteActorCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.EditSolutionElementCommand newEditSolutionElementCommand() {
		return (com.rreganjr.requel.project.command.EditSolutionElementCommand) getCreationStrategy()
				.newInstance(EditSolutionElementCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.MoveSolutionElementCommand newMoveSolutionElementCommand() {
		return (com.rreganjr.requel.project.command.MoveSolutionElementCommand) getCreationStrategy()
				.newInstance(MoveSolutionElementCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.DeleteSolutionElementCommand newDeleteSolutionElementCommand() {
		return (com.rreganjr.requel.project.command.DeleteSolutionElementCommand) getCreationStrategy()
				.newInstance(DeleteSolutionElementCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.EditModelRelationshipCommand newEditModelRelationshipCommand() {
		return (com.rreganjr.requel.project.command.EditModelRelationshipCommand) getCreationStrategy()
				.newInstance(EditModelRelationshipCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.DeleteModelRelationshipCommand newDeleteModelRelationshipCommand() {
		return (com.rreganjr.requel.project.command.DeleteModelRelationshipCommand) getCreationStrategy()
				.newInstance(DeleteModelRelationshipCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand newAddUseCaseToRelationshipCommand() {
		return (com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand) getCreationStrategy()
				.newInstance(AddUseCaseToRelationshipCommandImpl.class);
	}

	@Override
	public com.rreganjr.requel.project.command.RemoveUseCaseFromRelationshipCommand newRemoveUseCaseFromRelationshipCommand() {
		return (com.rreganjr.requel.project.command.RemoveUseCaseFromRelationshipCommand) getCreationStrategy()
				.newInstance(RemoveUseCaseFromRelationshipCommandImpl.class);
	}

	@Override
	public DeleteGlossaryTermCommand newDeleteGlossaryTermCommand() {
		return (DeleteGlossaryTermCommand) getCreationStrategy().newInstance(
				DeleteGlossaryTermCommandImpl.class);
	}

	@Override
	public ReplaceTermTextCommand newReplaceTermTextCommand() {
		return (ReplaceTermTextCommand) getCreationStrategy().newInstance(
				ReplaceTermTextCommandImpl.class);
	}

	@Override
	public DeleteReportGeneratorCommand newDeleteReportGeneratorCommand() {
		return (DeleteReportGeneratorCommand) getCreationStrategy().newInstance(
				DeleteReportGeneratorCommandImpl.class);
	}

	@Override
	public DeleteScenarioCommand newDeleteScenarioCommand() {
		return (DeleteScenarioCommand) getCreationStrategy().newInstance(
				DeleteScenarioCommandImpl.class);
	}

	@Override
	public DeleteScenarioStepCommand newDeleteScenarioStepCommand() {
		return (DeleteScenarioStepCommand) getCreationStrategy().newInstance(
				DeleteScenarioStepCommandImpl.class);
	}

	@Override
	public DeleteStakeholderCommand newDeleteStakeholderCommand() {
		return (DeleteStakeholderCommand) getCreationStrategy().newInstance(
				DeleteStakeholderCommandImpl.class);
	}

	@Override
	public DeleteStoryCommand newDeleteStoryCommand() {
		return (DeleteStoryCommand) getCreationStrategy().newInstance(DeleteStoryCommandImpl.class);
	}

	@Override
	public DeleteUseCaseCommand newDeleteUseCaseCommand() {
		return (DeleteUseCaseCommand) getCreationStrategy().newInstance(
				DeleteUseCaseCommandImpl.class);
	}

	@Override
	public DeleteGoalCommand newDeleteGoalCommand() {
		return (DeleteGoalCommand) getCreationStrategy().newInstance(DeleteGoalCommandImpl.class);
	}

	@Override
	public DeleteGoalRelationCommand newDeleteGoalRelationCommand() {
		return (DeleteGoalRelationCommand) getCreationStrategy().newInstance(
				DeleteGoalRelationCommandImpl.class);
	}

	@Override
	public RemoveUnneedLexicalIssuesCommand newRemoveUnneedLexicalIssuesCommand() {
		return (RemoveUnneedLexicalIssuesCommand) getCreationStrategy().newInstance(
				RemoveUnneedLexicalIssuesCommandImpl.class);
	}
}
