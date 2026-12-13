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

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

/** #587: what a model proposal's candidates become, and what is dropped. */
class ModelCandidatesTest {

	private static final Set<String> TYPES = Set.of("SolutionElement", "ModelRelationship");

	@Test
	void dropsWhatCannotBeAppliedAndKeepsTheFirstOfEachName() {
		List<Map<String, Object>> merged = ModelCandidates.merge(Arrays.asList(
				null,
				candidate(null, "Typeless", null, null, null, null),
				candidate("Goal", "Not a model type", null, null, null, null),
				candidate("SolutionElement", "  ", "SYSTEM", null, null, null),
				candidate("SolutionElement", "Shop", "system", null, null, null),
				candidate("SolutionElement", "shop", "SYSTEM", null, null, null),
				candidate("ModelRelationship", "x", null, null, null, end("Actor", "Clerk")),
				candidate("ModelRelationship", "x", null, null, end("Actor", "Clerk"),
						end("Actor", "Buyer")),
				candidate("ModelRelationship", "x", null, null, end("Actor", " "),
						end("SolutionElement", "Shop")),
				candidate("ModelRelationship", "x", null, null, new ModelProposal.End("Actor", null),
						end("SolutionElement", "Shop"))), TYPES);

		assertThat(merged).extracting(m -> m.get("name")).containsExactly("Shop");
	}

	@Test
	void aContainerNeedsASystemAndOnlyASystemIsExternal() {
		List<Map<String, Object>> merged = ModelCandidates.merge(List.of(
				candidate("SolutionElement", "Orphan", "CONTAINER", null, null, null),
				new ModelProposal.Candidate("SolutionElement", "Web", "  The screens. ", "container",
						" Shop ", "  ", true, null, null, null, null, null, null)), TYPES);

		Map<String, Object> orphan = payload(merged.get(0));
		assertThat(orphan).containsEntry("kind", "SYSTEM").containsEntry("parent", null)
				.containsEntry("external", false).containsEntry("text", "")
				.containsEntry("reason", "").containsEntry("sources", List.of())
				.containsEntry("invented", List.of());
		Map<String, Object> web = payload(merged.get(1));
		assertThat(web).containsEntry("kind", "CONTAINER").containsEntry("parent", "Shop")
				.containsEntry("technology", null).containsEntry("external", false)
				.containsEntry("text", "The screens.");
		assertThat(merged.get(1)).containsEntry("sourceExcerpt", "").containsEntry("excerptFound", false)
				.containsEntry("fragment", "SolutionElement:web");
	}

	@Test
	void aRelationshipIsNamedByItsEndsAndKeepsItsUseCasesOnce() {
		List<Map<String, Object>> merged = ModelCandidates.merge(List.of(
				new ModelProposal.Candidate("ModelRelationship", "whatever", null, null, null, "HTTPS",
						null, end("ACTOR", " Clerk "), end("solutionelement", "Till"),
						Arrays.asList("Check out", " ", null, "Check out", "Refund"), " Clerks use it. ",
						Arrays.asList(" uc-abc123 ", null, "UC-ABC123", " "),
						Arrays.asList("Technology", "element", "guess", null))), TYPES);

		assertThat(merged).hasSize(1);
		assertThat(merged.get(0)).containsEntry("name", "Clerk → Till");
		assertThat(payload(merged.get(0)))
				.containsEntry("from", Map.of("type", "Actor", "name", "Clerk"))
				.containsEntry("to", Map.of("type", "SolutionElement", "name", "Till"))
				.containsEntry("useCases", List.of("Check out", "Refund"))
				.containsEntry("reason", "Clerks use it.")
				.containsEntry("sources", List.of("UC-ABC123"))
				.containsEntry("invented", List.of("technology", "element"))
				.containsEntry("technology", "HTTPS");
	}

	private static ModelProposal.Candidate candidate(String type, String name, String kind,
			String parent, ModelProposal.End from, ModelProposal.End to) {
		return new ModelProposal.Candidate(type, name, null, kind, parent, null, null, from, to, null,
				null, null, null);
	}

	private static ModelProposal.End end(String type, String name) {
		return new ModelProposal.End(type, name);
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> payload(Map<String, Object> candidate) {
		return (Map<String, Object>) candidate.get("payload");
	}
}
