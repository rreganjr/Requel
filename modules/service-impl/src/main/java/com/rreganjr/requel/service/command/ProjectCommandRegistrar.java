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
package com.rreganjr.requel.service.command;

import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.nlp.dictionary.DictionaryRepository;
import com.rreganjr.nlp.dictionary.InstallDictionaryWord;
import com.rreganjr.nlp.dictionary.ProjectDictionaryWord;
import com.rreganjr.requel.project.command.AddInstallDictionaryWordCommand;
import com.rreganjr.requel.project.command.AddProjectDictionaryWordCommand;
import com.rreganjr.requel.project.command.DeleteInstallDictionaryWordCommand;
import com.rreganjr.requel.project.command.DeleteProjectDictionaryWordCommand;
import com.rreganjr.requel.service.api.dto.AddInstallDictionaryWordInput;
import com.rreganjr.requel.service.api.dto.AddProjectDictionaryWordInput;
import com.rreganjr.requel.service.api.dto.DeleteInstallDictionaryWordInput;
import com.rreganjr.requel.service.api.dto.DeleteProjectDictionaryWordInput;
import com.rreganjr.requel.service.api.dto.DictionaryWordDto;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorContainer;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalContainer;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SharedStepChangedException;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryContainer;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.validator.EntityValidationException;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.command.AddActorToActorContainerCommand;
import com.rreganjr.requel.project.command.AddGoalToGoalContainerCommand;
import com.rreganjr.requel.project.command.AddScenarioToUseCaseCommand;
import com.rreganjr.requel.project.command.AddStoryToStoryContainerCommand;
import com.rreganjr.requel.project.command.CopyActorCommand;
import com.rreganjr.requel.project.command.CopyGoalCommand;
import com.rreganjr.requel.project.command.CopyScenarioCommand;
import com.rreganjr.requel.project.command.CopyStoryCommand;
import com.rreganjr.requel.project.command.CopyUseCaseCommand;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.command.DeleteActorCommand;
import com.rreganjr.requel.project.command.DeleteReportGeneratorCommand;
import com.rreganjr.requel.project.command.EditReportGeneratorCommand;
import com.rreganjr.requel.project.command.DeleteGlossaryTermCommand;
import com.rreganjr.requel.project.command.ReplaceTermTextCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteGoalCommand;
import com.rreganjr.requel.project.command.DeleteGoalRelationCommand;
import com.rreganjr.requel.project.command.DeleteScenarioCommand;
import com.rreganjr.requel.project.command.DeleteStakeholderCommand;
import com.rreganjr.requel.project.command.DeleteStoryCommand;
import com.rreganjr.requel.project.command.DeleteUseCaseCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditGoalRelationCommand;
import com.rreganjr.requel.project.command.EditNonUserStakeholderCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.ConvertStepToScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditStoryCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.command.RepairProjectStakeholdersCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.RemoveActorFromActorContainerCommand;
import com.rreganjr.requel.project.command.RemoveGoalFromGoalContainerCommand;
import com.rreganjr.requel.project.command.RemoveScenarioFromUseCaseCommand;
import com.rreganjr.requel.project.command.SetPrimaryScenarioOnUseCaseCommand;
import com.rreganjr.requel.project.command.RemoveStoryFromStoryContainerCommand;
import com.rreganjr.requel.service.api.CommandRegistry;
import com.rreganjr.requel.service.api.dto.ActorDto;
import com.rreganjr.requel.service.api.dto.AddActorToActorContainerInput;
import com.rreganjr.requel.service.api.dto.AddGoalToGoalContainerInput;
import com.rreganjr.requel.service.api.dto.AddScenarioToUseCaseInput;
import com.rreganjr.requel.service.api.dto.AddStoryToStoryContainerInput;
import com.rreganjr.requel.service.api.dto.CopyActorInput;
import com.rreganjr.requel.service.api.dto.CopyGoalInput;
import com.rreganjr.requel.service.api.dto.ConvertStepToScenarioInput;
import com.rreganjr.requel.service.api.dto.CopyScenarioInput;
import com.rreganjr.requel.service.api.dto.CopyStoryInput;
import com.rreganjr.requel.service.api.dto.CopyUseCaseInput;
import com.rreganjr.requel.service.api.dto.DeleteActorInput;
import com.rreganjr.requel.service.api.dto.DeleteScenarioInput;
import com.rreganjr.requel.service.api.dto.DeleteProjectInput;
import com.rreganjr.requel.service.api.dto.RepairProjectStakeholdersInput;
import com.rreganjr.requel.service.api.dto.RepairProjectStakeholdersResultDto;
import com.rreganjr.requel.service.api.dto.DeleteGoalInput;
import com.rreganjr.requel.service.api.dto.DeleteGoalRelationInput;
import com.rreganjr.requel.service.api.dto.DeleteStakeholderInput;
import com.rreganjr.requel.service.api.dto.DeleteStoryInput;
import com.rreganjr.requel.service.api.dto.DeleteUseCaseInput;
import com.rreganjr.requel.service.api.dto.EditActorInput;
import com.rreganjr.requel.service.api.dto.EditScenarioInput;
import com.rreganjr.requel.service.api.dto.EditScenarioStepInput;
import com.rreganjr.requel.service.api.dto.EditStepInput;
import com.rreganjr.requel.service.api.dto.EditGoalInput;
import com.rreganjr.requel.service.api.dto.EditGoalRelationInput;
import com.rreganjr.requel.service.api.dto.EditNonUserStakeholderInput;
import com.rreganjr.requel.service.api.dto.EditProjectInput;
import com.rreganjr.requel.service.api.dto.EditStoryInput;
import com.rreganjr.requel.service.api.dto.EditUseCaseInput;
import com.rreganjr.requel.service.api.dto.EditUserStakeholderInput;
import com.rreganjr.requel.service.api.dto.ImportProjectInput;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.RemoveActorFromActorContainerInput;
import com.rreganjr.requel.service.api.dto.RemoveGoalFromGoalContainerInput;
import com.rreganjr.requel.service.api.dto.RemoveScenarioFromUseCaseInput;
import com.rreganjr.requel.service.api.dto.SetPrimaryScenarioInput;
import com.rreganjr.requel.service.api.dto.RemoveStoryFromStoryContainerInput;
import com.rreganjr.requel.service.api.dto.DeleteGlossaryTermInput;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.ReplaceTermTextInput;
import com.rreganjr.requel.service.api.dto.ReplaceTermTextResultDto;
import com.rreganjr.requel.service.api.dto.DeleteReportGeneratorInput;
import com.rreganjr.requel.service.api.dto.EditGlossaryTermInput;
import com.rreganjr.requel.service.api.dto.EditReportGeneratorInput;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.ReportGeneratorDto;
import com.rreganjr.requel.service.query.ProjectQueryController;

import jakarta.annotation.PostConstruct;

/**
 * Registers all project domain command types with the CQRS command registry at startup.
 * Input applicators (DTO → command setter mapping) are added in Phase 1/2 as Angular
 * pages are built. Until then, commands are registered with no input mapping.
 */
@Component
public class ProjectCommandRegistrar {

    private static final Logger log = LoggerFactory.getLogger(ProjectCommandRegistrar.class);

    private final ProjectCommandFactory factory;
    private final ProjectRepository projectRepository;
    private final CommandRegistry registry;
    private final DictionaryRepository dictionaryRepository;

    /** #649: uploads may be larger than this for a baseline history, and not for a project. */
    @org.springframework.beans.factory.annotation.Value("${requel.projects.import.max-bytes:10485760}")
    private long maxProjectFileBytes = 10 * 1024 * 1024;

    public ProjectCommandRegistrar(ProjectCommandFactory factory,
                                   ProjectRepository projectRepository,
                                   CommandRegistry registry,
                                   DictionaryRepository dictionaryRepository) {
        this.factory = factory;
        this.projectRepository = projectRepository;
        this.registry = registry;
        this.dictionaryRepository = dictionaryRepository;
    }

    /**
     * Issue #370: a definition command writes a project's definitions, or an organization's when
     * organizationName is given (the command refuses both or neither).
     */
    private void definitionScope(com.rreganjr.requel.project.command.AssistantDefinitionCommand c,
            String projectName, String organizationName) {
        if (projectName != null && !projectName.isBlank()) {
            c.setProject(projectRepository.findProjectByName(projectName));
        }
        c.setOrganizationName(organizationName);
    }

