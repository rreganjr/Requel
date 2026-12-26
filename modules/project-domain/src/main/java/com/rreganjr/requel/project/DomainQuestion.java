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
package com.rreganjr.requel.project;

import java.util.List;

import com.rreganjr.requel.annotation.IssueSeverity;

/**
 * A question a domain asks (#514). It becomes an issue in a project the domain is applied to, and
 * its options become that issue's positions (#515).
 */
public interface DomainQuestion {

	Long getId();

	Domain getDomain();

	/**
	 * @return the option that raises this question, or null for a top-level question
	 */
	DomainOption getParentOption();

	/**
	 * @return the question's place among its siblings, from 0
	 */
	int getOrdinal();

	String getText();

	IssueSeverity getSeverity();

	/**
	 * #646: the question's {@code id} in the file, which names it across versions.
	 *
	 * @return the id, or null when the file gives it none
	 */
	String getQuestionRef();

	/**
	 * #647: whether the question is answered in writing. It then has no options.
	 */
	boolean isOpenText();

	/**
	 * #647: what an open-text question's answer fills in an item offered for review.
	 *
	 * @return the field, or null when the answer is only kept with the question
	 */
	DomainAnswerField getAnswerField();

	/**
	 * @return the question's options, in file order
	 */
	List<DomainOption> getOptions();
}
