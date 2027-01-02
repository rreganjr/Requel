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
package com.rreganjr.requel.assistant.legacynlp;

import java.text.MessageFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.hibernate.Hibernate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.rreganjr.nlp.dictionary.GrammaticalStructureLevel;
import com.rreganjr.nlp.dictionary.NLPProcessor;
import com.rreganjr.nlp.dictionary.NLPProcessorFactory;
import com.rreganjr.nlp.dictionary.NLPText;
import com.rreganjr.requel.annotation.impl.LexicalIssue;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.CleanupPolicy;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.EvidenceRef;
import com.rreganjr.requel.assistant.api.RequelAssistant;
import com.rreganjr.requel.assistant.core.freshness.MachineAnnotations;
import com.rreganjr.requel.project.TextEntity;

/**
 * SPI adapter reproducing the legacy {@code LexicalAssistant} sentence-complexity
 * check as {@link AnnotationAction}s. Each sentence whose constituent-parse tree
 * is deeper than the threshold is flagged with a property-level (word-less)
 * lexical "complex text" issue plus an ignore position.
 *
 * <p>
 * Deviation from the legacy code: the legacy {@code addComplexityIssue} also adds
 * an "add word to dictionary" position whose text is built from
 * {@code issue.getWord()} — which is {@code null} for a complexity issue, yielding
 * a nonsensical {@code Add "null" to the dictionary.} position. That position is
 * intentionally omitted here. Part of incremental legacy parity (issue #43,
 * Phase 4.5 Step 4d).
 */
@ConditionalOnProperty(name = "requel.nlp.enabled", havingValue = "true", matchIfMissing = true)
@Component
public class LexicalComplexityAssistant implements RequelAssistant<TextEntity> {

	private static final Logger log = LoggerFactory.getLogger(LexicalComplexityAssistant.class);

	public static final String ASSISTANT_ID = "legacy-lexical-complexity";

	private static final String PROP_NAME = "Name";
	private static final String PROP_TEXT = "Text";

	private static final String COMPLEX_TEXT_MSG =
			"The text \"{0}\" in the {1} is complex and may be hard to understand.";
	private static final String IGNORE_SENTENCE_MSG = "Ignore this sentence.";

	/** #706: what this check offered before. */
	private static final String OLD_IGNORE_MSG = "Ignore this word.";
	/** #706: the text that an issue of this check quotes. 1.x could quote several sentences in one. */
	private static final Pattern QUOTED_TEXT = Pattern.compile(
			MessageFormat.format(COMPLEX_TEXT_MSG, "(.*)", "\\w+"), Pattern.DOTALL);

	private static final int COMPLEXITY_DEPTH_THRESHOLD = 12;

	private final NLPProcessorFactory nlpProcessorFactory;

	@Autowired
	public LexicalComplexityAssistant(NLPProcessorFactory nlpProcessorFactory) {
		this.nlpProcessorFactory = nlpProcessorFactory;
	}

	@Override
	public String assistantId() {
		return ASSISTANT_ID;
	}

	@Override
	public Class<TextEntity> targetType() {
		return TextEntity.class;
	}

	/**
	 * Complexity findings become stale when the flagged sentence is simplified or
	 * removed, so this assistant auto-resolves untouched findings a re-run no longer
	 * reports. Resolved issues are preserved.
	 */
	@Override
	public CleanupPolicy cleanupPolicy() {
		return CleanupPolicy.AUTO_RESOLVE_IF_UNTOUCHED;
	}

	/** Issue #268: a project can switch this check off. */
	@Override
	public boolean projectSwitchable() {
		return true;
	}

	@Override
	public String displayName() {
		return "Complex sentences";
	}

	@Override
	public String description() {
		return "Flags sentences that may be difficult to read.";
	}

	@Override
	public AssistantResult analyze(AssistantContext context, TextEntity target) {
		String entityType = target.getProjectOrDomainEntityInterface().getSimpleName();
		EntityRef targetRef = EntityRef.of(entityType, target.getId());
		AssistantResult.Builder builder = AssistantResult.builder()
				.assistantId(ASSISTANT_ID)
				.runId(context.runId())
				.summary("Sentence-complexity analysis");
		// #268: a failure on one property leaves the other's findings and marks the result
		// incomplete, so nothing is auto-resolved on the strength of it.
		PropertyChecks checks = new PropertyChecks(log, "complexity", targetRef);
		checks.run(PROP_NAME, target.getName(),
				() -> analyzeProperty(builder, targetRef, target, PROP_NAME, target.getName()));
		checks.run(PROP_TEXT, target.getText(),
				() -> analyzeProperty(builder, targetRef, target, PROP_TEXT, target.getText()));
		offerToIgnoreOlderIssues(builder, target);
		// #706: an old issue about several sentences that has the position of today was kept by an
		// earlier run, and stays.
		return LegacyLexicalIssues.withRemovals(checks.finish(builder).build(), target, targetRef,
				LegacyLexicalIssues.COMPLEXITY.and(issue -> !offers(issue, IGNORE_SENTENCE_MSG)
						|| severalSentencesOf(issue).findAny().isEmpty()), checks);
	}

