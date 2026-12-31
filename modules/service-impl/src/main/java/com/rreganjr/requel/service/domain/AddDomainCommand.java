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

import java.util.ArrayList;
import java.util.List;

import com.rreganjr.command.CommandMetadata;
import com.rreganjr.command.CommandMetadataAware;
import com.rreganjr.platform.command.AuthorizableCommand;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresAll;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.project.DomainAddResult;
import com.rreganjr.requel.project.DomainApplier;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;

/**
 * #516: adds a loaded domain to a project (its base set and first questions). Needs what choosing
 * one of its answers needs: {@code Annotation[Edit]} and {@code Edit} on each type it adds, checked
 * before anything changes. #644: with the version the user reviewed, it is refused when the server has
 * another.
 */
public class AddDomainCommand implements AuthorizableCommand, ProjectScopedCommand, CommandMetadataAware {

	private final DomainApplier applier;
	private final Project project;
	private final String domainKey;
	private final Integer expectedVersion;
	private User editedBy;
	private CommandMetadata commandMetadata;
	private DomainAddResult result;

	AddDomainCommand(DomainApplier applier, Project project, String domainKey,
			Integer expectedVersion) {
		this.applier = applier;
		this.project = project;
		this.domainKey = domainKey;
		this.expectedVersion = expectedVersion;
	}

	@Override
	public void execute() throws Exception {
		result = applier.add(project, domainKey, expectedVersion, editedBy);
	}

	public DomainAddResult getResult() {
		return result;
	}

	@Override
	public Project getProject() {
		return project;
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		List<AuthorizationRequirement> all = new ArrayList<>();
		all.add(new RequiresStakeholderPermission(Annotation.class, "Edit"));
		for (Class<?> type : applier.typesAddedBy(domainKey)) {
			all.add(new RequiresStakeholderPermission(type, "Edit"));
		}
		return new RequiresAll(all);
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
