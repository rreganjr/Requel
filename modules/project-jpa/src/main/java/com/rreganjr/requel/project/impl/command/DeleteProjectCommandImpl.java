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

import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermissionOrSystemAdminRole;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * Delete a whole project and every entity it contains (issue #240, epic #239).
 *
 * <p>
 * Requel's aggregate mappings cascade only {@code PERSIST}/{@code REFRESH}, so a
 * bare {@code delete(project)} would orphan every child. Rather than change the
 * persistence semantics repo-wide (or hand-roll native bulk deletes that bypass
 * reference cleanup and the annotation/tag registries), this command cascades by
 * orchestration: it invokes the existing per-entity {@code Delete*Command}s -
 * run as steps of this delete, authorized by its own permission (issue #75), so a
 * {@code Project[Delete]} holder needs no child's {@code Edit}/{@code Delete} - reusing their tested
 * reference cleanup and per-entity audit, then clears the project's own
 * annotations and teams and deletes the project row.
 *
 * <p>
 * The content goes through {@link ProjectContentDeletion}, which a restore over the project (#610)
 * shares. The annotations and plain steps, which a project has most of, are the exception to the
 * above: they go first, in bulk.
 *
 * <p>
 * Delete order is reference-safe: use-cases (which delete their own scenarios and
 * steps, #247) before the remaining steps and scenarios; containers before the
 * goals/actors/stories they hold; glossary terms after the entities that refer to
 * them. Every entity delete ends with a database-state sweep of its annotation
 * links (#247) so a background assistant cannot leave an FK-violating join row.
 *
 * @author ron
 */
@Controller("deleteProjectCommand")
@Scope("prototype")
public class DeleteProjectCommandImpl extends AbstractEditProjectCommand implements
		DeleteProjectCommand, AuthorizableCommand, ProjectScopedCommand {

	private com.rreganjr.requel.project.ProjectAssistantSettingsStore assistantSettingsStore;

	/** Issue #268: setter-injected, as the ignored-finding store is; null in plain unit tests. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setAssistantSettingsStore(
			com.rreganjr.requel.project.ProjectAssistantSettingsStore assistantSettingsStore) {
		this.assistantSettingsStore = assistantSettingsStore;
	}

	private com.rreganjr.requel.project.ProjectAssistantDefinitions assistantDefinitions;

	/** Issue #260: the project's own assistant definitions; null without assistant-core. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setAssistantDefinitions(
			com.rreganjr.requel.project.ProjectAssistantDefinitions assistantDefinitions) {
		this.assistantDefinitions = assistantDefinitions;
	}

	private com.rreganjr.requel.project.BaselineStore baselineStore;

	/** #500: the project's baselines; setter-injected like the other per-project stores. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setBaselineStore(com.rreganjr.requel.project.BaselineStore baselineStore) {
		this.baselineStore = baselineStore;
	}

	private com.rreganjr.requel.project.DocumentImportStore documentImportStore;

	/** #503: the project's document import sessions; setter-injected like the baselines. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setDocumentImportStore(
			com.rreganjr.requel.project.DocumentImportStore documentImportStore) {
		this.documentImportStore = documentImportStore;
	}

	private com.rreganjr.requel.annotation.AnnotationRepository annotationRepository;

	/** #610: deletes the project's annotations together. */
	@org.springframework.beans.factory.annotation.Autowired
	public void setAnnotationRepository(
			com.rreganjr.requel.annotation.AnnotationRepository annotationRepository) {
		this.annotationRepository = annotationRepository;
	}

	private Project project;

	private Integer expectedVersion;

	/**
	 * @param assistantManager
	 * @param userRepository
	 * @param projectRepository
	 * @param projectCommandFactory
	 * @param annotationCommandFactory
	 * @param commandHandler
	 */
	private final com.rreganjr.nlp.dictionary.DictionaryRepository dictionaryRepository;

	@Autowired
	public DeleteProjectCommandImpl(AssistantFacade assistantManager, UserRepository userRepository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler,
			com.rreganjr.nlp.dictionary.DictionaryRepository dictionaryRepository) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
		this.dictionaryRepository = dictionaryRepository;
	}

	@Override
	public void setProject(Project project) {
		this.project = project;
	}

	@Override
	public void setExpectedVersion(Integer expectedVersion) {
		this.expectedVersion = expectedVersion;
	}

	protected Integer getExpectedVersion() {
		return expectedVersion;
	}

	@Override
	public void execute() throws Exception {
		Project project = getRepository().get(getProject());
		// #279: take the project row's write lock before the cascade touches a single child.
		// An assistant run's apply phase takes the same lock on the same row first (see
		// AssistantProjectGate), so the two paths can only interleave one of two safe ways:
		// the apply commits before this delete starts - and step 11 below sweeps what it
		// wrote - or it blocks here until the row is gone and cancels itself. Without this,
		// the delete's order is children -> project and the apply's is project -> children,
		// which is an ABBA deadlock under InnoDB. Taken before the version check so a stale
		// rejection cannot race either.
		project = getRepository().lockForUpdate(project);
		User editedBy = getRepository().get(getEditedBy());

		// Enforce the caller-supplied optimistic-lock version (issue #108).
		if (getExpectedVersion() != null
				&& getExpectedVersion().intValue() != project.getVersion()) {
			throw EntityLockException.staleEntity(Project.class, project,
					EntityExceptionActionType.Deleting);
		}

		// Note: project-scoped tag rows/assignments (tagging module) are intentionally
		// not cleaned up here. The tagging schema uses soft FKs (no DB constraint) for
		// project_id and taggable_id (see V13__tagging.sql), so deleting the project and
		// its taggable children never violates a constraint; the orphaned rows are the
		// same benign leftover the existing per-entity Delete*Commands produce. Cleaning
		// them belongs to the tagging module (it owns TagRepository, which project-jpa
		// does not depend on) - a follow-up, not this command.

		ProjectContentDeletion deletion = new ProjectContentDeletion(this, project, editedBy);
		project = deletion.deleteAnnotationsAndSteps(annotationRepository, Set.of());
		// 1-7) Everything the requirements are made of, in an order that survives the foreign keys.
		deletion.deleteRequirements();
		// 8, 9) Stakeholders and teams. No User row is ever deleted.
		deletion.deleteStakeholdersAndTeams(null);

		// 10) The project's own dictionary words (issue #313). project_dictionary_words is keyed
		// by the project's id and nothing references it, so it only has to go before the project
		// row: on MySQL the row carries an InnoDB foreign key to pods(id), which the H2 profile
		// (create-drop, no Flyway) does not have — DeleteProjectMySqlIT is what checks the real
		// constraint. A bulk delete rather than per-row entity deletes: the words are not
		// annotatable, have no children, and are not loaded in the project's object graph.
		dictionaryRepository.deleteProjectWords(project.getId());
		// Issue #320: the project's ignored findings. Keyed by project id, nothing references them.
		if (getIgnoredFindingStore() != null) {
			getIgnoredFindingStore().deleteForProject(project.getId());
		}
		// Issue #272: the project's external sources and every entity's links to them. Keyed by
		// project id; the links go first (they carry the only foreign key, to the sources).
		if (getProvenanceStore() != null) {
			getProvenanceStore().deleteForProject(project.getId());
		}
		// Issue #268: which assistants run in the project. Keyed by project id, like the above.
		if (assistantSettingsStore != null) {
			assistantSettingsStore.deleteForProject(project.getId());
		}
		// Issue #260: the project's own assistant definitions. Keyed by project id, no foreign key.
		if (assistantDefinitions != null) {
			assistantDefinitions.deleteForProject(project.getId());
		}
		// #503: the project's document import sessions. Keyed by project id, no foreign key.
		if (documentImportStore != null) {
			documentImportStore.deleteForProject(project.getId());
		}
		// #500: the project's baselines. Keyed by project id, no foreign key to the project.
		if (baselineStore != null) {
			baselineStore.deleteForProject(project.getId());
		}

		// 11, 12) The project's annotations: its own, and whatever is still grouped under it.
		deletion.deleteAnnotations(Set.of());

		// 13) Finally, the project row itself (#247: after a database-state sweep of any
		// annotation linked to the project since it was loaded).
		removeAllAnnotationsBeforeDelete(project, editedBy);
		getRepository().delete(project);
	}

	@Override
	public Project getProject() {
		return project;
	}

	/**
	 * {@code Project[Delete]} on this project, <em>or</em> the system-administrator role
	 * (issue #256).
	 *
	 * <p>
	 * The role alternative exists because the stakeholder gate blocked the use case the
	 * delete-project epic was built for: on the dev instance 377 of 524 projects reported
	 * {@code canDelete: false}, all of them e2e fixtures and imports created through paths
	 * that never made the admin a stakeholder, so the rubbish #239 set out to remove could
	 * not be removed by anyone. This is deliberately the only command that takes the
	 * alternative - an administrator gains the ability to delete a whole project, not
	 * general editing rights inside one - and {@code AuthorizationIT} pins that narrowness.
	 */
	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermissionOrSystemAdminRole(Project.class, "Delete",
				SystemAdminUserRole.class);
	}
}
