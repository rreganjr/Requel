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
package com.rreganjr.requel.service.domain;

import com.rreganjr.command.CommandMetadata;
import com.rreganjr.command.CommandMetadataAware;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresSystemRole;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DomainLoadResult;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * #514: loads a domain file. SystemAdmin only: a domain is visible to every user of the install.
 * It isn't an analysis-invoking command; no assistant sees a domain's entities.
 */
public class LoadDomainCommand implements AuthorizableCommand, CommandMetadataAware {

	private final DomainLoader loader;
	private byte[] content;
	private User editedBy;
	private CommandMetadata commandMetadata;
	private DomainLoadResult result;

	LoadDomainCommand(DomainLoader loader, byte[] content) {
		this.loader = loader;
		this.content = content;
	}

	@Override
	public void execute() {
		result = loader.load(content, editedBy);
	}

	public DomainLoadResult getResult() {
		return result;
	}

	void setContent(byte[] content) {
		this.content = content;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresSystemRole(SystemAdminUserRole.class);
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
