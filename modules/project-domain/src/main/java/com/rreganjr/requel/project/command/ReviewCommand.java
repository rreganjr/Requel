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

import com.rreganjr.platform.command.EditCommand;
import com.rreganjr.requel.project.Reviewable;

/**
 * #501: a change to a requirement's review status: {@link SetReviewStatusCommand},
 * {@link ApproveCommand} or {@link RevokeApprovalCommand}.
 */
public interface ReviewCommand extends EditCommand {

	void setEntity(Reviewable entity);

	Reviewable getEntity();

	/** The version the caller last read; a mismatch is refused as stale (409). Null skips it. */
	void setExpectedVersion(Integer expectedVersion);
}
