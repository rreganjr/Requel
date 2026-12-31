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

import java.util.Map;

import com.rreganjr.command.CommandMetadata;
import com.rreganjr.command.CommandMetadataAware;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresSystemRole;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * #646: something done to a domain's draft: saved, discarded, kept over another version or published.
 * All need the role that loads a domain, since publishing one does.
 */
public class DomainDraftCommand implements AuthorizableCommand, CommandMetadataAware {

	/** What the command does, for the user who sent it. */
	@FunctionalInterface
	interface Work {
		Object doFor(User user);
	}

	private final String domainKey;
	private final String revision;
	private final Work work;
	private User editedBy;
	private CommandMetadata commandMetadata;
	private Object result;

	DomainDraftCommand(String domainKey, String revision, Work work) {
		this.domainKey = domainKey;
		this.revision = revision;
		this.work = work;
	}

	@Override
	public void execute() {
		result = work.doFor(editedBy);
		if (commandMetadata != null && revision != null) {
			// the audit log keeps the input, and a whole domain doesn't fit there
			commandMetadata = new CommandMetadata(commandMetadata.getCommandType(),
					Map.of("domainKey", domainKey, "revision", revision));
		} else if (commandMetadata != null) {
			commandMetadata = new CommandMetadata(commandMetadata.getCommandType(), Map.of("domainKey", domainKey));
		}
	}

	public Object getResult() {
		return result;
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
