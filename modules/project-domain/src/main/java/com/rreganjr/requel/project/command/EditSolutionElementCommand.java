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

import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;

/**
 * Issue #582: create a solution element (no element set) or edit one. The kind is set on create
 * only; the parent goes through {@link MoveSolutionElementCommand} once it exists.
 */
public interface EditSolutionElementCommand extends EditTextEntityCommand {

	void setSolutionElement(SolutionElement solutionElement);

	/** @return the new or updated element */
	SolutionElement getSolutionElement();

	/** The kind, on create; an edit that names a different kind is refused. */
	void setKind(SolutionElementKind kind);

	/** The parent, on create; null for a system. */
	void setParent(SolutionElement parent);

	/** Null leaves the technology as it is; blank clears it. */
	void setTechnology(String technology);

	/** Null leaves it as it is. */
	void setExternal(Boolean external);
}
