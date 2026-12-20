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
import com.rreganjr.requel.project.DomainApplier;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * #516: hides a domain so it is no longer offered for adding to a project, or shows it again.
 * SystemAdmin only, as loading one is.
 */
public class HideDomainCommand implements AuthorizableCommand, CommandMetadataAware {

	private final DomainApplier applier;
	private final String domainKey;
	private final boolean hidden;
	private User editedBy;
	private CommandMetadata commandMetadata;
	private boolean changed;

	HideDomainCommand(DomainApplier applier, String domainKey, boolean hidden) {
		this.applier = applier;
		this.domainKey = domainKey;
		this.hidden = hidden;
	}

	@Override
	public void execute() {
		changed = applier.setHidden(domainKey, hidden);
	}

	public String getDomainKey() {
		return domainKey;
	}

	public boolean isHidden() {
		return hidden;
	}

	public boolean isChanged() {
		return changed;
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
