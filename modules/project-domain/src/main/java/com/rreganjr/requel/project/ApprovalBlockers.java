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

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.Issue;

/**
 * #501: what blocks approving a requirement: its open must-resolve issues. A scenario's approval
 * covers its steps, so their open must-resolve issues block it too. Used by the Approve command
 * (to refuse) and the reads (to show why Approve is disabled), so both agree.
 */
public final class ApprovalBlockers {

	/** An open must-resolve issue, and the entity it is on (the reviewable or one of its steps). */
	public record Blocker(Issue issue, ProjectOrDomainEntity on) {
	}

	private ApprovalBlockers() {
	}

	public static List<Blocker> of(Reviewable entity) {
		List<Blocker> blockers = new ArrayList<>();
		collect(entity, blockers);
		if (entity instanceof Scenario scenario) {
			for (Step step : scenario.getSteps()) {
				collect(step, blockers);
			}
		}
		blockers.sort(Comparator.comparing((Blocker b) -> b.issue().getId(),
				Comparator.nullsLast(Comparator.naturalOrder())));
		return blockers;
	}

	private static void collect(ProjectOrDomainEntity entity, List<Blocker> into) {
		for (Annotation annotation : entity.getAnnotations()) {
			if (annotation instanceof Issue issue && issue.isMustBeResolved() && !issue.isResolved()
					&& into.stream().noneMatch(b -> b.issue() == issue)) {
				into.add(new Blocker(issue, entity));
			}
		}
	}
}
