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
package com.rreganjr.requel.service.gateway;

import com.rreganjr.requel.gateway.CommandPolicy;
import com.rreganjr.requel.gateway.DefaultCommandPolicy;
import com.rreganjr.requel.project.ProjectRepository;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Builds the gateway's {@link CommandPolicy}: a <strong>default-deny</strong>
 * {@link DefaultCommandPolicy} with an explicit allowlist (the "anything a project user can do"
 * surface) and an explicit denylist (the boundary that must never be crossed), decorated by the
 * {@link NonUserStakeholderDeletePolicy} for the input-aware non-user-stakeholder delete guard.
 * <p>
 * The allowlist is deliberately curated rather than derived from "everything registered", so a
 * newly registered command is <em>not</em> auto-exposed until it is consciously added here. Every
 * allowlisted command implements {@code AuthorizableCommand} (verified by
 * {@code GatewayPolicyTest}), so the gateway never exposes a write that bypasses per-stakeholder
 * authorization. The denylist is authoritative and wins over the allowlist (belt-and-braces for
 * identity commands).
 */
@Configuration
public class GatewayPolicyConfig {

    /**
     * The curated gateway write surface. Each entry implements {@code AuthorizableCommand} (so it
     * is permission-checked in the handler chain) and represents an action a project member may
     * legitimately drive from an external client. User/identity management is intentionally
     * absent.
     */
    public static final Set<String> ALLOWED = Set.of(
            // Project (DeleteProject removes the whole project and its children; the gateway
            // only decides exposure — Project[Delete] is enforced per stakeholder at the command
            // layer, issue #242)
            "EditProject", "DeleteProject",
            // Stakeholders (non-user only; DeleteStakeholder additionally input-guarded)
            "EditNonUserStakeholder", "DeleteStakeholder",
            // Goals
            "EditGoal", "EditGoalRelation", "DeleteGoalRelation", "CopyGoal", "DeleteGoal",
            // #501: review status and approval, on every reviewable type; Approve and
            // RevokeApproval need the Approve permission on the entity's type
            "SetReviewStatus", "Approve", "RevokeApproval",
            // #500: baselines. Restore creates a project, gated like import by createProjects.
            "CreateBaseline", "EditBaseline", "DeleteBaseline", "RestoreBaseline",
            // #610: Project[Delete], like DeleteProject; input-guarded, so it can't restore
            // stakeholders, which would change who has access, or the assistants' definitions
            "RestoreBaselineOverProject",
            // #649: Project[Edit], like taking a baseline
            "ImportBaselineHistory",
            // #503: document import
            "StartDocumentImport", "DecideImportCandidates", "ApplyDocumentImport",
            "DiscardDocumentImport",
            "AddGoalToGoalContainer", "RemoveGoalFromGoalContainer",
            // Stories
            "EditStory", "CopyStory", "DeleteStory",
            "AddStoryToStoryContainer", "RemoveStoryFromStoryContainer",
            // Actors
            "EditActor", "CopyActor", "DeleteActor",
            "EditSolutionElement", "MoveSolutionElement", "DeleteSolutionElement", // #582
            "EditModelRelationship", "DeleteModelRelationship", // #583
            "AddUseCaseToRelationship", "RemoveUseCaseFromRelationship", // #583
            "AddActorToActorContainer", "RemoveActorFromActorContainer",
            // Use cases
            "EditUseCase", "CopyUseCase", "DeleteUseCase",
            "AddScenarioToUseCase", "RemoveScenarioFromUseCase", "SetPrimaryScenarioOnUseCase",
            "AddScenarioToStory", "RemoveScenarioFromStory", // #578
            // Scenarios (EditScenario / ConvertStepToScenario inherit auth from EditScenarioStep).
            // Steps are managed through EditScenario's steps array, which replaces the whole list
            // on save: send a step with no stepId to create it, with its stepId to edit it, and
            // omit it to delete it. EditScenarioStep, CopyScenarioStep and DeleteScenarioStep were
            // therefore removed from this list in issue #252 — they were registered without an
            // input DTO, so each advertised an empty MCP schema and was uncallable.
            // ConvertStepToScenario stays because the steps array genuinely cannot express it.
            // #476: EditScenarioStep is back, with an input: editing one step through EditScenario
            // means resending every step, and a step left out is deleted. CopyScenarioStep and
            // DeleteScenarioStep stay off; removing a step is done through EditScenario.
            "EditScenario", "EditScenarioStep", "CopyScenario", "DeleteScenario",
            "ConvertStepToScenario",
            // Glossary (#348: ReplaceTermText edits each referer through its own Edit* command)
            "EditGlossaryTerm", "DeleteGlossaryTerm", "ReplaceTermText",
            // Project dictionary (#319; Project[Edit] at the command layer)
            "AddProjectDictionaryWord", "DeleteProjectDictionaryWord",
            // Ignored assistant findings (#320; Project[Edit] at the command layer)
            "DeleteIgnoredFinding",
            // Re-run the assistants on a whole project (#268; Annotation[Edit]) and switch
            // them on or off per project (#268; Project[Edit]); AI data handling (#262;
            // Project[Edit])
            "AnalyzeProject", "EditProjectAssistantSetting", "EditProjectDataHandlingSetting",
            // Entity provenance (#272): record a source, link or unlink an entity (the entity's
            // Edit), and create or update an entity from a source fragment (the entity's Edit
            // plus the wrapped edit command's own check)
            "RecordSource", "LinkSource", "UnlinkSource", "UpsertFromSource",
            // References and precedence (#273; Project[Edit]): delete a source nothing was
            // derived from, and record or remove "defers to" between two sources
            "DeleteSource", "AddSourceAuthority", "RemoveSourceAuthority",
            // Reports (definition only; GenerateReport produces a file and is denied)
            "EditReportGenerator", "DeleteReportGenerator",
            // Annotations / IBIS
            "EditNote", "DeleteNote", "EditIssue", "DeleteIssue",
            "EditPosition", "DeletePosition", "EditArgument", "DeleteArgument",
            // Accepting a position resolves its issue (#330): Annotation[Edit], plus Edit on
            // whatever the position changes (Fix Spelling's entities, Add as Actor's actor).
            "ResolveIssue",
            // #507: one action on many issues; each issue still goes through ResolveIssue or
            // EditIssue and their checks, so it adds no permission of its own.
            "BulkResolveIssues",
            // Tagging / categorization (tags reuse the Annotation stakeholder permission:
            // Edit to create/assign, Delete to delete; global/system tags require admin)
            "EditTag", "DeleteTag", "AssignTag", "UnassignTag",
            "EditTagCategory", "DeleteTagCategory",
            // #514: load a domain file. SystemAdmin at the command layer, not a project
            // permission; on the gateway so the CLI and MCP clients can load domains.
            "LoadDomain",
            // #516: add a domain to a project (project-scoped); hide or show one (SystemAdmin)
            "AddDomain", "HideDomain");

