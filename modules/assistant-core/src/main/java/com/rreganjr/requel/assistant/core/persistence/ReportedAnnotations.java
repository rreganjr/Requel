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
package com.rreganjr.requel.assistant.core.persistence;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/**
 * Issue #639: the annotations a corpus run reported, kept with the run. A finding row says only
 * which run saw it last, so a run over the project lost the findings that a later run over one of
 * its goals saw again. They are written on the run row, beside the request's attributes, when its
 * result is applied.
 */
public final class ReportedAnnotations {

	/** The key in the run's attributes. */
	static final String KEY = "reportedAnnotations";

	/** Keeps the attributes well inside their 64 KB column. */
	static final int MAX = 5000;

	private static final ObjectMapper MAPPER = JsonMapper.builderWithJackson2Defaults().build();

	private ReportedAnnotations() {
	}

	/**
	 * Add {@code annotationIds}, which may be none, to what {@code run} reported. The caller saves
	 * the run.
	 */
	public static void add(AssistantRunEntity run, Collection<Long> annotationIds) {
		Set<Long> all = new LinkedHashSet<>(of(run));
		all.addAll(annotationIds);
		Map<String, Object> attributes = attributes(run);
		attributes.put(KEY, all.stream().limit(MAX).toList());
		try {
			run.setAttributesJson(MAPPER.writeValueAsString(attributes));
		} catch (JacksonException e) {
			throw new IllegalStateException("Could not record what assistant run " + run.getId()
					+ " reported", e);
		}
	}

	/** What {@code run} reported, in order; empty for a run from before #639. */
	public static List<Long> of(AssistantRunEntity run) {
		return attributes(run).get(KEY) instanceof Collection<?> ids
				? ids.stream().filter(Number.class::isInstance).map(id -> ((Number) id).longValue())
						.toList()
				: List.of();
	}

	/** Whether {@code run} kept what it reported: a run from before #639 didn't. */
	public static boolean kept(AssistantRunEntity run) {
		return attributes(run).containsKey(KEY);
	}

	private static Map<String, Object> attributes(AssistantRunEntity run) {
		String json = run.getAttributesJson();
		if (json == null || json.isBlank()) {
			return new LinkedHashMap<>();
		}
		try {
			return MAPPER.readValue(json, new TypeReference<LinkedHashMap<String, Object>>() {
			});
		} catch (JacksonException e) {
			throw new IllegalStateException("Could not read the attributes of assistant run "
					+ run.getId(), e);
		}
	}
}
