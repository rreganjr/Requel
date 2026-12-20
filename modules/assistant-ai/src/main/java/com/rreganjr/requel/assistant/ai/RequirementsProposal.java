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
package com.rreganjr.requel.assistant.ai;

import java.util.List;

/**
 * #511: what a draft from an idea returns ({@code RequirementsProposeOutput} v1): the
 * requirements the idea implies. A proposal quotes the idea's words in {@code sourceExcerpt}, or
 * leaves it empty and states its {@code assumption}. Bound from the model's reply, so every field
 * may be null.
 */
public record RequirementsProposal(List<Candidate> candidates, List<String> warnings) {

	/** One proposed requirement. */
	public record Candidate(String type, String name, String text, String storyType,
			String primaryActor, List<RequirementsExtraction.Step> steps, List<String> actors,
			List<String> goals, String sourceExcerpt, String assumption) {
	}
}
