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

import java.util.List;

import com.rreganjr.requel.annotation.command.EditPositionCommand;
import com.rreganjr.requel.project.StepMerge;

/**
 * #613: create or edit a position that makes every merge a step-sequence issue offers. Assistant
 * internal: the step-sequence check offers it on its issue when there are two or more.
 */
public interface EditMergeAllStepsPositionCommand extends EditPositionCommand {

	/** The merges, in the order they are made. */
	public void setMerges(List<StepMerge> merges);
}
