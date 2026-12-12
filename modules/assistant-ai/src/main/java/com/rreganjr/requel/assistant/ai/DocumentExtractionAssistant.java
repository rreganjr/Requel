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
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantException;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.CleanupPolicy;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.RequelAssistant;
import com.rreganjr.requel.assistant.core.StagedAssistant;
import com.rreganjr.requel.assistant.core.context.RedactionPolicy;
import com.rreganjr.requel.assistant.core.definition.AssistantDefinition;
import com.rreganjr.requel.assistant.core.definition.DefinitionBacked;
import com.rreganjr.requel.assistant.core.definition.VocabularyEntry;
import com.rreganjr.requel.project.DocumentImportTarget;

/**
 * #503: runs an {@code EXTRACT} definition on a document being imported. The document is sent in
 * pieces of at most {@link DocumentImportTarget#maxChunkChars()}, split at Markdown headings, one
 * provider call each, with the names the project already has. The candidates of all pieces are
 * merged by fragment ({@code <type>:<normalized name>}) and returned in the result's metadata,
 * which the import's result handler writes to the session.
 */
public class DocumentExtractionAssistant
		implements RequelAssistant<Object>, DefinitionBacked, StagedAssistant {

	private static final Logger log = LoggerFactory.getLogger(DocumentExtractionAssistant.class);

	/** Result metadata: the merged candidates, as maps (see {@link #candidateMap}). */
	public static final String CANDIDATES = "importCandidates";

	/** Result metadata: the model's warnings about the document. */
	public static final String WARNINGS = "importWarnings";

	/** Characters per token, for the input cap (as the definition validator counts). */
	private static final int CHARS_PER_TOKEN = 4;

	/** Room left in the input cap for the instructions, the names and the request's envelope. */
	private static final int RESERVED_CHARS = 8_000;

	private final AssistantDefinition definition;
	private final AiDefinitionExecutorFactory runtime;
	private final DefinitionExecutorAssistant base;

	DocumentExtractionAssistant(AssistantDefinition definition, AiDefinitionExecutorFactory runtime) {
		this.definition = definition;
		this.runtime = runtime;
		this.base = new DefinitionExecutorAssistant(definition, runtime);
	}

	@Override
	public AssistantDefinition definition() {
		return definition;
	}

	@Override
	public String assistantId() {
		return definition.key();
	}

	@Override
	public String displayName() {
		return definition.displayName();
	}

	@Override
	public Class<Object> targetType() {
		return Object.class;
	}

	@Override
	public boolean handlesTask(String taskType) {
		return definition.taskType().equals(taskType);
	}

	/** It runs only when a user starts an import; there is nothing to switch. */
	@Override
	public boolean projectSwitchable() {
		return false;
	}

	@Override
	public CleanupPolicy cleanupPolicy() {
		return CleanupPolicy.MANUAL;
	}

	@Override
	public AssistantResult analyze(AssistantContext context, Object target)
			throws AssistantException {
		return prepare(context, target).complete().get(0);
	}

	/**
	 * In the analyze transaction: split and redact the document and build each piece's request.
	 * The stage makes the calls and merges the candidates.
	 */
	@Override
	public Stage prepare(AssistantContext context, Object target) throws AssistantException {
		String skipReason = base.skipReason(context);
		if (skipReason != null) {
			AssistantResult skipped = AssistantResult.builder().assistantId(assistantId())
					.runId(context.runId()).summary(skipReason).build();
			return () -> List.of(skipped);
		}
		if (!(target instanceof DocumentImportTarget document)) {
			throw new AssistantException("An extraction runs on a document import");
		}
		int inputCap = Math.max(1, runtime.aiProperties.getMaxInputTokens()) * CHARS_PER_TOKEN;
		int chunkChars = Math.max(1_000, Math.min(document.maxChunkChars(),
				inputCap - RESERVED_CHARS));
		List<String> chunks = DocumentChunks.split(document.text(), chunkChars);

		RedactionPolicy policy = runtime.redactionPolicy == null ? null
				: runtime.redactionPolicy.forProject(document.projectId());
		List<String> notes = new ArrayList<>();
		EntityRef targetRef = EntityRef.of(DocumentImportTarget.TARGET_TYPE, document.sessionId());
		List<AiAnalysisRequest> requests = new ArrayList<>(chunks.size());
		for (int i = 0; i < chunks.size(); i++) {
			String chunk = policy == null ? chunks.get(i)
					: policy.redact("document.text", chunks.get(i), notes);
			Map<String, Object> pack = new LinkedHashMap<>();
			Map<String, Object> doc = new LinkedHashMap<>();
			doc.put("title", document.sourceTitle());
			doc.put("part", i + 1);
			doc.put("parts", chunks.size());
			doc.put("text", chunk);
			// #587: a model proposal reads the requirements, rendered as the session's text
			pack.put(definition.isModelPropose() ? "requirements" : "document", doc);
			pack.put("existingNames", document.existingNames());
			requests.add(new AiAnalysisRequest(assistantId(), context.runId(),
					definition.taskType(), targetRef, context.projectRef(), context.locale(),
					List.of(pack), definition.outputSchemaName(), definition.outputSchemaVersion(),
					base.outputSchema(), base.dataHandlingFlags(context.projectRef()),
					base.attributes(context), instructions()));
		}
		recordRedactions(context.runId(), notes.size());
		Set<String> types = types();
		String text = document.text();
		return () -> {
			List<Found> found = new ArrayList<>();
			List<ModelProposal.Candidate> proposed = new ArrayList<>();
			List<String> warnings = new ArrayList<>();
			for (AiAnalysisRequest request : requests) {
				List<String> replyWarnings;
				try {
					if (definition.isModelPropose()) {
						AiTypedResponse<ModelProposal> response = runtime.aiAnalysisClient
								.analyzeAs(request, ModelProposal.class);
						base.persistUsage(context.runId(), response.usage());
						if (response.value().candidates() != null) {
							response.value().candidates().stream().filter(c -> c != null)
									.forEach(proposed::add);
						}
						replyWarnings = response.value().warnings();
					} else if (definition.isPropose()) {
						AiTypedResponse<RequirementsProposal> response = runtime.aiAnalysisClient
								.analyzeAs(request, RequirementsProposal.class);
						base.persistUsage(context.runId(), response.usage());
						if (response.value().candidates() != null) {
							response.value().candidates().stream().filter(c -> c != null)
									.forEach(c -> found.add(Found.of(c)));
						}
						replyWarnings = response.value().warnings();
					} else {
						AiTypedResponse<RequirementsExtraction> response = runtime.aiAnalysisClient
								.analyzeAs(request, RequirementsExtraction.class);
						base.persistUsage(context.runId(), response.usage());
						if (response.value().candidates() != null) {
							response.value().candidates()
									.forEach(c -> found.add(new Found(c, null)));
						}
						replyWarnings = response.value().warnings();
					}
				} catch (AiAnalysisException e) {
					log.warn("{} {} failed for run {}: {}", verb(), definition.key(),
							context.runId(), e.getMessage(), e);
					throw new AssistantException("AI " + verb().toLowerCase(java.util.Locale.ROOT)
							+ " failed: " + e.getMessage(), e);
				}
				if (replyWarnings != null) {
					replyWarnings.stream().filter(w -> w != null && !w.isBlank())
							.forEach(warnings::add);
				}
			}
			List<Map<String, Object>> candidates = definition.isModelPropose()
					? ModelCandidates.merge(proposed, types)
					: mergeFound(found, types, text);
			Map<String, Object> metadata = new LinkedHashMap<>();
			metadata.put(CANDIDATES, candidates);
			metadata.put(WARNINGS, List.copyOf(warnings));
			String summary = definition.isModelPropose()
					? "Proposed " + candidates.size() + " model element"
							+ (candidates.size() == 1 ? "" : "s") + " and relationship"
							+ (candidates.size() == 1 ? "" : "s") + " from the requirements."
					: (definition.isPropose() ? "Proposed " : "Extracted ")
							+ candidates.size() + " candidate requirement"
							+ (candidates.size() == 1 ? "" : "s") + " from " + requests.size()
							+ " part" + (requests.size() == 1 ? "" : "s") + " of the "
							+ (definition.isPropose() ? "idea." : "document.");
			return List.of(AssistantResult.builder().assistantId(assistantId())
					.runId(context.runId())
					.summary(summary)
					.metadata(metadata).build());
		};
	}

	/** The definition's instructions with its requirement types written in. */
	String instructions() {
		String text = definition.instructions();
		if (text == null || !text.contains("{{vocabulary}}")) {
			return text;
		}
		StringBuilder rendered = new StringBuilder(definition.isModelPropose()
				? "Model types (use exactly one of these as \"type\"):\n"
				: "Requirement types (use exactly one of these as \"type\"):\n");
		for (VocabularyEntry entry : definition.vocabulary()) {
			if (applicableTypes().contains(entry.type())) {
				rendered.append("- ").append(entry.type()).append(": ")
						.append(entry.description()).append('\n');
			}
		}
		return text.replace("{{vocabulary}}", rendered.toString().stripTrailing());
	}

	/** The types this definition extracts: its vocabulary's, among those an import can apply. */
	Set<String> types() {
		Set<String> types = new java.util.LinkedHashSet<>();
		for (VocabularyEntry entry : definition.vocabulary()) {
			if (applicableTypes().contains(entry.type())) {
				types.add(entry.type());
			}
		}
		return types;
	}

	/** #587: a model proposal applies elements and relationships; the others requirements. */
	private List<String> applicableTypes() {
		return definition.isModelPropose() ? DocumentImportTarget.MODEL_ENTITY_TYPES
				: DocumentImportTarget.ENTITY_TYPES;
	}

	/**
	 * The candidates in the order found, one per fragment: a later piece's copy of a requirement
	 * fills only what the first left empty. Candidates of another type or with no name are
	 * dropped.
	 */
	static List<Map<String, Object>> merge(List<RequirementsExtraction.Candidate> extracted,
			Set<String> types, String documentText) {
		List<Found> found = new ArrayList<>();
		extracted.forEach(c -> found.add(new Found(c, null)));
		return mergeFound(found, types, documentText);
	}

	/** #511: a candidate with the assumption a proposal made (null for an extraction). */
	record Found(RequirementsExtraction.Candidate candidate, String assumption) {

		static Found of(RequirementsProposal.Candidate p) {
			return new Found(new RequirementsExtraction.Candidate(p.type(), p.name(), p.text(),
					p.storyType(), p.primaryActor(), p.steps(), p.actors(), p.goals(),
					p.sourceExcerpt()), p.assumption());
		}
	}

	static List<Map<String, Object>> mergeFound(List<Found> found, Set<String> types,
			String documentText) {
		Map<String, Found> byFragment = new LinkedHashMap<>();
		for (Found f : found) {
			RequirementsExtraction.Candidate candidate = f.candidate();
			if (candidate == null || candidate.type() == null || !types.contains(candidate.type())
					|| candidate.name() == null || candidate.name().isBlank()) {
				continue;
			}
			String fragment = DocumentImportTarget.fragment(candidate.type(), candidate.name());
			byFragment.merge(fragment, f, (first, later) -> new Found(
					fill(first.candidate(), later.candidate()),
					blank(first.assumption()) ? later.assumption() : first.assumption()));
		}
		String haystack = squash(documentText);
		List<Map<String, Object>> merged = new ArrayList<>(byFragment.size());
		byFragment.forEach((fragment, f) -> {
			Map<String, Object> map = candidateMap(fragment, f.candidate(), haystack);
			if (!blank(f.assumption())) {
				map.put("assumption", f.assumption().strip());
			}
			merged.add(map);
		});
		return merged;
	}

	private String verb() {
		return definition.isPropose() ? "Proposal" : "Extraction";
	}


	private static RequirementsExtraction.Candidate fill(RequirementsExtraction.Candidate first,
			RequirementsExtraction.Candidate later) {
		return new RequirementsExtraction.Candidate(first.type(), first.name(),
				blank(first.text()) ? later.text() : first.text(),
				blank(first.storyType()) ? later.storyType() : first.storyType(),
				blank(first.primaryActor()) ? later.primaryActor() : first.primaryActor(),
				empty(first.steps()) ? later.steps() : first.steps(),
				empty(first.actors()) ? later.actors() : first.actors(),
				empty(first.goals()) ? later.goals() : first.goals(),
				blank(first.sourceExcerpt()) ? later.sourceExcerpt() : first.sourceExcerpt());
	}

	/**
	 * A candidate as the handler stores it: its type, name, fragment, the excerpt, whether the
	 * excerpt is in the document (#260's evidence check), and the payload the apply sends.
	 */
	static Map<String, Object> candidateMap(String fragment,
			RequirementsExtraction.Candidate candidate, String squashedText) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("name", candidate.name().strip());
		payload.put("text", candidate.text() == null ? "" : candidate.text().strip());
		switch (candidate.type()) {
			case "Story" -> {
				payload.put("storyType", "Failure".equalsIgnoreCase(candidate.storyType())
						? "Failure" : "Success");
				putIfPresent(payload, "primaryActor", candidate.primaryActor());
				payload.put("actors", names(candidate.actors()));
				payload.put("goals", names(candidate.goals()));
			}
			case "UseCase" -> {
				putIfPresent(payload, "primaryActor", candidate.primaryActor());
				List<Map<String, Object>> steps = new ArrayList<>();
				if (candidate.steps() != null) {
					for (RequirementsExtraction.Step step : candidate.steps()) {
						if (step != null && !blank(step.name())) {
							Map<String, Object> s = new LinkedHashMap<>();
							s.put("name", step.name().strip());
							s.put("actorRole", "PRIMARY_ACTOR".equals(step.actorRole())
									|| "SYSTEM".equals(step.actorRole()) ? step.actorRole() : null);
							steps.add(s);
						}
					}
				}
				payload.put("steps", steps);
				payload.put("actors", names(candidate.actors()));
				payload.put("goals", names(candidate.goals()));
			}
			default -> {
				// a goal, an actor or a glossary term is a name and a text
			}
		}
		String excerpt = candidate.sourceExcerpt() == null ? "" : candidate.sourceExcerpt().strip();
		Map<String, Object> map = new LinkedHashMap<>();
		map.put("type", candidate.type());
		map.put("name", candidate.name().strip());
		map.put("fragment", fragment);
		map.put("sourceExcerpt", excerpt);
		map.put("excerptFound", !excerpt.isEmpty() && squashedText.contains(squash(excerpt)));
		map.put("payload", payload);
		return map;
	}

	private static void putIfPresent(Map<String, Object> payload, String key, String value) {
		if (!blank(value)) {
			payload.put(key, value.strip());
		}
	}

	private static List<String> names(List<String> names) {
		if (names == null) {
			return List.of();
		}
		return names.stream().filter(n -> !blank(n)).map(String::strip).distinct().toList();
	}

	/** Lower case, single spaces: how an excerpt is looked for in the document. */
	private static String squash(String text) {
		return text == null ? "" : text.replaceAll("\\s+", " ").strip().toLowerCase(
				java.util.Locale.ROOT);
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

	private static boolean empty(List<?> values) {
		return values == null || values.isEmpty();
	}

	/** Best effort, like usage: a failure to record never fails the run. */
	private void recordRedactions(UUID runId, int count) {
		if (runtime.runStore == null || count == 0) {
			return;
		}
		try {
			runtime.runStore.recordRedactions(runId, count, List.of());
		} catch (RuntimeException e) {
			log.warn("Failed to record redactions for run {}: {}", runId, e.getMessage());
		}
	}
}
