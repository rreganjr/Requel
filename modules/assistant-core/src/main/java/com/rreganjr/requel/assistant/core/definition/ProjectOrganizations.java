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
package com.rreganjr.requel.assistant.core.definition;

import java.util.List;

/**
 * Issue #370: which organization a project belongs to, and which projects an organization has,
 * for the organization layer of assistant definitions. Implemented where the project model is
 * mapped; without it every project resolves bundled and its own definitions only.
 */
public interface ProjectOrganizations {

	/** A project of an organization. */
	record ProjectRef(Long id, String name) {
	}

	/** The organization of {@code projectId}, or null when it has none. */
	Long organizationOf(Long projectId);

	/** The projects of {@code organizationId}, by name. */
	List<ProjectRef> projectsIn(Long organizationId);
}
