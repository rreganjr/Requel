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
package com.rreganjr.requel.service.docimport;

import java.util.function.Function;

import com.rreganjr.command.CommandMetadata;
import com.rreganjr.command.CommandMetadataAware;
import com.rreganjr.command.RunsOnce;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;

/**
 * #503: the document import commands (StartDocumentImport, DecideImportCandidates,
 * ApplyDocumentImport, DiscardDocumentImport): each runs one {@link DocumentImportService}
 * operation on the project, after the handler chain has checked Edit on the project. Applying
 * also authorizes each candidate's own edit, and saves each in its own transaction.
 */
public class DocumentImportCommand implements AuthorizableCommand, ProjectScopedCommand,
		CommandMetadataAware, RunsOnce {

	private final Project project;
	private final Function<DocumentImportCommand, Object> action;
	private User editedBy;
	private CommandMetadata commandMetadata;
	private Object result;
	private Upload upload;

	/** #503: a document uploaded with StartDocumentImport, in place of the input's text. */
	/** An uploaded file: text and Markdown as text, #563 Word and PDF as base64 bytes. */
	public record Upload(String text, String fileName, String mediaType, String contentBase64) {
	}

	DocumentImportCommand(Project project, Function<DocumentImportCommand, Object> action) {
		this.project = project;
		this.action = action;
	}

	@Override
	public void execute() {
		result = action.apply(this);
	}

	public Object getResult() {
		return result;
	}

	public Upload getUpload() {
		return upload;
	}

	void setUpload(Upload upload) {
		this.upload = upload;
	}

	@Override
	public Project getProject() {
		return project;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresStakeholderPermission(Project.class, "Edit");
	}

	@Override
	public User getEditedBy() {
		return editedBy;
	}

	@Override
	public void setEditedBy(User editedBy) {
		this.editedBy = editedBy;
	}

	@Override
	public CommandMetadata getCommandMetadata() {
		return commandMetadata;
	}

	@Override
	public void setCommandMetadata(CommandMetadata commandMetadata) {
		this.commandMetadata = commandMetadata;
	}
}