	private void analyzeProperty(AssistantResult.Builder builder, EntityRef targetRef,
			TextEntity target, String propertyName, String text) {
		if (text == null || text.isBlank()) {
			return;
		}
		NLPText nlpText = nlpProcessorFactory.processText(text);
		NLPProcessor<Integer> depthFinder = nlpProcessorFactory.getConstituentTreeDepthFinder();
		// #706: who ignored a text of several sentences ignored each of them.
		Set<String> ignored = issuesOn(target).filter(issue -> issue.isResolved()
				&& propertyName.equals(issue.getAnnotatableEntityPropertyName()))
				.flatMap(this::severalSentencesOf).collect(Collectors.toSet());
		collectComplexSentences(builder, targetRef, propertyName, text, ignored, nlpText,
				depthFinder);
	}

	private void collectComplexSentences(AssistantResult.Builder builder, EntityRef targetRef,
			String propertyName, String source, Set<String> ignored, NLPText node,
			NLPProcessor<Integer> depthFinder) {
		if (node.is(GrammaticalStructureLevel.PARAGRAPH)) {
			for (NLPText sentence : node.getChildren()) {
				collectComplexSentences(builder, targetRef, propertyName, source, ignored, sentence,
						depthFinder);
			}
		} else if (node.is(GrammaticalStructureLevel.SENTENCE)) {
			Integer depth = depthFinder.process(node);
			if (depth != null && depth > COMPLEXITY_DEPTH_THRESHOLD) {
				// #268/#269: never quote a sentence the author didn't write (a parser fragment).
				if (!LexicalEvidence.occurs(source, node.getText())) {
					log.warn("complexity: dropping a sentence on the {} of {}: not in the source text",
							propertyName, targetRef);
					return;
				}
				if (!ignored.contains(node.getText())) {
					emitComplexityIssue(builder, targetRef, propertyName, node);
				}
			}
		}
	}

	private void emitComplexityIssue(AssistantResult.Builder builder, EntityRef targetRef,
			String propertyName, NLPText sentence) {
		String sentenceText = sentence.getText();
		// Sentences can be long; key the finding on a bounded hash of the sentence.
		String issueKey = ASSISTANT_ID + ":" + targetRef.entityType() + ":" + targetRef.entityId()
				+ ":complex-text:" + propertyName + ":" + Integer.toHexString(sentenceText.hashCode());
		List<EvidenceRef> evidence = List.of(EvidenceRef.ofLocator("property=" + propertyName),
				EvidenceRef.ofSnippet(sentenceText));

		Map<String, Object> issueMeta = Map.of(
				"kind", "LEXICAL",
				"annotatableEntityPropertyName", propertyName,
				"mustResolve", Boolean.FALSE,
				"findingType", "complex-text");
		builder.annotationAction(new AnnotationAction(issueKey,
				AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, targetRef, null,
				MessageFormat.format(COMPLEX_TEXT_MSG, sentenceText, propertyName), null, null,
				evidence, issueMeta));

		builder.annotationAction(new AnnotationAction(issueKey + ":ignore",
				AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, null, issueKey,
				IGNORE_SENTENCE_MSG, null, null, evidence, Map.of("kind", "IGNORE")));
	}

	/**
	 * #706: an open issue from 1.x, or from a file, that still offers the old position gets today's,
	 * also when this run doesn't report it. Those have no source. One that a run raised here gets it
	 * when a run reports it again. The applicator skips one that is removed before it gets there.
	 */
	private static void offerToIgnoreOlderIssues(AssistantResult.Builder builder,
			TextEntity target) {
		issuesOn(target).filter(issue -> !issue.isResolved() && offers(issue, OLD_IGNORE_MSG)
				&& !MachineAnnotations.isAssistantSourced(issue))
				.forEach(issue -> builder.annotationAction(new AnnotationAction(
						ASSISTANT_ID + ":older-issue:" + issue.getId() + ":ignore",
						AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, null,
						ASSISTANT_ID + ":older-issue:" + issue.getId(), IGNORE_SENTENCE_MSG, null, null,
						List.of(), Map.of("kind", "IGNORE",
								LegacyLexicalIssues.LEGACY_ANNOTATION_ID, issue.getId()))));
	}

	/** The issues on the entity that this check raised, in any release. */
	private static Stream<LexicalIssue> issuesOn(TextEntity target) {
		return target.getAnnotations().stream().map(Hibernate::unproxy)
				.filter(LexicalIssue.class::isInstance).map(LexicalIssue.class::cast)
				.filter(issue -> issue.getWord() == null && issue.getText() != null
						&& QUOTED_TEXT.matcher(issue.getText()).matches());
	}

	private static boolean offers(LexicalIssue issue, String text) {
		return issue.getPositions().stream().anyMatch(each -> text.equals(each.getText()));
	}

	/** The sentences of the text that the issue quotes, or none when it quotes only one. */
	private Stream<String> severalSentencesOf(LexicalIssue issue) {
		NLPText quoted = nlpProcessorFactory.createNLPText(
				QUOTED_TEXT.matcher(issue.getText()).replaceFirst("$1"));
		return nlpProcessorFactory.getSentencizer().process(quoted).getChildren().stream()
				.map(NLPText::getText);
	}
}
