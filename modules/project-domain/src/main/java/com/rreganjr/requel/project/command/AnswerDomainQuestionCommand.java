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

import com.rreganjr.requel.annotation.command.ResolveIssueCommand;

/**
 * #647: resolves a domain's open-text question with a written answer and, when the question's answer
 * fills a field and the user says so, adds the item it makes or links the one the project has.
 */
public interface AnswerDomainQuestionCommand extends ResolveIssueCommand {

	/** What to do with the item the answer makes. */
	enum Item {
		/** Add it. Refused when the project has one of that name. */
		ADD,
		/** Link the project's own one of that name. Refused when it has none. */
		LINK
	}

	void setAnswer(String answer);

	/** @param item null to save the answer only */
	void setItem(Item item);
}
