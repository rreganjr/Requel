/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project;

import java.util.List;
import java.util.stream.Collectors;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.EntityExceptionActionType;

/**
 * #501: Approve refused because the entity has open must-resolve issues. A business-rule refusal
 * (409), listing the blocking issues so the caller can see what to resolve.
 */
public class ApprovalBlockedException extends EntityException {
	static final long serialVersionUID = 0L;

	private final transient List<ApprovalBlockers.Blocker> blockers;

	public ApprovalBlockedException(Reviewable entity, List<ApprovalBlockers.Blocker> blockers) {
		super(entity.getClass(), entity, (String[]) null, null, EntityExceptionActionType.Updating,
				"%s", message(entity, blockers));
		this.blockers = List.copyOf(blockers);
	}

	public List<ApprovalBlockers.Blocker> getBlockers() {
		return blockers;
	}

	private static String message(Reviewable entity, List<ApprovalBlockers.Blocker> blockers) {
		String list = blockers.stream()
				.map(b -> "#" + b.issue().getId() + " " + b.issue().getText()
						+ (b.on() == entity ? "" : " (on step \"" + b.on().getName() + "\")"))
				.collect(Collectors.joining("; "));
		return "Can't approve \"" + entity.getName() + "\" while " + blockers.size()
				+ (blockers.size() == 1 ? " must-resolve issue is" : " must-resolve issues are")
				+ " open: " + list;
	}
}
