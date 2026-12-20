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
package com.rreganjr.requel.project.command;

import java.util.Collection;

import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.UseCase;

/**
 * Issue #583: create a relationship (none set; from and to required) or edit its description,
 * technology and use cases. The ends are fixed once it exists.
 */
public interface EditModelRelationshipCommand extends EditTextEntityCommand {

	void setModelRelationship(ModelRelationship relationship);

	/** @return the new or updated relationship */
	ModelRelationship getModelRelationship();

	/** On create: an actor or a solution element. */
	void setFrom(ProjectOrDomainEntity from);

	/** On create: an actor or a solution element. */
	void setTo(ProjectOrDomainEntity to);

	/** Null leaves the technology as it is; blank clears it. */
	void setTechnology(String technology);

	/** Null leaves the use cases as they are; otherwise they replace them. */
	void setUseCases(Collection<UseCase> useCases);
}
