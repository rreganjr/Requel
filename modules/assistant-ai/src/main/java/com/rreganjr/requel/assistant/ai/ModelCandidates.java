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

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.rreganjr.requel.project.DocumentImportTarget;

/**
 * #587: a model proposal's candidates as the import session stores them, like
 * {@link DocumentExtractionAssistant#candidateMap}: type, name, fragment and the payload the apply
 * sends. The payload also carries what the review shows: the reason, the cited requirement keys
 * and what the model invented.
 */
final class ModelCandidates {

	/** What a candidate may say it invented. */
	static final Set<String> INVENTED = Set.of("element", "technology");

	private ModelCandidates() {
	}

	/**
	 * One map per fragment, in the order proposed; a later part's copy of an element or
	 * relationship is dropped. Candidates of another type, with no name, or a relationship
	 * missing an end or joining two actors are dropped.
	 */
	static List<Map<String, Object>> merge(List<ModelProposal.Candidate> proposed, Set<String> types) {
		Map<String, Map<String, Object>> byFragment = new LinkedHashMap<>();
		for (ModelProposal.Candidate c : proposed) {
			if (c == null || c.type() == null || !types.contains(c.type())) {
				continue;
			}
			Map<String, Object> map = "ModelRelationship".equals(c.type()) ? relationship(c)
					: element(c);
			if (map != null) {
				byFragment.putIfAbsent((String) map.get("fragment"), map);
			}
		}
		return new ArrayList<>(byFragment.values());
	}

	private static Map<String, Object> element(ModelProposal.Candidate c) {
		String name = strip(c.name());
		if (name == null) {
			return null;
		}
		String parent = strip(c.parent());
		String kind = "CONTAINER".equalsIgnoreCase(strip(c.kind())) && parent != null ? "CONTAINER"
				: "SYSTEM";
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("name", name);
		payload.put("text", text(c.text()));
		payload.put("kind", kind);
		payload.put("parent", "CONTAINER".equals(kind) ? parent : null);
		payload.put("technology", strip(c.technology()));
		payload.put("external", "SYSTEM".equals(kind) && Boolean.TRUE.equals(c.external()));
		provenance(payload, c);
		return map("SolutionElement", name, payload);
	}

	private static Map<String, Object> relationship(ModelProposal.Candidate c) {
		Map<String, Object> from = end(c.from());
		Map<String, Object> to = end(c.to());
		if (from == null || to == null
				|| ("Actor".equals(from.get("type")) && "Actor".equals(to.get("type")))) {
			return null;
		}
		String name = from.get("name") + " → " + to.get("name");
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("name", name);
		payload.put("text", text(c.text()));
		payload.put("from", from);
		payload.put("to", to);
		payload.put("technology", strip(c.technology()));
		payload.put("useCases", names(c.useCases()));
		provenance(payload, c);
		return map("ModelRelationship", name, payload);
	}

	private static Map<String, Object> end(ModelProposal.End end) {
		if (end == null || strip(end.name()) == null) {
			return null;
		}
		String type = "Actor".equalsIgnoreCase(strip(end.type())) ? "Actor" : "SolutionElement";
		Map<String, Object> map = new LinkedHashMap<>();
		map.put("type", type);
		map.put("name", strip(end.name()));
		return map;
	}

	/** The reason, the cited keys (upper case, each once) and what was invented. */
	private static void provenance(Map<String, Object> payload, ModelProposal.Candidate c) {
		payload.put("reason", text(c.reason()));
		Set<String> sources = new LinkedHashSet<>();
		if (c.sources() != null) {
			c.sources().stream().map(ModelCandidates::strip).filter(k -> k != null)
					.map(k -> k.toUpperCase(Locale.ROOT)).forEach(sources::add);
		}
		payload.put("sources", List.copyOf(sources));
		Set<String> invented = new LinkedHashSet<>();
		if (c.invented() != null) {
			c.invented().stream().map(ModelCandidates::strip).filter(i -> i != null)
					.map(i -> i.toLowerCase(Locale.ROOT)).filter(INVENTED::contains)
					.forEach(invented::add);
		}
		payload.put("invented", List.copyOf(invented));
	}

	private static Map<String, Object> map(String type, String name, Map<String, Object> payload) {
		Map<String, Object> map = new LinkedHashMap<>();
		map.put("type", type);
		map.put("name", name);
		map.put("fragment", DocumentImportTarget.fragment(type, name));
		map.put("sourceExcerpt", "");
		map.put("excerptFound", false);
		map.put("payload", payload);
		return map;
	}

	private static List<String> names(List<String> names) {
		if (names == null) {
			return List.of();
		}
		return names.stream().map(ModelCandidates::strip).filter(n -> n != null).distinct().toList();
	}

	private static String text(String value) {
		return value == null ? "" : value.strip();
	}

	private static String strip(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}
}