    @PostConstruct
    void registerCommands() {
        // Project
        registry.register("EditProject", EditProjectInput.class,
                factory::newEditProjectCommand,
                (cmd, input) -> {
                    EditProjectCommand c = (EditProjectCommand) cmd;
                    EditProjectInput i = (EditProjectInput) input;

                    // projectName selects the project to edit; null creates one. A name that matches
                    // no project is refused like every other project-scoped command (#340): it used
                    // to fall through to create, so a misspelled name made a second project.
                    if (i.projectName() != null) {
                        c.setProject(projectRepository.findProjectByName(i.projectName()));
                    }
                    // Caller's version drives the optimistic-lock check on update (issue #108).
                    c.setExpectedVersion(i.version());

                    if (i.name() != null) c.setName(i.name());
                    if (i.description() != null) c.setText(i.description());
                    if (i.organizationId() != null) c.setOrganizationId(i.organizationId());
                    if (i.organizationName() != null) c.setOrganizationName(i.organizationName());
                },
                null, // no file
                cmd -> toDto(((EditProjectCommand) cmd).getProject()));
        registry.register("ExportProject", factory::newExportProjectCommand);
        registry.register("ImportProject", ImportProjectInput.class,
                factory::newImportProjectCommand,
                (cmd, input) -> {
                    ImportProjectCommand c = (ImportProjectCommand) cmd;
                    ImportProjectInput i = (ImportProjectInput) input;
                    if (i.name() != null && !i.name().isBlank()) c.setName(i.name());
                    if (Boolean.TRUE.equals(i.enableAnalysis())) c.setAnalysisEnabled(true);
                },
                (cmd, file) -> {
                    ImportProjectCommand c = (ImportProjectCommand) cmd;
                    MultipartFile mf = (MultipartFile) file;
                    if (mf.getSize() > maxProjectFileBytes) {
                        throw new IllegalArgumentException("The project file is " + mf.getSize()
                                + " bytes; the limit is " + maxProjectFileBytes
                                + " (requel.projects.import.max-bytes).");
                    }
                    try (InputStream in = mf.getInputStream()) {
                        c.setInputStream(in);
                    } catch (IOException e) {
                        throw new IllegalStateException("Failed to read uploaded file", e);
                    }
                },
                cmd -> toDto(((ImportProjectCommand) cmd).getProject()));

        registry.register("DeleteProject", DeleteProjectInput.class,
                factory::newDeleteProjectCommand,
                (cmd, input) -> {
                    DeleteProjectCommand c = (DeleteProjectCommand) cmd;
                    DeleteProjectInput i = (DeleteProjectInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProject(project);
                    // Caller's version drives the optimistic-lock check (issue #108).
                    c.setExpectedVersion(i.version());
                });

        // Administrative repair (#256). Denied on the gateway - creating stakeholder rows and
        // granting permissions is identity management, the same category as EditUserStakeholder,
        // which the gateway denylist already excludes by design.
        registry.register("RepairProjectStakeholders", RepairProjectStakeholdersInput.class,
                factory::newRepairProjectStakeholdersCommand,
                (cmd, input) -> {
                    RepairProjectStakeholdersCommand c = (RepairProjectStakeholdersCommand) cmd;
                    RepairProjectStakeholdersInput i = (RepairProjectStakeholdersInput) input;
                    c.setProjectName(i.projectName());
                },
                null, // no file
                cmd -> {
                    RepairProjectStakeholdersCommand c = (RepairProjectStakeholdersCommand) cmd;
                    return new RepairProjectStakeholdersResultDto(c.getProjectsScanned(),
                            c.getStakeholdersCreated(), c.getPermissionsGranted(),
                            c.getPermissionsRevoked(), c.getProjectsSkipped());
                });

        // Stakeholders
        registry.register("EditUserStakeholder", EditUserStakeholderInput.class,
                factory::newEditUserStakeholderCommand,
                (cmd, input) -> {
                    EditUserStakeholderCommand c = (EditUserStakeholderCommand) cmd;
                    EditUserStakeholderInput i = (EditUserStakeholderInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    c.setUsername(i.username());
                    if (i.teamName() != null) c.setTeamName(i.teamName());
                    if (i.permissionKeys() != null) c.setStakeholderPermissions(new HashSet<>(i.permissionKeys()));
                    // For edit (caller supplies a version): resolve the existing stakeholder by its
                    // natural key (project + username) and apply the optimistic-lock check (issue
                    // #108). Without a version this is treated as a create (unchanged behavior).
                    if (i.version() != null) {
                        UserStakeholder existing = findUserStakeholderByUsername(project, i.username());
                        if (existing != null) c.setStakeholder(existing);
                        c.setExpectedVersion(i.version());
                    }
                },
                null, // no file
                cmd -> ProjectQueryController.toStakeholderDto(
                        ((EditUserStakeholderCommand) cmd).getStakeholder()));

        registry.register("EditNonUserStakeholder", EditNonUserStakeholderInput.class,
                factory::newEditNonUserStakeholderCommand,
                (cmd, input) -> {
                    EditNonUserStakeholderCommand c = (EditNonUserStakeholderCommand) cmd;
                    EditNonUserStakeholderInput i = (EditNonUserStakeholderInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                    // For edit: find existing non-user stakeholder by ID
                    if (i.stakeholderId() != null) {
                        Stakeholder found = findStakeholderById(project, i.stakeholderId());
                        // #345: a user stakeholder's id used to fail here with a ClassCastException.
                        if (!(found instanceof NonUserStakeholder existing)) {
                            throw new IllegalArgumentException("Stakeholder " + i.stakeholderId()
                                    + " is a user stakeholder; edit it with EditUserStakeholder.");
                        }
                        c.setStakeholder(existing);
                        c.setExpectedVersion(i.version());
                    }
                },
                null, // no file
                cmd -> ProjectQueryController.toStakeholderDto(
                        ((EditNonUserStakeholderCommand) cmd).getStakeholder()));

        registry.register("DeleteStakeholder", DeleteStakeholderInput.class,
                factory::newDeleteStakeholderCommand,
                (cmd, input) -> {
                    DeleteStakeholderCommand c = (DeleteStakeholderCommand) cmd;
                    DeleteStakeholderInput i = (DeleteStakeholderInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    Stakeholder stakeholder = findStakeholderById(project, i.stakeholderId());
                    c.setStakeholder(stakeholder);
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });

        // Goals
        registry.register("EditGoal", EditGoalInput.class,
                factory::newEditGoalCommand,
                (cmd, input) -> {
                    EditGoalCommand c = (EditGoalCommand) cmd;
                    EditGoalInput i = (EditGoalInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    if (i.goalId() != null) {
                        c.setGoal(findGoalById(project, i.goalId()));
                        // Wire the caller-supplied optimistic-lock version (issue #108).
                        c.setExpectedVersion(i.version());
                    } else {
                        c.setGoalContainer(project);
                    }
                    c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                },
                null,
                cmd -> ProjectQueryController.toGoalDetailDto(((EditGoalCommand) cmd).getGoal()));

        registry.register("EditGoalRelation", EditGoalRelationInput.class,
                factory::newEditGoalRelationCommand,
                (cmd, input) -> {
                    EditGoalRelationCommand c = (EditGoalRelationCommand) cmd;
                    EditGoalRelationInput i = (EditGoalRelationInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    c.setFromGoal(i.fromGoalName());
                    c.setToGoal(i.toGoalName());
                    c.setRelationType(i.relationType());
                    // For edit (caller supplies a version): resolve the existing relation by its
                    // natural key (from/to goal) and apply the optimistic-lock check (issue #108).
                    // Without a version this is treated as a create (unchanged behavior).
                    if (i.version() != null) {
                        GoalRelation existing = findGoalRelationById(project, i.fromGoalName(), i.toGoalName());
                        if (existing != null) c.setGoalRelation(existing);
                        c.setExpectedVersion(i.version());
                    }
                });

        registry.register("DeleteGoalRelation", DeleteGoalRelationInput.class,
                factory::newDeleteGoalRelationCommand,
                (cmd, input) -> {
                    DeleteGoalRelationCommand c = (DeleteGoalRelationCommand) cmd;
                    DeleteGoalRelationInput i = (DeleteGoalRelationInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setGoalRelation(findGoalRelationByIdFromProject(project, i.goalRelationId()));
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });

        registry.register("CopyGoal", CopyGoalInput.class,
                factory::newCopyGoalCommand,
                (cmd, input) -> {
                    CopyGoalCommand c = (CopyGoalCommand) cmd;
                    CopyGoalInput i = (CopyGoalInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setOriginalGoal(findGoalById(project, i.goalId()));
                    if (i.newGoalName() != null) c.setNewGoalName(i.newGoalName());
                },
                null,
                cmd -> ProjectQueryController.toGoalDetailDto(((CopyGoalCommand) cmd).getNewGoal()));

        registry.register("DeleteGoal", DeleteGoalInput.class,
                factory::newDeleteGoalCommand,
                (cmd, input) -> {
                    DeleteGoalCommand c = (DeleteGoalCommand) cmd;
                    DeleteGoalInput i = (DeleteGoalInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setGoal(findGoalById(project, i.goalId()));
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });

        registry.register("AddGoalToGoalContainer", AddGoalToGoalContainerInput.class,
                factory::newAddGoalToGoalContainerCommand,
                (cmd, input) -> {
                    AddGoalToGoalContainerCommand c = (AddGoalToGoalContainerCommand) cmd;
                    AddGoalToGoalContainerInput i = (AddGoalToGoalContainerInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    GoalContainer container = findGoalContainerById(project, i.goalContainerId(), i.containerType());
                    c.setGoalContainer(container);
                    c.setGoal(findGoalById(project, i.goalId()));
                },
                null,
                cmd -> ProjectQueryController.toContainerDetailDto(
                        ((AddGoalToGoalContainerCommand) cmd).getGoalContainer(), this::usesOf),
                cmd -> ProjectQueryController.toGoalDetailDto(
                        ((AddGoalToGoalContainerCommand) cmd).getGoal()),
                null);

        registry.register("RemoveGoalFromGoalContainer", RemoveGoalFromGoalContainerInput.class,
                factory::newRemoveGoalFromGoalContainerCommand,
                (cmd, input) -> {
                    RemoveGoalFromGoalContainerCommand c = (RemoveGoalFromGoalContainerCommand) cmd;
                    RemoveGoalFromGoalContainerInput i = (RemoveGoalFromGoalContainerInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    GoalContainer container = findGoalContainerById(project, i.goalContainerId(), i.containerType());
                    c.setGoalContainer(container);
                    c.setGoal(findGoalById(project, i.goalId()));
                },
                null,
                cmd -> ProjectQueryController.toContainerDetailDto(
                        ((RemoveGoalFromGoalContainerCommand) cmd).getGoalContainer(), this::usesOf),
                cmd -> ProjectQueryController.toGoalDetailDto(
                        ((RemoveGoalFromGoalContainerCommand) cmd).getGoal()),
                null);

        // Stories
        registry.register("EditStory", EditStoryInput.class,
                factory::newEditStoryCommand,
                (cmd, input) -> {
                    EditStoryCommand c = (EditStoryCommand) cmd;
                    EditStoryInput i = (EditStoryInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    if (i.storyId() != null) {
                        c.setStory(findStoryById(project, i.storyId()));
                        c.setExpectedVersion(i.version());
                    } else {
                        c.setStoryContainer(project);
                    }
                    c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                    if (i.storyTypeName() != null) c.setStoryTypeName(i.storyTypeName());
                    c.setPrimaryActorName(i.primaryActorName());
                },
                null,
                cmd -> ProjectQueryController.toStoryDetailDto(((EditStoryCommand) cmd).getStory()));

        registry.register("CopyStory", CopyStoryInput.class,
                factory::newCopyStoryCommand,
                (cmd, input) -> {
                    CopyStoryCommand c = (CopyStoryCommand) cmd;
                    CopyStoryInput i = (CopyStoryInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setOriginalStory(findStoryById(project, i.storyId()));
                    if (i.newStoryName() != null) c.setNewStoryName(i.newStoryName());
                },
                null,
                cmd -> ProjectQueryController.toStoryDetailDto(((CopyStoryCommand) cmd).getNewStory()));

        registry.register("DeleteStory", DeleteStoryInput.class,
                factory::newDeleteStoryCommand,
                (cmd, input) -> {
                    DeleteStoryCommand c = (DeleteStoryCommand) cmd;
                    DeleteStoryInput i = (DeleteStoryInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setStory(findStoryById(project, i.storyId()));
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });

        registry.register("AddStoryToStoryContainer", AddStoryToStoryContainerInput.class,
                factory::newAddStoryToStoryContainerCommand,
                (cmd, input) -> {
                    AddStoryToStoryContainerCommand c = (AddStoryToStoryContainerCommand) cmd;
                    AddStoryToStoryContainerInput i = (AddStoryToStoryContainerInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setStoryContainer(findStoryContainerById(project, i.storyContainerId(), i.containerType()));
                    c.setStory(findStoryById(project, i.storyId()));
                },
                null,
                cmd -> ProjectQueryController.toContainerDetailDto(
                        ((AddStoryToStoryContainerCommand) cmd).getStoryContainer(), this::usesOf),
                cmd -> ProjectQueryController.toStoryDetailDto(
                        ((AddStoryToStoryContainerCommand) cmd).getStory()),
                null);

        registry.register("RemoveStoryFromStoryContainer", RemoveStoryFromStoryContainerInput.class,
                factory::newRemoveStoryFromStoryContainerCommand,
                (cmd, input) -> {
                    RemoveStoryFromStoryContainerCommand c = (RemoveStoryFromStoryContainerCommand) cmd;
                    RemoveStoryFromStoryContainerInput i = (RemoveStoryFromStoryContainerInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setStoryContainer(findStoryContainerById(project, i.storyContainerId(), i.containerType()));
                    c.setStory(findStoryById(project, i.storyId()));
                },
                null,
                cmd -> ProjectQueryController.toContainerDetailDto(
                        ((RemoveStoryFromStoryContainerCommand) cmd).getStoryContainer(), this::usesOf),
                cmd -> ProjectQueryController.toStoryDetailDto(
                        ((RemoveStoryFromStoryContainerCommand) cmd).getStory()),
                null);

        // Actors
        registry.register("EditActor", EditActorInput.class,
                factory::newEditActorCommand,
                (cmd, input) -> {
                    EditActorCommand c = (EditActorCommand) cmd;
                    EditActorInput i = (EditActorInput) input;
                    if (i.kind() != null) c.setKind(com.rreganjr.requel.project.ActorKind.parse(i.kind()));
                    Project project = projectRepository.findProjectByName(i.projectName());
                    if (i.actorId() != null) {
                        c.setActor(findActorById(project, i.actorId()));
                        c.setExpectedVersion(i.version());
                    } else {
                        c.setActorContainer(project);
                    }
                    c.setName(i.name());
                    if (i.description() != null) c.setText(i.description());
                    c.setProjectOrDomain(project);
                },
                null,
                cmd -> actorDto(((EditActorCommand) cmd).getActor()));

        registry.register("AddActorToActorContainer", AddActorToActorContainerInput.class,
                factory::newAddActorToActorContainerCommand,
                (cmd, input) -> {
                    AddActorToActorContainerCommand c = (AddActorToActorContainerCommand) cmd;
                    AddActorToActorContainerInput i = (AddActorToActorContainerInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setActorContainer(findActorContainerById(project, i.actorContainerId(), i.containerType()));
                    c.setActor(findActorById(project, i.actorId()));
                },
                null,
                cmd -> ProjectQueryController.toContainerDetailDto(
                        ((AddActorToActorContainerCommand) cmd).getActorContainer(), this::usesOf),
                cmd -> actorDto(
                        ((AddActorToActorContainerCommand) cmd).getActor()),
                null);

        registry.register("RemoveActorFromActorContainer", RemoveActorFromActorContainerInput.class,
                factory::newRemoveActorFromActorContainerCommand,
                (cmd, input) -> {
                    RemoveActorFromActorContainerCommand c = (RemoveActorFromActorContainerCommand) cmd;
                    RemoveActorFromActorContainerInput i = (RemoveActorFromActorContainerInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setActorContainer(findActorContainerById(project, i.actorContainerId(), i.containerType()));
                    c.setActor(findActorById(project, i.actorId()));
                },
                null,
                cmd -> ProjectQueryController.toContainerDetailDto(
                        ((RemoveActorFromActorContainerCommand) cmd).getActorContainer(), this::usesOf),
                cmd -> actorDto(
                        ((RemoveActorFromActorContainerCommand) cmd).getActor()),
                null);
        registry.register("CopyActor", CopyActorInput.class,
                factory::newCopyActorCommand,
                (cmd, input) -> {
                    CopyActorCommand c = (CopyActorCommand) cmd;
                    CopyActorInput i = (CopyActorInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setOriginalActor(findActorById(project, i.actorId()));
                    if (i.newActorName() != null) c.setNewActorName(i.newActorName());
                },
                null,
                cmd -> actorDto(((CopyActorCommand) cmd).getNewActor()));

        registry.register("DeleteActor", DeleteActorInput.class,
                factory::newDeleteActorCommand,
                (cmd, input) -> {
                    DeleteActorCommand c = (DeleteActorCommand) cmd;
                    DeleteActorInput i = (DeleteActorInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setActor(findActorById(project, i.actorId()));
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });

        // #583 Relationships
        registry.register("EditModelRelationship",
                com.rreganjr.requel.service.api.dto.EditModelRelationshipInput.class,
                factory::newEditModelRelationshipCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.EditModelRelationshipCommand c = (com.rreganjr.requel.project.command.EditModelRelationshipCommand) cmd;
                    com.rreganjr.requel.service.api.dto.EditModelRelationshipInput i = (com.rreganjr.requel.service.api.dto.EditModelRelationshipInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    if (i.relationshipId() != null) {
                        c.setModelRelationship(findModelRelationshipById(project, i.relationshipId()));
                        c.setExpectedVersion(i.version());
                    }
                    if (i.fromId() != null) {
                        c.setFrom(findRelationshipEnd(project, i.fromType(), i.fromId(), "fromType"));
                    }
                    if (i.toId() != null) {
                        c.setTo(findRelationshipEnd(project, i.toType(), i.toId(), "toType"));
                    }
                    c.setText(i.description());
                    c.setTechnology(i.technology());
                    if (i.useCaseIds() != null) {
                        List<UseCase> useCases = new java.util.ArrayList<>();
                        for (Long useCaseId : i.useCaseIds()) {
                            useCases.add(findUseCaseById(project, useCaseId));
                        }
                        c.setUseCases(useCases);
                    }
                    c.setProjectOrDomain(project);
                },
                null,
                cmd -> ProjectQueryController.toModelRelationshipDto(
                        ((com.rreganjr.requel.project.command.EditModelRelationshipCommand) cmd).getModelRelationship(), true));

        registry.register("DeleteModelRelationship",
                com.rreganjr.requel.service.api.dto.DeleteModelRelationshipInput.class,
                factory::newDeleteModelRelationshipCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.DeleteModelRelationshipCommand c = (com.rreganjr.requel.project.command.DeleteModelRelationshipCommand) cmd;
                    com.rreganjr.requel.service.api.dto.DeleteModelRelationshipInput i = (com.rreganjr.requel.service.api.dto.DeleteModelRelationshipInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setModelRelationship(findModelRelationshipById(project, i.relationshipId()));
                    c.setExpectedVersion(i.version());
                });

        registry.register("AddUseCaseToRelationship",
                com.rreganjr.requel.service.api.dto.AddUseCaseToRelationshipInput.class,
                factory::newAddUseCaseToRelationshipCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand c = (com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand) cmd;
                    com.rreganjr.requel.service.api.dto.AddUseCaseToRelationshipInput i = (com.rreganjr.requel.service.api.dto.AddUseCaseToRelationshipInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setModelRelationship(findModelRelationshipById(project, i.relationshipId()));
                    c.setUseCase(findUseCaseById(project, i.useCaseId()));
                },
                null,
                cmd -> ProjectQueryController.toModelRelationshipDto(
                        ((com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand) cmd).getModelRelationship(), true));

        registry.register("RemoveUseCaseFromRelationship",
                com.rreganjr.requel.service.api.dto.RemoveUseCaseFromRelationshipInput.class,
                factory::newRemoveUseCaseFromRelationshipCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.RemoveUseCaseFromRelationshipCommand c = (com.rreganjr.requel.project.command.RemoveUseCaseFromRelationshipCommand) cmd;
                    com.rreganjr.requel.service.api.dto.RemoveUseCaseFromRelationshipInput i = (com.rreganjr.requel.service.api.dto.RemoveUseCaseFromRelationshipInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setModelRelationship(findModelRelationshipById(project, i.relationshipId()));
                    c.setUseCase(findUseCaseById(project, i.useCaseId()));
                },
                null,
                cmd -> ProjectQueryController.toModelRelationshipDto(
                        ((com.rreganjr.requel.project.command.RemoveUseCaseFromRelationshipCommand) cmd).getModelRelationship(), true));

        // #582 Solution elements
        registry.register("EditSolutionElement",
                com.rreganjr.requel.service.api.dto.EditSolutionElementInput.class,
                factory::newEditSolutionElementCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.EditSolutionElementCommand c =
                            (com.rreganjr.requel.project.command.EditSolutionElementCommand) cmd;
                    com.rreganjr.requel.service.api.dto.EditSolutionElementInput i =
                            (com.rreganjr.requel.service.api.dto.EditSolutionElementInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    if (i.solutionElementId() != null) {
                        c.setSolutionElement(findSolutionElementById(project, i.solutionElementId()));
                        c.setExpectedVersion(i.version());
                    }
                    c.setName(i.name());
                    c.setText(i.description());
                    if (i.kind() != null) {
                        c.setKind(com.rreganjr.requel.project.SolutionElementKind.parse(i.kind()));
                    }
                    if (i.parentId() != null) {
                        c.setParent(findSolutionElementById(project, i.parentId()));
                    }
                    c.setTechnology(i.technology());
                    c.setExternal(i.external());
                    c.setProjectOrDomain(project);
                },
                null,
                cmd -> ProjectQueryController.toSolutionElementDto(
                        ((com.rreganjr.requel.project.command.EditSolutionElementCommand) cmd)
                                .getSolutionElement(), true));

        registry.register("MoveSolutionElement",
                com.rreganjr.requel.service.api.dto.MoveSolutionElementInput.class,
                factory::newMoveSolutionElementCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.MoveSolutionElementCommand c =
                            (com.rreganjr.requel.project.command.MoveSolutionElementCommand) cmd;
                    com.rreganjr.requel.service.api.dto.MoveSolutionElementInput i =
                            (com.rreganjr.requel.service.api.dto.MoveSolutionElementInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setSolutionElement(findSolutionElementById(project, i.solutionElementId()));
                    c.setParent(i.parentId() == null ? null : findSolutionElementById(project, i.parentId()));
                },
                null,
                cmd -> ProjectQueryController.toSolutionElementDto(
                        ((com.rreganjr.requel.project.command.MoveSolutionElementCommand) cmd)
                                .getSolutionElement(), true));

        registry.register("DeleteSolutionElement",
                com.rreganjr.requel.service.api.dto.DeleteSolutionElementInput.class,
                factory::newDeleteSolutionElementCommand,
                (cmd, input) -> {
                    com.rreganjr.requel.project.command.DeleteSolutionElementCommand c =
                            (com.rreganjr.requel.project.command.DeleteSolutionElementCommand) cmd;
                    com.rreganjr.requel.service.api.dto.DeleteSolutionElementInput i =
                            (com.rreganjr.requel.service.api.dto.DeleteSolutionElementInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setSolutionElement(findSolutionElementById(project, i.solutionElementId()));
                    c.setExpectedVersion(i.version());
                });

        // Use Cases & Scenarios
        registry.register("EditUseCase", EditUseCaseInput.class,
                factory::newEditUseCaseCommand,
                (cmd, input) -> {
                    EditUseCaseCommand c = (EditUseCaseCommand) cmd;
                    EditUseCaseInput i = (EditUseCaseInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    UseCase existingUseCase = null;
                    if (i.useCaseId() != null) {
                        existingUseCase = findUseCaseById(project, i.useCaseId());
                        c.setUseCase(existingUseCase);
                        c.setExpectedVersion(i.version());
                    }
                    c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                    if (i.primaryActorName() != null) c.setPrimaryActorName(i.primaryActorName());
                    // Absent steps stay null: a non-null (even empty) list replaces the primary
                    // scenario's steps, which is how every use-case save used to wipe them
                    // (#325). #503: a list is the primary scenario's whole step list.
                    c.setStepCommands(i.steps() == null ? null
                            : stepCommands(project, primaryStepsByName(existingUseCase, i.steps())));
                },
                null,
                cmd -> ProjectQueryController.toUseCaseDetailDto(((EditUseCaseCommand) cmd).getUseCase()));

        registry.register("AddScenarioToUseCase", AddScenarioToUseCaseInput.class,
                factory::newAddScenarioToUseCaseCommand,
                (cmd, input) -> {
                    AddScenarioToUseCaseCommand c = (AddScenarioToUseCaseCommand) cmd;
                    AddScenarioToUseCaseInput i = (AddScenarioToUseCaseInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setUseCase(findUseCaseById(project, i.useCaseId()));
                    c.setScenario(findScenarioById(project, i.scenarioId()));
                },
                null,
                cmd -> ProjectQueryController.toUseCaseDetailDto(((AddScenarioToUseCaseCommand) cmd).getUseCase()));

        // #578: a story's acceptance criteria
        registry.register("AddScenarioToStory",
                com.rreganjr.requel.service.api.dto.AddScenarioToStoryInput.class,
                factory::newAddScenarioToStoryCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AddScenarioToStoryCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.AddScenarioToStoryInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setStory(findStoryById(project, i.storyId()));
                    c.setScenario(findScenarioById(project, i.scenarioId()));
                },
                null,
                cmd -> ProjectQueryController.toStoryDetailDto(
                        ((com.rreganjr.requel.project.command.AddScenarioToStoryCommand) cmd).getStory()));

        registry.register("RemoveScenarioFromStory",
                com.rreganjr.requel.service.api.dto.RemoveScenarioFromStoryInput.class,
                factory::newRemoveScenarioFromStoryCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.RemoveScenarioFromStoryCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.RemoveScenarioFromStoryInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setStory(findStoryById(project, i.storyId()));
                    c.setScenario(findScenarioById(project, i.scenarioId()));
                },
                null,
                cmd -> ProjectQueryController.toStoryDetailDto(
                        ((com.rreganjr.requel.project.command.RemoveScenarioFromStoryCommand) cmd).getStory()));

        registry.register("RemoveScenarioFromUseCase", RemoveScenarioFromUseCaseInput.class,
                factory::newRemoveScenarioFromUseCaseCommand,
                (cmd, input) -> {
                    RemoveScenarioFromUseCaseCommand c = (RemoveScenarioFromUseCaseCommand) cmd;
                    RemoveScenarioFromUseCaseInput i = (RemoveScenarioFromUseCaseInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setUseCase(findUseCaseById(project, i.useCaseId()));
                    c.setScenario(findScenarioById(project, i.scenarioId()));
                },
                null,
                cmd -> ProjectQueryController.toUseCaseDetailDto(((RemoveScenarioFromUseCaseCommand) cmd).getUseCase()));

        registry.register("SetPrimaryScenarioOnUseCase", SetPrimaryScenarioInput.class,
                factory::newSetPrimaryScenarioOnUseCaseCommand,
                (cmd, input) -> {
                    SetPrimaryScenarioOnUseCaseCommand c = (SetPrimaryScenarioOnUseCaseCommand) cmd;
                    SetPrimaryScenarioInput i = (SetPrimaryScenarioInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setUseCase(findUseCaseById(project, i.useCaseId()));
                    c.setScenario(findScenarioById(project, i.scenarioId()));
                },
                null,
                cmd -> ProjectQueryController.toUseCaseDetailDto(((SetPrimaryScenarioOnUseCaseCommand) cmd).getUseCase()));

        // #501: review status and approval of goals, stories, use cases, scenarios, actors and
        // glossary terms. Each returns the entity's own DTO, so its editors get the SSE refresh.
        registry.register("SetReviewStatus", com.rreganjr.requel.service.api.dto.ReviewStatusInput.class,
                factory::newSetReviewStatusCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.SetReviewStatusCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.ReviewStatusInput) input;
                    c.setEntity(findReviewable(projectRepository.findProjectByName(i.projectName()),
                            i.entityType(), i.entityId()));
                    c.setStatus(com.rreganjr.requel.project.ReviewStatus.parse(i.status())
                            .orElseThrow(() -> new IllegalArgumentException(
                                    "status must be Draft or InReview: " + i.status())));
                    c.setExpectedVersion(i.version());
                },
                null,
                cmd -> reviewableDto(((com.rreganjr.requel.project.command.ReviewCommand) cmd).getEntity()));

        registry.register("Approve", com.rreganjr.requel.service.api.dto.ApproveInput.class,
                factory::newApproveCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.ApproveCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.ApproveInput) input;
                    c.setEntity(findReviewable(projectRepository.findProjectByName(i.projectName()),
                            i.entityType(), i.entityId()));
                    c.setExpectedVersion(i.version());
                },
                null,
                cmd -> reviewableDto(((com.rreganjr.requel.project.command.ReviewCommand) cmd).getEntity()));

        registry.register("RevokeApproval", com.rreganjr.requel.service.api.dto.RevokeApprovalInput.class,
                factory::newRevokeApprovalCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.RevokeApprovalCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.RevokeApprovalInput) input;
                    c.setEntity(findReviewable(projectRepository.findProjectByName(i.projectName()),
                            i.entityType(), i.entityId()));
                    c.setExpectedVersion(i.version());
                },
                null,
                cmd -> reviewableDto(((com.rreganjr.requel.project.command.ReviewCommand) cmd).getEntity()));

        registry.register("EditScenario", EditScenarioInput.class,
                factory::newEditScenarioCommand,
                (cmd, input) -> {
                    EditScenarioCommand c = (EditScenarioCommand) cmd;
                    EditScenarioInput i = (EditScenarioInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    Scenario scenario = i.scenarioId() == null ? null
                            : findScenarioById(project, i.scenarioId());
                    if (scenario != null) {
                        c.setScenario(scenario);
                        c.setExpectedVersion(i.version());
                    }
                    if (i.name() != null) c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                    if (i.scenarioTypeName() != null) c.setScenarioTypeName(i.scenarioTypeName());
                    c.setActorRoleName(i.actorRole());
                    c.setActorName(i.actorName());

                    // Absent steps leave the list as it is; [] removes them all (#325).
                    try {
                        c.setStepCommands(i.steps() != null ? stepCommands(project, i.steps()) : null);
                    } catch (NotFoundInputException | SharedStepChangedException e) {
                        // #628: the step went in the change that made the caller's version old, and
                        // that is what the caller can act on.
                        if (scenario != null && i.version() != null && i.version() != scenario.getVersion()) {
                            throw EntityLockException.staleEntity(Scenario.class, scenario,
                                    EntityExceptionActionType.Updating);
                        }
                        throw e;
                    }
                },
                null,
                cmd -> ProjectQueryController.toScenarioDetailDto(((EditScenarioCommand) cmd).getScenario()));

        registry.register("CopyScenario", CopyScenarioInput.class,
                factory::newCopyScenarioCommand,
                (cmd, input) -> {
                    CopyScenarioCommand c = (CopyScenarioCommand) cmd;
                    CopyScenarioInput i = (CopyScenarioInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setOriginalScenario(findScenarioById(project, i.scenarioId()));
                },
                null,
                cmd -> ProjectQueryController.toScenarioDetailDto(((CopyScenarioCommand) cmd).getNewScenario()));

        registry.register("DeleteScenario", DeleteScenarioInput.class,
                factory::newDeleteScenarioCommand,
                (cmd, input) -> {
                    DeleteScenarioCommand c = (DeleteScenarioCommand) cmd;
                    DeleteScenarioInput i = (DeleteScenarioInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setScenario(findScenarioById(project, i.scenarioId()));
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });

        // #476: one step on its own, for the step page and the gateway. A scenario is edited with
        // EditScenario, so a scenario's id is refused here.
        registry.register("EditScenarioStep", EditScenarioStepInput.class,
                factory::newEditScenarioStepCommand,
                (cmd, input) -> {
                    EditScenarioStepCommand c = (EditScenarioStepCommand) cmd;
                    EditScenarioStepInput i = (EditScenarioStepInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    Step step = ProjectQueryController.findPlainStep(project, i.stepId());
                    if (step == null) {
                        throw new NotFoundInputException("Step not found: " + i.stepId()
                                + ". A scenario is edited with EditScenario.");
                    }
                    c.setProjectOrDomain(project);
                    c.setStep(step);
                    c.setExpectedVersion(i.version());
                    c.setName(i.name() != null ? i.name() : step.getName());
                    if (i.text() != null) c.setText(i.text());
                    c.setScenarioTypeName(i.scenarioTypeName() != null
                            ? i.scenarioTypeName() : step.getType().name());
                    c.setActorRoleName(i.actorRole());
                    c.setActorName(i.actorName());
                },
                null,
                cmd -> ProjectQueryController.toStepDetailDto(((EditScenarioStepCommand) cmd).getStep()));
        registry.register("CopyUseCase", CopyUseCaseInput.class,
                factory::newCopyUseCaseCommand,
                (cmd, input) -> {
                    CopyUseCaseCommand c = (CopyUseCaseCommand) cmd;
                    CopyUseCaseInput i = (CopyUseCaseInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setOriginalUseCase(findUseCaseById(project, i.useCaseId()));
                },
                null,
                cmd -> ProjectQueryController.toUseCaseDetailDto(((CopyUseCaseCommand) cmd).getNewUseCase()));
        registry.register("CopyScenarioStep", factory::newCopyScenarioStepCommand);
        // Issue #252: this one carries a real input DTO because the EditScenario steps array cannot
        // express it — sending isScenario=true with an existing plain step's id routes to
        // findScenarioById, which only walks scenarios and throws for a step.
        registry.register("ConvertStepToScenario", ConvertStepToScenarioInput.class,
                factory::newConvertStepToScenarioCommand,
                (cmd, input) -> {
                    ConvertStepToScenarioCommand c = (ConvertStepToScenarioCommand) cmd;
                    ConvertStepToScenarioInput i = (ConvertStepToScenarioInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    Step step = findStepByIdAcrossScenarios(project, i.stepId());
                    c.setProjectOrDomain(project);
                    c.setOriginalScenarioStep(step);
                    // The command is an EditScenarioCommand underneath and builds the new scenario
                    // from these, so they must be carried over from the step or the conversion
                    // produces an unnamed scenario. Same defaulting as EditScenario's existing-step
                    // branch.
                    c.setName(step.getName());
                    c.setText(step.getText());
                    c.setScenarioTypeName(step.getType().name());
                    // #468: the scenario's name keeps the step's actor role.
                    if (step.getActorRole() != null) {
                        c.setActorRoleName(step.getActorRole().name());
                        if (step.getActor() != null) c.setActorName(step.getActor().getName());
                    }
                },
                null,
                cmd -> ProjectQueryController.toScenarioDetailDto(
                        ((ConvertStepToScenarioCommand) cmd).getScenario()));
        registry.register("DeleteUseCase", DeleteUseCaseInput.class,
                factory::newDeleteUseCaseCommand,
                (cmd, input) -> {
                    DeleteUseCaseCommand c = (DeleteUseCaseCommand) cmd;
                    DeleteUseCaseInput i = (DeleteUseCaseInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setUseCase(findUseCaseById(project, i.useCaseId()));
                    c.setExpectedVersion(i.version()); // #296: was accepted and dropped
                });
        registry.register("DeleteScenarioStep", factory::newDeleteScenarioStepCommand);

        // Glossary
        registry.register("EditGlossaryTerm", EditGlossaryTermInput.class,
                factory::newEditGlossaryTermCommand,
                (cmd, input) -> {
                    EditGlossaryTermCommand c = (EditGlossaryTermCommand) cmd;
                    EditGlossaryTermInput i = (EditGlossaryTermInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    if (i.termId() != null) {
                        c.setGlossaryTerm(findTermById(project, i.termId()));
                    }
                    c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                    if (i.canonicalTermId() != null) {
                        c.setCanonicalTerm(findTermById(project, i.canonicalTermId()));
                    }
                },
                null,
                cmd -> ProjectQueryController.toGlossaryTermDetailDto(((EditGlossaryTermCommand) cmd).getGlossaryTerm()));

        registry.register("DeleteGlossaryTerm", DeleteGlossaryTermInput.class,
                factory::newDeleteGlossaryTermCommand,
                (cmd, input) -> {
                    DeleteGlossaryTermCommand c = (DeleteGlossaryTermCommand) cmd;
                    DeleteGlossaryTermInput i = (DeleteGlossaryTermInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setGlossaryTerm(findTermById(project, i.termId()));
                });

        // #348: rewrite a term's synonym (a renamed term's old name, say) in its referers.
        registry.register("ReplaceTermText", ReplaceTermTextInput.class,
                factory::newReplaceTermTextCommand,
                (cmd, input) -> {
                    ReplaceTermTextCommand c = (ReplaceTermTextCommand) cmd;
                    ReplaceTermTextInput i = (ReplaceTermTextInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProject(project);
                    c.setGlossaryTerm(findTermById(project, i.termId()));
                    c.setSynonym(findTermById(project, i.synonymId()));
                    c.setTargets(i.referers() == null ? List.of() : i.referers().stream()
                            .map(r -> new ReplaceTermTextCommand.Target(r.entityType(), r.id()))
                            .toList());
                    c.setExpectedWording(i.expectedSynonymName(), i.expectedTermName());
                },
                null,
                cmd -> {
                    ReplaceTermTextCommand c = (ReplaceTermTextCommand) cmd;
                    return new ReplaceTermTextResultDto(refs(c.getApplied()), refs(c.getRefused()),
                            refs(c.getUnchanged()));
                });

        // Dictionary (#319). The project pair is gated on Project[Edit] and allowed on the
        // gateway; the installation pair requires the administrator role and is denied there.
        registry.register("AddProjectDictionaryWord", AddProjectDictionaryWordInput.class,
                factory::newAddProjectDictionaryWordCommand,
                (cmd, input) -> {
                    AddProjectDictionaryWordCommand c = (AddProjectDictionaryWordCommand) cmd;
                    AddProjectDictionaryWordInput i = (AddProjectDictionaryWordInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setLemma(i.lemma());
                },
                null,
                cmd -> toDictionaryWordDto(((AddProjectDictionaryWordCommand) cmd).getWord()));

        registry.register("DeleteProjectDictionaryWord", DeleteProjectDictionaryWordInput.class,
                factory::newDeleteProjectDictionaryWordCommand,
                (cmd, input) -> {
                    DeleteProjectDictionaryWordCommand c = (DeleteProjectDictionaryWordCommand) cmd;
                    DeleteProjectDictionaryWordInput i = (DeleteProjectDictionaryWordInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setWordId(i.wordId());
                });

        registry.register("DeleteIgnoredFinding",
                com.rreganjr.requel.service.api.dto.DeleteIgnoredFindingInput.class,
                factory::newDeleteIgnoredFindingCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.DeleteIgnoredFindingCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.DeleteIgnoredFindingInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setIgnoredFindingId(i.ignoredFindingId());
                });

        // #500: baselines.
        registry.register("CreateBaseline",
                com.rreganjr.requel.service.api.dto.CreateBaselineInput.class,
                factory::newCreateBaselineCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.CreateBaselineCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.CreateBaselineInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setName(i.name());
                },
                null,
                cmd -> com.rreganjr.requel.service.baseline.BaselineDtos.of(
                        ((com.rreganjr.requel.project.command.CreateBaselineCommand) cmd).getBaseline()));

        registry.register("EditBaseline",
                com.rreganjr.requel.service.api.dto.EditBaselineInput.class,
                factory::newEditBaselineCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.EditBaselineCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.EditBaselineInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setBaselineId(i.baselineId());
                    c.setName(i.name());
                },
                null,
                cmd -> com.rreganjr.requel.service.baseline.BaselineDtos.of(
                        ((com.rreganjr.requel.project.command.EditBaselineCommand) cmd).getBaseline()));

        registry.register("DeleteBaseline",
                com.rreganjr.requel.service.api.dto.DeleteBaselineInput.class,
                factory::newDeleteBaselineCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.DeleteBaselineCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.DeleteBaselineInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setBaselineId(i.baselineId());
                });

        registry.register("RestoreBaseline",
                com.rreganjr.requel.service.api.dto.RestoreBaselineInput.class,
                factory::newRestoreBaselineCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.RestoreBaselineCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.RestoreBaselineInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setBaselineId(i.baselineId());
                    c.setNewName(i.newName());
                },
                null,
                cmd -> toDto(((com.rreganjr.requel.project.command.RestoreBaselineCommand) cmd)
                        .getRestoredProject()));

        // #610: the baseline back into its own project
        registry.register("RestoreBaselineOverProject",
                com.rreganjr.requel.service.api.dto.RestoreBaselineOverProjectInput.class,
                factory::newRestoreBaselineOverProjectCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.RestoreBaselineOverProjectCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.RestoreBaselineOverProjectInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setBaselineId(i.baselineId());
                    c.setExpectedVersion(i.expectedProjectVersion());
                    c.setRestoreParts(i.restore());
                },
                null,
                cmd -> com.rreganjr.requel.service.baseline.BaselineDtos.of(
                        (com.rreganjr.requel.project.command.RestoreBaselineOverProjectCommand) cmd));

        registry.register("EditProjectAssistantSetting",
                com.rreganjr.requel.service.api.dto.EditProjectAssistantSettingInput.class,
                factory::newEditProjectAssistantSettingCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.EditProjectAssistantSettingCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.EditProjectAssistantSettingInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setAssistantId(i.assistantId());
                    c.setEnabled(i.enabled());
                });

        // Issue #264: authoring the project's assistant definitions (AssistantDefinition[Edit]);
        // #370: or, with organizationName, an organization's (SystemAdmin).
        registry.register("CreateAssistantDefinition",
                com.rreganjr.requel.service.api.dto.CreateAssistantDefinitionInput.class,
                factory::newCreateAssistantDefinitionCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AssistantDefinitionCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.CreateAssistantDefinitionInput) input;
                    definitionScope(c, i.projectName(), i.organizationName());
                    c.setKey(i.key());
                    c.setDraft(com.rreganjr.requel.service.query.AssistantDefinitionDtos.toDraft(
                            i.kind(), i.key(), i.displayName(), i.scope(), i.contextProviders(),
                            i.contextBudgets(), i.instructions(), i.vocabulary(), i.localOnly(),
                            i.executorBean()));
                },
                null, AssistantDefinitionResults::definition);

        registry.register("EditAssistantDefinition",
                com.rreganjr.requel.service.api.dto.EditAssistantDefinitionInput.class,
                factory::newEditAssistantDefinitionCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AssistantDefinitionCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.EditAssistantDefinitionInput) input;
                    definitionScope(c, i.projectName(), i.organizationName());
                    c.setKey(i.key());
                    c.setLockVersion(i.version());
                    c.setDraft(com.rreganjr.requel.service.query.AssistantDefinitionDtos.toDraft(
                            i.kind(), i.key(), i.displayName(), i.scope(), i.contextProviders(),
                            i.contextBudgets(), i.instructions(), i.vocabulary(), i.localOnly(),
                            i.executorBean()));
                },
                null, AssistantDefinitionResults::definition);

        registry.register("ForkAssistantDefinition",
                com.rreganjr.requel.service.api.dto.ForkAssistantDefinitionInput.class,
                factory::newForkAssistantDefinitionCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AssistantDefinitionCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.ForkAssistantDefinitionInput) input;
                    definitionScope(c, i.projectName(), i.organizationName());
                    c.setKey(i.key());
                },
                null, AssistantDefinitionResults::definition);

        registry.register("RevertAssistantDefinition",
                com.rreganjr.requel.service.api.dto.RevertAssistantDefinitionInput.class,
                factory::newRevertAssistantDefinitionCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AssistantDefinitionCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.RevertAssistantDefinitionInput) input;
                    definitionScope(c, i.projectName(), i.organizationName());
                    c.setKey(i.key());
                    c.setLockVersion(i.version());
                });

        registry.register("DeleteAssistantDefinition",
                com.rreganjr.requel.service.api.dto.DeleteAssistantDefinitionInput.class,
                factory::newDeleteAssistantDefinitionCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AssistantDefinitionCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.DeleteAssistantDefinitionInput) input;
                    definitionScope(c, i.projectName(), i.organizationName());
                    c.setKey(i.key());
                    c.setLockVersion(i.version());
                });

        registry.register("EditProjectDataHandlingSetting",
                com.rreganjr.requel.service.api.dto.EditProjectDataHandlingSettingInput.class,
                factory::newEditProjectDataHandlingSettingCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.EditProjectDataHandlingSettingCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.EditProjectDataHandlingSettingInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setKey(i.key());
                    c.setEnabled(i.enabled());
                });

        registry.register("AnalyzeProject",
                com.rreganjr.requel.service.api.dto.AnalyzeProjectInput.class,
                factory::newAnalyzeProjectCommand,
                (cmd, input) -> {
                    var c = (com.rreganjr.requel.project.command.AnalyzeProjectCommand) cmd;
                    var i = (com.rreganjr.requel.service.api.dto.AnalyzeProjectInput) input;
                    c.setProject(projectRepository.findProjectByName(i.projectName()));
                    c.setAssistantIds(i.assistantIds()); // #638
                });

        registry.register("AddInstallDictionaryWord", AddInstallDictionaryWordInput.class,
                factory::newAddInstallDictionaryWordCommand,
                (cmd, input) -> ((AddInstallDictionaryWordCommand) cmd)
                        .setLemma(((AddInstallDictionaryWordInput) input).lemma()),
                null,
                cmd -> toDictionaryWordDto(((AddInstallDictionaryWordCommand) cmd).getWord()));

        registry.register("DeleteInstallDictionaryWord", DeleteInstallDictionaryWordInput.class,
                factory::newDeleteInstallDictionaryWordCommand,
                (cmd, input) -> ((DeleteInstallDictionaryWordCommand) cmd)
                        .setWordId(((DeleteInstallDictionaryWordInput) input).wordId()));

        registry.register("EditAddWordToGlossaryPosition", factory::newEditAddWordToGlossaryPositionCommand);
        registry.register("EditAddActorToProjectPosition", factory::newEditAddActorToProjectPositionCommand);
        registry.register("EditMergeStepsPosition", factory::newEditMergeStepsPositionCommand); // #472
        registry.register("EditMergeAllStepsPosition", factory::newEditMergeAllStepsPositionCommand); // #613
        registry.register("EditSetStepActorPosition", factory::newEditSetStepActorPositionCommand); // #468
        registry.register("EditAddActorToUseCasePosition", factory::newEditAddActorToUseCasePositionCommand); // #468
        registry.register("ReplaceGlossaryTerm", factory::newReplaceGlossaryTermCommand);

        // Reports
        registry.register("EditReportGenerator", EditReportGeneratorInput.class,
                factory::newEditReportGeneratorCommand,
                (cmd, input) -> {
                    EditReportGeneratorCommand c = (EditReportGeneratorCommand) cmd;
                    EditReportGeneratorInput i = (EditReportGeneratorInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setProjectOrDomain(project);
                    if (i.reportId() != null) {
                        c.setReportGenerator(findReportGeneratorById(project, i.reportId()));
                    }
                    c.setName(i.name());
                    if (i.text() != null) c.setText(i.text());
                },
                null,
                cmd -> ProjectQueryController.toReportGeneratorDetailDto(((EditReportGeneratorCommand) cmd).getReportGenerator()));
        registry.register("GenerateReport", factory::newGenerateReportCommand);
        registry.register("DeleteReportGenerator", DeleteReportGeneratorInput.class,
                factory::newDeleteReportGeneratorCommand,
                (cmd, input) -> {
                    DeleteReportGeneratorCommand c = (DeleteReportGeneratorCommand) cmd;
                    DeleteReportGeneratorInput i = (DeleteReportGeneratorInput) input;
                    Project project = projectRepository.findProjectByName(i.projectName());
                    c.setReportGenerator(findReportGeneratorById(project, i.reportId()));
                });

        // NLP cleanup
        registry.register("RemoveUnneedLexicalIssues", factory::newRemoveUnneedLexicalIssuesCommand);

        log.info("Registered {} project command types", 44);
    }

    static DictionaryWordDto toDictionaryWordDto(ProjectDictionaryWord word) {
        return word == null ? null : new DictionaryWordDto(word.getId(), word.getLemma());
    }

    static DictionaryWordDto toDictionaryWordDto(InstallDictionaryWord word) {
        return word == null ? null : new DictionaryWordDto(word.getId(), word.getLemma());
    }

    private static UserStakeholder findUserStakeholderByUsername(Project project, String username) {
        for (Stakeholder s : project.getStakeholders()) {
            if (s instanceof UserStakeholder us && us.getUser().getUsername().equals(username)) {
                return us;
            }
        }
        return null;
    }

    private static NonUserStakeholder findNonUserStakeholderByName(Project project, String name) {
        for (Stakeholder s : project.getStakeholders()) {
            if (s instanceof NonUserStakeholder nus && nus.getName().equals(name)) {
                return nus;
            }
        }
        return null;
    }

    private static Stakeholder findStakeholderById(Project project, Long stakeholderId) {
        for (Stakeholder s : project.getStakeholders()) {
            if (s.getId().equals(stakeholderId)) {
                return s;
            }
        }
        throw new NotFoundInputException("Stakeholder not found: " + stakeholderId);
    }

    /** #501: the reviewable an input names, by its type and id within the project. */
    static com.rreganjr.requel.project.Reviewable findReviewable(Project project, String entityType,
            Long entityId) {
        if (entityType == null) {
            throw new IllegalArgumentException("entityType is required");
        }
        return switch (entityType) {
            case "Goal" -> findGoalById(project, entityId);
            case "Story" -> findStoryById(project, entityId);
            case "UseCase" -> findUseCaseById(project, entityId);
            case "Scenario" -> findScenarioById(project, entityId);
            case "Actor" -> findActorById(project, entityId);
            case "GlossaryTerm" -> findTermById(project, entityId);
            case "SolutionElement" -> findSolutionElementById(project, entityId); // #582
            case "ModelRelationship" -> findModelRelationshipById(project, entityId); // #583
            default -> throw new IllegalArgumentException("entityType must be Goal, Story, UseCase,"
                    + " Scenario, Actor, GlossaryTerm, SolutionElement or ModelRelationship: " + entityType);
        };
    }

    /** #630: the use cases and stories the actor is in, as the actor reads have them. */
    private java.util.List<com.rreganjr.requel.project.ActorUse> usesOf(Actor actor) {
        return projectRepository.findActorUses(actor.getProjectOrDomain(), actor);
    }

    private com.rreganjr.requel.service.api.dto.ActorDto actorDto(Actor actor) {
        return ProjectQueryController.toActorDetailDto(actor, usesOf(actor));
    }

    /** #501: a reviewable's own detail DTO (GoalDto and so on). */
    private Object reviewableDto(com.rreganjr.requel.project.Reviewable entity) {
        if (entity instanceof Goal g) return ProjectQueryController.toGoalDetailDto(g);
        if (entity instanceof Story st) return ProjectQueryController.toStoryDetailDto(st);
        if (entity instanceof UseCase uc) return ProjectQueryController.toUseCaseDetailDto(uc);
        if (entity instanceof Scenario sc) return ProjectQueryController.toScenarioDetailDto(sc);
        if (entity instanceof Actor a) return actorDto(a);
        if (entity instanceof GlossaryTerm t) return ProjectQueryController.toGlossaryTermDetailDto(t);
        if (entity instanceof com.rreganjr.requel.project.SolutionElement e) {
            return ProjectQueryController.toSolutionElementDto(e, true); // #582
        }
        if (entity instanceof com.rreganjr.requel.project.ModelRelationship r) {
            return ProjectQueryController.toModelRelationshipDto(r, true); // #583
        }
        throw new IllegalStateException("not a reviewable: " + entity);
    }

    private static Goal findGoalById(Project project, Long goalId) {
        for (Goal g : project.getGoals()) {
            if (g.getId().equals(goalId)) return g;
        }
        throw new NotFoundInputException("Goal not found: " + goalId);
    }

    private static GoalContainer findGoalContainerById(Project project, Long containerId, String containerType) {
        // Resolve strictly within the named type to avoid cross-type ID collisions
        // (all tables use per-table auto-increment). issue #189
        if ("Project".equalsIgnoreCase(containerType)) {
            if (project.getId().equals(containerId)) return project;
            throw EntityValidationException.validationFailed(GoalContainer.class, "goalContainerId",
                    "id " + containerId + " does not identify the project");
        }
        if ("UseCase".equalsIgnoreCase(containerType)) {
            for (UseCase uc : project.getUseCases()) {
                if (uc.getId().equals(containerId)) return (GoalContainer) uc;
            }
            throw EntityValidationException.validationFailed(GoalContainer.class, "goalContainerId",
                    "id " + containerId + " does not identify a use case goal container");
        }
        if ("Story".equalsIgnoreCase(containerType)) {
            for (Story s : project.getStories()) {
                if (s.getId().equals(containerId)) return (GoalContainer) s;
            }
            throw EntityValidationException.validationFailed(GoalContainer.class, "goalContainerId",
                    "id " + containerId + " does not identify a story goal container");
        }
        if ("Actor".equalsIgnoreCase(containerType)) {
            for (Actor a : project.getActors()) {
                if (a.getId().equals(containerId)) return (GoalContainer) a;
            }
            throw EntityValidationException.validationFailed(GoalContainer.class, "goalContainerId",
                    "id " + containerId + " does not identify an actor goal container");
        }
        if ("Stakeholder".equalsIgnoreCase(containerType) || "UserStakeholder".equalsIgnoreCase(containerType)
                || "NonUserStakeholder".equalsIgnoreCase(containerType)) {
            for (Stakeholder s : project.getStakeholders()) {
                if (s.getId().equals(containerId)) return (GoalContainer) s;
            }
            throw EntityValidationException.validationFailed(GoalContainer.class, "goalContainerId",
                    "id " + containerId + " does not identify a stakeholder goal container");
        }
        throw EntityValidationException.validationFailed(GoalContainer.class, "containerType",
                "'" + containerType + "' is not a valid goal container type "
                        + "(expected Project, UseCase, Story, Actor, or Stakeholder)");
    }

    private static StoryContainer findStoryContainerById(Project project, Long containerId, String containerType) {
        // Resolve strictly within the named type. Only Project and UseCase are StoryContainers. issue #189
        if ("Project".equalsIgnoreCase(containerType)) {
            if (project.getId().equals(containerId)) return project;
            throw EntityValidationException.validationFailed(StoryContainer.class, "storyContainerId",
                    "id " + containerId + " does not identify the project");
        }
        if ("UseCase".equalsIgnoreCase(containerType)) {
            for (UseCase uc : project.getUseCases()) {
                if (uc.getId().equals(containerId)) return uc;
            }
            throw EntityValidationException.validationFailed(StoryContainer.class, "storyContainerId",
                    "id " + containerId + " does not identify a use case story container");
        }
        throw EntityValidationException.validationFailed(StoryContainer.class, "containerType",
                "'" + containerType + "' is not a valid story container type (expected Project or UseCase)");
    }

    private static ActorContainer findActorContainerById(Project project, Long containerId, String containerType) {
        // Resolve strictly within the named type. Project, UseCase, and Story are ActorContainers. issue #189
        if ("Project".equalsIgnoreCase(containerType)) {
            if (project.getId().equals(containerId)) return project;
            throw EntityValidationException.validationFailed(ActorContainer.class, "actorContainerId",
                    "id " + containerId + " does not identify the project");
        }
        if ("UseCase".equalsIgnoreCase(containerType)) {
            for (UseCase uc : project.getUseCases()) {
                if (uc.getId().equals(containerId)) return uc;
            }
            throw EntityValidationException.validationFailed(ActorContainer.class, "actorContainerId",
                    "id " + containerId + " does not identify a use case actor container");
        }
        if ("Story".equalsIgnoreCase(containerType)) {
            for (Story s : project.getStories()) {
                if (s.getId().equals(containerId)) return (ActorContainer) s;
            }
            throw EntityValidationException.validationFailed(ActorContainer.class, "actorContainerId",
                    "id " + containerId + " does not identify a story actor container");
        }
        throw EntityValidationException.validationFailed(ActorContainer.class, "containerType",
                "'" + containerType + "' is not a valid actor container type (expected Project, UseCase, or Story)");
    }

    /**
     * The step commands for a scenario's whole step list (EditScenario's steps, and since #503 a
     * use case's primary scenario): new and existing plain steps and sub-scenarios.
     */
    private List<EditScenarioStepCommand> stepCommands(Project project, List<EditStepInput> steps) {
        List<EditScenarioStepCommand> stepCmds = new ArrayList<>();
        for (EditStepInput si : steps) {
            if (si.copyOfStepId() != null && (si.stepId() != null || si.isScenario())) {
                throw EntityValidationException.validationFailed(Step.class, "copyOfStepId",
                        "only a new step can be a copy of another one");
            }
            if (si.referenceOnly()) {
                // #628: only its place in the list
                EditScenarioStepCommand stepCmd = factory.newEditScenarioStepCommand();
                stepCmd.setProjectOrDomain(project);
                stepCmd.setStep(si.isScenario() ? findScenarioById(project, si.stepId())
                        : findStepByIdAcrossScenarios(project, si.stepId()));
                stepCmd.setReferenceOnly(true);
                stepCmds.add(stepCmd);
            } else if (si.isScenario() && si.stepId() == null) {
                // New sub-scenario — create inline
                EditScenarioCommand subCmd = (EditScenarioCommand) factory.newEditScenarioCommand();
                subCmd.setProjectOrDomain(project);
                subCmd.setName(si.name());
                if (si.text() != null) subCmd.setText(si.text());
                subCmd.setScenarioTypeName(si.scenarioTypeName() != null ? si.scenarioTypeName() : "Primary");
                subCmd.setStepCommands(new ArrayList<>());
                subCmd.setActorRoleName(si.actorRole());
                subCmd.setActorName(si.actorName());
                stepCmds.add(subCmd);
            } else if (si.isScenario()) {
                // Existing sub-scenario reference — pass through as a step update
                // using EditScenarioStepCommand so we don't clear its own step list
                EditScenarioStepCommand subCmd = factory.newEditScenarioStepCommand();
                Scenario existingSub = findScenarioById(project, si.stepId());
                subCmd.setProjectOrDomain(project);
                subCmd.setStep(existingSub);
                subCmd.setName(si.name() != null ? si.name() : existingSub.getName());
                subCmd.setText(si.text() != null ? si.text() : existingSub.getText());
                subCmd.setScenarioTypeName(si.scenarioTypeName() != null
                        ? si.scenarioTypeName() : existingSub.getType().name());
                subCmd.setActorRoleName(si.actorRole());
                subCmd.setActorName(si.actorName());
                stepCmds.add(subCmd);
            } else if (si.stepId() == null) {
                // New plain step
                EditScenarioStepCommand stepCmd = factory.newEditScenarioStepCommand();
                stepCmd.setProjectOrDomain(project);
                stepCmd.setName(si.name());
                if (si.text() != null) stepCmd.setText(si.text());
                stepCmd.setScenarioTypeName(si.scenarioTypeName() != null ? si.scenarioTypeName() : "Primary");
                stepCmd.setActorRoleName(si.actorRole());
                stepCmd.setActorName(si.actorName());
                if (si.copyOfStepId() != null) {
                    Step original = ProjectQueryController.findPlainStep(project, si.copyOfStepId());
                    if (original == null) {
                        throw SharedStepChangedException.notInTheProject(si.copyOfStepId());
                    }
                    stepCmd.setCopiedStep(original);
                }
                stepCmds.add(stepCmd);
            } else {
                // Existing plain step
                EditScenarioStepCommand stepCmd = factory.newEditScenarioStepCommand();
                Step existingStep = findStepByIdAcrossScenarios(project, si.stepId());
                stepCmd.setProjectOrDomain(project);
                stepCmd.setStep(existingStep);
                stepCmd.setName(si.name() != null ? si.name() : existingStep.getName());
                stepCmd.setText(si.text() != null ? si.text() : existingStep.getText());
                stepCmd.setScenarioTypeName(si.scenarioTypeName() != null
                        ? si.scenarioTypeName() : existingStep.getType().name());
                stepCmd.setActorRoleName(si.actorRole());
                stepCmd.setActorName(si.actorName());
                stepCmds.add(stepCmd);
            }
        }
        return stepCmds;
    }

    /**
     * #503: a use case's steps are given by name (an import, an upsert from a source), so a step
     * with no id named like a plain step already in the primary scenario is that step: it is
     * kept rather than refused as a name clash.
     */
    private static List<EditStepInput> primaryStepsByName(UseCase useCase, List<EditStepInput> steps) {
        if (useCase == null || useCase.getScenario() == null) {
            return steps;
        }
        Map<String, Step> existing = new HashMap<>();
        for (Step step : useCase.getScenario().getSteps()) {
            if (!(step instanceof Scenario) && step.getName() != null) {
                existing.putIfAbsent(step.getName().trim().toLowerCase(java.util.Locale.ROOT), step);
            }
        }
        List<EditStepInput> resolved = new ArrayList<>(steps.size());
        for (EditStepInput si : steps) {
            Step match = (si.stepId() == null && !si.isScenario() && si.name() != null)
                    ? existing.remove(si.name().trim().toLowerCase(java.util.Locale.ROOT)) : null;
            resolved.add(match == null ? si : new EditStepInput(match.getId(), si.name(), si.text(),
                    si.scenarioTypeName(), false, si.actorRole(), si.actorName()));
        }
        return resolved;
    }

    private static UseCase findUseCaseById(Project project, Long useCaseId) {
        for (UseCase uc : project.getUseCases()) {
            if (uc.getId().equals(useCaseId)) return uc;
        }
        throw new NotFoundInputException("UseCase not found: " + useCaseId);
    }

    private static Actor findActorById(Project project, Long actorId) {
        for (Actor a : project.getActors()) {
            if (a.getId().equals(actorId)) return a;
        }
        throw new NotFoundInputException("Actor not found: " + actorId);
    }

    private static com.rreganjr.requel.project.ModelRelationship findModelRelationshipById(Project project, Long id) {
        for (com.rreganjr.requel.project.ModelRelationship r : project.getModelRelationships()) {
            if (r.getId().equals(id)) return r;
        }
        throw new NotFoundInputException("Relationship not found: " + id);
    }

    /** #583: an Actor or SolutionElement by id; the type is required with the id. */
    private static com.rreganjr.requel.project.ProjectOrDomainEntity findRelationshipEnd(Project project,
            String type, Long id, String field) {
        if (type == null) {
            throw new IllegalArgumentException(field + " is required with its id: Actor or SolutionElement.");
        }
        return switch (type) {
            case "Actor" -> findActorById(project, id);
            case "SolutionElement" -> findSolutionElementById(project, id);
            default -> throw new IllegalArgumentException(field + " must be Actor or SolutionElement: " + type);
        };
    }

    private static com.rreganjr.requel.project.SolutionElement findSolutionElementById(Project project, Long id) {
        for (com.rreganjr.requel.project.SolutionElement e : project.getSolutionElements()) {
            if (e.getId().equals(id)) return e;
        }
        throw new NotFoundInputException("SolutionElement not found: " + id);
    }

    private static List<EntityReferenceDto> refs(List<ReplaceTermTextCommand.Outcome> outcomes) {
        return outcomes.stream()
                .map(o -> new EntityReferenceDto(o.entityType(), o.entityId(), o.name()))
                .toList();
    }

    private static GlossaryTerm findTermById(Project project, Long termId) {
        for (GlossaryTerm t : project.getGlossaryTerms()) {
            if (t.getId().equals(termId)) return t;
        }
        throw new NotFoundInputException("GlossaryTerm not found: " + termId);
    }

    private static ReportGenerator findReportGeneratorById(Project project, Long reportId) {
        for (ReportGenerator r : project.getReportGenerators()) {
            if (r.getId().equals(reportId)) return r;
        }
        throw new NotFoundInputException("ReportGenerator not found: " + reportId);
    }

    private static Goal findGoalByName(Project project, String name) {
        for (Goal g : project.getGoals()) {
            if (g.getName().equals(name)) return g;
        }
        throw new NotFoundInputException("Goal not found: " + name);
    }

    private static GoalRelation findGoalRelationById(Project project, String fromGoalName, String toGoalName) {
        Goal fromGoal = findGoalByName(project, fromGoalName);
        for (GoalRelation r : fromGoal.getRelationsFromThisGoal()) {
            if (r.getToGoal().getName().equals(toGoalName)) return r;
        }
        return null;
    }

    private static GoalRelation findGoalRelationByIdFromProject(Project project, Long relationId) {
        for (Goal g : project.getGoals()) {
            for (GoalRelation r : g.getRelationsFromThisGoal()) {
                if (r.getId().equals(relationId)) return r;
            }
        }
        throw new NotFoundInputException("GoalRelation not found: " + relationId);
    }

    private static Story findStoryById(Project project, Long storyId) {
        for (Story s : project.getStories()) {
            if (s.getId().equals(storyId)) return s;
        }
        throw new NotFoundInputException("Story not found: " + storyId);
    }

    private static Story findStoryByName(Project project, String name) {
        for (Story s : project.getStories()) {
            if (s.getName().equals(name)) return s;
        }
        throw new NotFoundInputException("Story not found: " + name);
    }

    private static Scenario findScenarioById(Project project, Long scenarioId) {
        for (Scenario s : project.getScenarios()) {
            if (s.getId().equals(scenarioId)) return s;
        }
        throw new NotFoundInputException("Scenario not found: " + scenarioId);
    }

    private static Step findStepByIdAcrossScenarios(Project project, Long stepId) {
        for (Scenario s : project.getScenarios()) {
            for (Step step : s.getSteps()) {
                if (step.getId().equals(stepId)) return step;
            }
        }
        throw new NotFoundInputException("Step not found: " + stepId);
    }

    private ProjectDto toDto(Project project) {
        return new ProjectDto(
                project.getId(),
                project.getVersion(),
                project.getName(),
                project.getText(),
                project.getOrganization() != null ? project.getOrganization().getName() : null,
                project.getCreatedBy() != null ? project.getCreatedBy().getDisplayName() : null,
                project.getStatus(),
                project.getStakeholders().size(),
                project.getGoals().size(),
                project.getStories().size(),
                project.getActors().size(),
                project.getUseCases().size(),
                project.getScenarios().size(),
                projectRepository.countPlainSteps(project),
                project.getGlossaryTerms().size(),
                project.getReportGenerators().size(),
                dictionaryRepository.countProjectWords(project.getId()),
                // canDelete is only meaningful on the list query (ProjectQueryController),
                // which resolves the caller; command-result DTOs report false.
                false,
                null,
                project.getSolutionElements().size(),
                project.getModelRelationships().size(),
                // #678: read with the project or the list, as canDelete is.
                null
        );
    }

    /** Issue #264: a definition command's result for the API. */
    static final class AssistantDefinitionResults {
        private AssistantDefinitionResults() {
        }

        static Object definition(com.rreganjr.command.Command cmd) {
            return com.rreganjr.requel.service.query.AssistantDefinitionDtos.toDto(
                    ((com.rreganjr.requel.project.command.AssistantDefinitionCommand) cmd)
                            .getDefinition(), null);
        }
    }
}
