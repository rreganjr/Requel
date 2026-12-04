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
import java.util.List;
import java.util.Map;
import java.util.Objects;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.assistant.api.AssistantMessage;

/**
 * The one implementation of the provider-neutral review contract ({@code summary} /
 * {@code findings} / {@code warnings}): parsing a JSON reply, Requel-side validation, and mapping
 * to {@link AiAnalysisResponse}. Every {@link AiAnalysisClient} that talks to a real model uses it,
 * so the clients cannot drift into two readings of the same contract (#259).
 *
 * <p>
 * Public because the clients live in subpackages ({@code .spring}, {@code .cli}).
 */
public final class ReviewResultMapper {

	private final ObjectMapper objectMapper;

	public ReviewResultMapper(ObjectMapper objectMapper) {
		this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper");
	}

	/**
	 * Parse a model's JSON reply into a {@link ReviewResult}. A surrounding Markdown code fence is
	 * stripped first; unknown properties are ignored.
	 *
	 * @throws AiAnalysisException if the reply is blank or not a JSON object of the expected shape
	 */
	public ReviewResult parse(String reply) throws AiAnalysisException {
		String json = stripCodeFence(reply);
		if (json == null || json.isBlank()) {
			throw new AiAnalysisException("model reply was empty");
		}
		try {
			JsonNode node = objectMapper.readTree(json);
			if (node == null || !node.isObject()) {
				throw new AiAnalysisException("model reply is not a JSON object");
			}
			return objectMapper.readerFor(ReviewResult.class)
					.without(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
					.readValue(node);
		} catch (JsonProcessingException e) {
			throw new AiAnalysisException("model reply is not valid JSON: " + e.getOriginalMessage(),
					e);
		} catch (java.io.IOException e) {
			throw new AiAnalysisException("model reply could not be read: " + e.getMessage(), e);
		}
	}

	/** #263: draft metadata key for schema v2's {@code suggestedEntityName}. */
	public static final String SUGGESTED_ENTITY_NAME = "suggestedEntityName";

	/** #265: draft metadata key for the policy output's {@code policyKey}. */
	public static final String POLICY_KEY = "policyKey";

	/** #266: a corpus finding's participants, {@code Type:id}, in the draft's metadata. */
	public static final String PARTICIPANTS = "participants";

	/** #396: the run summary recorded when the model returned findings but no summary. */
	public static final String NO_SUMMARY = "(The model returned findings without a summary.)";

	private static boolean isBlank(String text) {
		return text == null || text.isBlank();
	}

	/** Requel-side validation of the structured output, whichever client produced it. */
	public static void validate(ReviewResult result) throws AiAnalysisException {
		if (result == null) {
			throw new AiAnalysisException("structured output was null");
		}
		// #396: a reply with findings but no summary keeps its findings (small local models often
		// leave the summary out); toResponse records NO_SUMMARY. With neither, it fails as before.
		if (isBlank(result.summary()) && (result.findings() == null || result.findings().isEmpty())) {
			throw new AiAnalysisException("structured output missing summary");
		}
		if (result.findings() != null) {
			for (ReviewResult.Finding finding : result.findings()) {
				if (finding == null || finding.findingType() == null
						|| finding.findingType().isBlank()) {
					throw new AiAnalysisException("finding missing findingType");
				}
			}
		}
	}

	/**
	 * Map a validated result to the response. Usage and provider metadata are the client's (they
	 * come from its transport); everything derived from the reply itself is built here.
	 */
	public AiAnalysisResponse toResponse(ReviewResult result, AiUsage usage,
			Map<String, Object> providerMetadata) {
		JsonNode structuredOutput = objectMapper.valueToTree(result);
		String summary = isBlank(result.summary()) ? NO_SUMMARY : result.summary();
		return new AiAnalysisResponse(summary, structuredOutput, findings(result),
				messages(result), usage, providerMetadata);
	}

	/**
	 * #503: parse a model's JSON reply into {@code type}, as {@link #parse(String)} does for a
	 * review: a surrounding code fence is stripped and unknown properties are ignored.
	 *
	 * @throws AiAnalysisException if the reply is blank or not a JSON object of that shape
	 */
	public <T> T parseAs(String reply, Class<T> type) throws AiAnalysisException {
		String json = stripCodeFence(reply);
		if (json == null || json.isBlank()) {
			throw new AiAnalysisException("model reply was empty");
		}
		try {
			JsonNode node = objectMapper.readTree(json);
			if (node == null || !node.isObject()) {
				throw new AiAnalysisException("model reply is not a JSON object");
			}
			return objectMapper.readerFor(type)
					.without(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).readValue(node);
		} catch (java.io.IOException e) {
			throw new AiAnalysisException("model reply is not valid JSON for "
					+ type.getSimpleName() + ": " + e.getMessage(), e);
		}
	}

	/**
	 * Strip one surrounding Markdown code fence (```` ``` ```` or ```` ```json ````) if present;
	 * otherwise return the trimmed text. {@code null} stays {@code null}.
	 */
	public static String stripCodeFence(String reply) {
		if (reply == null) {
			return null;
		}
		String text = reply.strip();
		if (!text.startsWith("```")) {
			return text;
		}
		int firstNewline = text.indexOf('\n');
		if (firstNewline < 0) {
			return text;
		}
		String body = text.substring(firstNewline + 1);
		int closing = body.lastIndexOf("```");
		if (closing >= 0) {
			body = body.substring(0, closing);
		}
		return body.strip();
	}

	private static List<AiFindingDraft> findings(ReviewResult result) {
		List<AiFindingDraft> findings = new ArrayList<AiFindingDraft>();
		if (result.findings() == null) {
			return findings;
		}
		for (ReviewResult.Finding finding : result.findings()) {
			findings.add(new AiFindingDraft(
					finding.findingType(),
					finding.severity(),
					finding.confidence(),
					orEmpty(finding.evidenceReferences()),
					finding.suggestedIssueText(),
					finding.suggestedNoteText(),
					orEmpty(finding.suggestedPositions()),
					draftMetadata(finding)));
		}
		return findings;
	}

	private static Map<String, Object> draftMetadata(ReviewResult.Finding finding) {
		Map<String, Object> metadata = new java.util.LinkedHashMap<String, Object>();
		if (finding.suggestedEntityName() != null && !finding.suggestedEntityName().isBlank()) {
			metadata.put(SUGGESTED_ENTITY_NAME, finding.suggestedEntityName().strip());
		}
		if (finding.policyKey() != null && !finding.policyKey().isBlank()) {
			metadata.put(POLICY_KEY, finding.policyKey().strip());
		}
		if (finding.participants() != null && !finding.participants().isEmpty()) {
			List<String> participants = new ArrayList<String>();
			for (String participant : finding.participants()) {
				if (participant != null && !participant.isBlank()) {
					participants.add(participant.strip());
				}
			}
			metadata.put(PARTICIPANTS, List.copyOf(participants));
		}
		return Map.copyOf(metadata);
	}

	private static List<AssistantMessage> messages(ReviewResult result) {
		if (result.warnings() == null || result.warnings().isEmpty()) {
			return List.of();
		}
		List<AssistantMessage> messages = new ArrayList<AssistantMessage>();
		for (String warning : result.warnings()) {
			if (warning != null && !warning.isBlank()) {
				messages.add(AssistantMessage.warning(warning));
			}
		}
		return messages;
	}

	private static List<String> orEmpty(List<String> values) {
		return values == null ? List.of() : values;
	}

	/**
	 * The provider-neutral output ({@code summary} / {@code findings} / {@code warnings}). Spring
	 * AI binds the model reply to this record; the CLI client parses into it.
	 */
	public record ReviewResult(String summary, List<Finding> findings, List<String> warnings) {
		public record Finding(String findingType, String severity, Double confidence,
				List<String> evidenceReferences, String suggestedIssueText, String suggestedNoteText,
				List<String> suggestedPositions, String suggestedEntityName,
				@com.fasterxml.jackson.annotation.JsonInclude(
						com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) String policyKey,
				@com.fasterxml.jackson.annotation.JsonInclude(
						com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
				List<String> participants) {

			/** Policy schema v1: no {@code participants} (#266). */
			public Finding(String findingType, String severity, Double confidence,
					List<String> evidenceReferences, String suggestedIssueText,
					String suggestedNoteText, List<String> suggestedPositions,
					String suggestedEntityName, String policyKey) {
				this(findingType, severity, confidence, evidenceReferences, suggestedIssueText,
						suggestedNoteText, suggestedPositions, suggestedEntityName, policyKey, null);
			}

			/** Review schema v2: no {@code policyKey} (#265). */
			public Finding(String findingType, String severity, Double confidence,
					List<String> evidenceReferences, String suggestedIssueText,
					String suggestedNoteText, List<String> suggestedPositions,
					String suggestedEntityName) {
				this(findingType, severity, confidence, evidenceReferences, suggestedIssueText,
						suggestedNoteText, suggestedPositions, suggestedEntityName, null, null);
			}

			/** Schema v1 has no {@code suggestedEntityName}. */
			public Finding(String findingType, String severity, Double confidence,
					List<String> evidenceReferences, String suggestedIssueText,
					String suggestedNoteText, List<String> suggestedPositions) {
				this(findingType, severity, confidence, evidenceReferences, suggestedIssueText,
						suggestedNoteText, suggestedPositions, null, null, null);
			}
		}
	}
}
