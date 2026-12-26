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

import java.util.Date;
import java.util.List;
import java.util.Map;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.domain.format.DomainChanges;
import com.rreganjr.requel.domain.format.DomainContent;
import com.rreganjr.requel.domain.format.DomainContentProblem;

/**
 * #646: domains being edited in the app. A draft is a domain file, started from the loaded version;
 * administrators share the one a domain has. Publishing loads it as the next version, the way an
 * upload does, and the loaded version stays until that succeeds.
 */
public interface DomainDrafts {

	/**
	 * A domain's draft or, when it has none, what one would start from.
	 *
	 * @param revision names this save of this draft, so that one made since can't be mistaken for it. Null
	 *        when there is no draft yet.
	 * @param baseVersion the version the draft started from
	 * @param loadedVersion the version the server has. Later than {@code baseVersion} when another was
	 *        loaded since: the draft can't be published until its author has looked at that.
	 * @param loadedName the name that version has
	 * @param problems what keeps it from being published
	 */
	record Draft(String key, String revision, int baseVersion, int loadedVersion, String loadedName,
			DomainContent content, Date updatedAt, User updatedBy, List<DomainContentProblem> problems) {

		/** The version publishing it makes. */
		public int nextVersion() {
			return loadedVersion + 1;
		}

		public boolean outdated() {
			return baseVersion != loadedVersion;
		}
	}

	/** What becomes of an answer that projects are still being asked about. */
	enum Decision {
		/** It is the same answer in other words, so choosing it in those projects does what it does now. */
		KEEP,
		/** It is gone, or another answer now. Those projects can't choose it any more. */
		RETIRE
	}

	/**
	 * An answer the draft removes or gives other words to, that projects have open questions about.
	 *
	 * @param ref what those questions name it by
	 * @param question the question as the loaded version has it
	 * @param newQuestion the question now, or null when the answer is gone
	 * @param issues how many open questions offer it
	 * @param projects in how many projects
	 * @param canKeep false for one that is gone, or that is named by its place in the file: with other
	 *        words there, an open question refuses it anyway (#515)
	 */
	record AffectedAnswer(String ref, String question, String answer, String newQuestion, String newAnswer,
			int issues, int projects, boolean canKeep) {

		public boolean removed() {
			return newAnswer == null && newQuestion == null;
		}
	}

	/** What publishing the draft would do. */
	record Review(Draft draft, DomainChanges changes, List<AffectedAnswer> affected) {
	}

	/**
	 * @throws IllegalArgumentException if no domain has the key
	 */
	Draft read(String domainKey);

	/**
	 * Saves the draft, complete or not. The first save makes it.
	 *
	 * @param revision the one the changes were made to, or null for the first save
	 * @param baseVersion on the first save, the version the changes were made to
	 * @throws com.rreganjr.platform.exception.StaleVersionException if someone else saved, published or
	 *         discarded it since
	 * @throws DomainDraftConflictException on the first save, if another version was loaded since
	 */
	Draft save(String domainKey, String revision, int baseVersion, DomainContent content, User by);

	/** Throws the draft away. */
	void discard(String domainKey, String revision);

	/**
	 * Keeps the draft as it is after another version was loaded, and has it replace that one instead.
	 *
	 * @param version the loaded version the author looked at
	 * @throws DomainDraftConflictException if yet another was loaded since
	 */
	Draft rebase(String domainKey, String revision, int version, User by);

	Review review(String domainKey);

	/**
	 * Loads the draft as the next version and removes it.
	 *
	 * @param decisions one for each affected answer, by its ref
	 * @throws DomainDraftConflictException if another version was loaded since the draft started, or an
	 *         affected answer has no decision; nothing has changed then
	 * @throws InvalidDomainFileException if the draft has problems
	 */
	DomainLoadResult publish(String domainKey, String revision, Map<String, Decision> decisions, User by);
}