    /**
     * Commands that must never be exposed, even if mistakenly added to the allowlist. Covers
     * identity/user management, file-transfer commands (multipart import/export, report
     * generation), and assistant/structural-internal commands that are not independently
     * permission-checked (no {@code AuthorizableCommand}).
     */
    public static final Set<String> DENIED = Set.of(
            // Identity / user management — out of scope by design. RepairProjectStakeholders
            // creates stakeholder rows and grants permissions, so it belongs here with
            // EditUserStakeholder rather than on the allowlist (issue #256); admins run it
            // through /api/commands from the admin UI. "Login" is no longer a command at all
            // (#448); it stays here so it can never be allowlisted back in.
            "Login", "EditUser", "EditUserStakeholder", "RepairProjectStakeholders",
            // Installation-wide dictionary (#319): administrators manage it from the admin UI;
            // it changes spell checking in every project, not one a client is working in.
            "AddInstallDictionaryWord", "DeleteInstallDictionaryWord",
            // Assistant definitions (#264): prompt text a project member writes in the app,
            // with the risk said where they do it; never driven by an external client.
            "CreateAssistantDefinition", "EditAssistantDefinition", "ForkAssistantDefinition",
            "RevertAssistantDefinition", "DeleteAssistantDefinition",
            // Domain drafts (#646): the app's editor for a domain. An external client writes the
            // file and loads it with LoadDomain.
            "SaveDomainDraft", "DiscardDomainDraft", "RebaseDomainDraft", "PublishDomainDraft",
            // File transfer / generation (not plain JSON commands)
            "ImportProject", "ExportProject", "GenerateReport",
            // Assistant and structural-internal commands: authorized (by inheritance, or as
            // cascade steps, #75) but never driven by an external client
            "ReplaceGlossaryTerm", "EditAddWordToGlossaryPosition", "EditAddActorToProjectPosition",
            "RemoveUnneedLexicalIssues", "EditLexicalIssue", "EditChangeSpellingPosition",
            "EditRewriteNamePosition", "EditMergeStepsPosition", "EditMergeAllStepsPosition",
            "EditSetStepActorPosition",
            "EditAddActorToUseCasePosition",
            "EditAddWordToDictionaryPosition", "RemoveAnnotationFromAnnotatable");

    @Bean
    public CommandPolicy gatewayCommandPolicy(ProjectRepository projectRepository,
            com.rreganjr.requel.project.BaselineStore baselineStore) {
        CommandPolicy base = new DefaultCommandPolicy(ALLOWED, DENIED);
        return new BaselineRestorePolicy(new NonUserStakeholderDeletePolicy(base, projectRepository),
                projectRepository, baselineStore);
    }
}
