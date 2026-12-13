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
import java.util.Locale;
import java.util.Map;

/**
 * #503: what a document import's extraction run works on, read from the session and its project
 * in the run's analyze transaction, so the provider call needs nothing more from the database.
 *
 * @param sessionId the import session
 * @param projectId its project
 * @param sourceTitle the document's title
 * @param text the document's text
 * @param existingNames the names the project already has, by entity type, so the model reuses
 *        them rather than proposing near-duplicates
 * @param maxChunkChars the longest piece of the document sent in one request
 */
public record DocumentImportTarget(Long sessionId, Long projectId, String sourceTitle, String text,
		Map<String, List<String>> existingNames, int maxChunkChars) {

	/** The run's target type, as its {@code EntityRef} and a definition's scope name it. */
	public static final String TARGET_TYPE = "ImportSession";

	/** The entity types an import creates, in the order they are applied. */
	public static final List<String> ENTITY_TYPES = List.of("Actor", "GlossaryTerm", "Goal",
			"Story", "UseCase");

	/** #587: the entity types a model proposal creates, in the order they are applied. */
	public static final List<String> MODEL_ENTITY_TYPES = List.of("SolutionElement",
			"ModelRelationship");

	/** #587: every type a session can apply, in apply order. */
	public static final List<String> APPLY_ORDER = List.of("Actor", "GlossaryTerm", "Goal",
			"Story", "UseCase", "SolutionElement", "ModelRelationship");

	public DocumentImportTarget {
		existingNames = existingNames == null ? Map.of() : Map.copyOf(existingNames);
	}

	/**
	 * A candidate's source-link fragment: {@code <type>:<normalized name>}, so a re-import of a
	 * reworded requirement with the same name finds the entity it made.
	 */
	public static String fragment(String entityType, String name) {
		String fragment = entityType + ":" + normalize(name);
		return fragment.length() <= 200 ? fragment : fragment.substring(0, 200);
	}

	/** Lower case, single spaces, no surrounding punctuation. */
	public static String normalize(String name) {
		if (name == null) {
			return "";
		}
		String collapsed = name.strip().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
		return collapsed.replaceAll("^[\\p{Punct}\\s]+|[\\p{Punct}\\s]+$", "");
	}
}
