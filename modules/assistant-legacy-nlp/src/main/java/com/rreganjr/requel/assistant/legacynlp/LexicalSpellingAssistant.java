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
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.rreganjr.nlp.dictionary.DictionaryRepository;
import com.rreganjr.nlp.dictionary.NLPProcessor;
import com.rreganjr.nlp.dictionary.NLPProcessorFactory;
import com.rreganjr.nlp.dictionary.NLPText;
import com.rreganjr.nlp.dictionary.ParseTag;
import com.rreganjr.nlp.dictionary.PartOfSpeech;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.CleanupPolicy;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.EvidenceRef;
import com.rreganjr.requel.assistant.api.RequelAssistant;
import com.rreganjr.requel.assistant.core.context.RedactablePatterns;
import com.rreganjr.requel.project.TextEntity;

/**
 * SPI adapter that reproduces the legacy {@code LexicalAssistant} spelling check
 * as {@link AnnotationAction}s rather than creating annotations directly. It
 * analyses the Name and Text properties of any {@link TextEntity} and, for each
 * word the spell checker rejects, emits a lexical "unknown word" issue plus the
 * same set of resolve-positions the legacy assistant created: add-to-dictionary,
 * ignore, add-to-glossary, add-as-actor, and one change-spelling position per
 * suggested correction. The {@code AssistantResultApplicator} turns these into
 * annotations through the existing command stack.
 *
 * <p>
 * This is the first of the legacy lexical checks ported to the SPI (issue #43,
 * Phase 4.5 Step 4b). Vague-word, glossary-term, and complexity checks follow as
 * additional adapters; together they reach parity with the legacy path.
 */
@ConditionalOnProperty(name = "requel.nlp.enabled", havingValue = "true", matchIfMissing = true)
@Component
public class LexicalSpellingAssistant implements RequelAssistant<TextEntity> {

	private static final Logger log = LoggerFactory.getLogger(LexicalSpellingAssistant.class);

	public static final String ASSISTANT_ID = "legacy-lexical";

	private static final String PROP_NAME = "Name";
	private static final String PROP_TEXT = "Text";

	private static final String UNKNOWN_WORD_MSG =
			"The word \"{0}\" in the {1} is not recognized and may be spelled incorrectly.";
	private static final String IGNORE_WORD_MSG = "Ignore this word.";
	private static final String ADD_TO_DICTIONARY_MSG = "Add \"{0}\" to the dictionary.";
	private static final String SUGGESTED_SPELLING_MSG = "Change the word \"{0}\" to \"{1}\".";
	private static final String ADD_TO_GLOSSARY_MSG = "Add \"{0}\" to the project glossary.";
	private static final String ADD_AS_ACTOR_MSG = "Add \"{0}\" as an actor to the project.";

	private final NLPProcessorFactory nlpProcessorFactory;
	private final DictionaryRepository dictionaryRepository;

	@Autowired
	public LexicalSpellingAssistant(NLPProcessorFactory nlpProcessorFactory,
			DictionaryRepository dictionaryRepository) {
		this.nlpProcessorFactory = nlpProcessorFactory;
		this.dictionaryRepository = dictionaryRepository;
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
	 * Spelling findings become stale when the misspelled word is corrected (or the
	 * property is cleared), so this assistant auto-resolves untouched findings a
	 * re-run no longer reports — reproducing the legacy
	 * {@code removeUnneededLexicalIssues} cleanup. Resolved issues (a human accepted
	 * a position) are preserved.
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
		return "Spelling";
	}

	@Override
	public String description() {
		return "Flags words the spell checker does not recognize.";
	}

	@Override
	public AssistantResult analyze(AssistantContext context, TextEntity target) {
		String entityType = target.getProjectOrDomainEntityInterface().getSimpleName();
		EntityRef targetRef = EntityRef.of(entityType, target.getId());
		AssistantResult.Builder builder = AssistantResult.builder()
				.assistantId(ASSISTANT_ID)
				.runId(context.runId())
				.summary("Lexical spelling analysis");
		// Issue #313: the project's own dictionary is part of the vocabulary for this run. The
		// project ref is nullable on AssistantContext, and a null project means the two
		// installation-wide layers alone.
		Long projectId = context.projectRef() == null ? null : context.projectRef().entityId();
		// Issue #268: the project's glossary and actor names are its own words; read them once.
		ProjectVocabulary vocabulary = ProjectVocabulary.of(target.getProjectOrDomain());
		// #268: a failure on one property leaves the other's findings and marks the result
		// incomplete, so nothing is auto-resolved on the strength of it.
		PropertyChecks checks = new PropertyChecks(log, "spelling", targetRef);
		checks.run(PROP_NAME, target.getName(), () -> analyzeProperty(builder, targetRef,
				entityType, target.getId(), PROP_NAME, target.getName(), projectId, vocabulary));
		checks.run(PROP_TEXT, target.getText(), () -> analyzeProperty(builder, targetRef,
				entityType, target.getId(), PROP_TEXT, target.getText(), projectId, vocabulary));
		return LegacyLexicalIssues.withRemovals(checks.finish(builder).build(), target, targetRef,
				LegacyLexicalIssues.SPELLING, checks);
	}

	private void analyzeProperty(AssistantResult.Builder builder, EntityRef targetRef,
			String entityType, Long entityId, String propertyName, String text, Long projectId,
			ProjectVocabulary vocabulary) {
		if (text == null || text.isBlank()) {
			return;
		}
		NLPText nlpText = nlpProcessorFactory.processText(text);
		NLPProcessor<Boolean> spellChecker = nlpProcessorFactory.getSpellingChecker(projectId);
		NLPProcessor<Collection<NLPText>> similarWordFinder = nlpProcessorFactory
				.getSimilarWordFinder(projectId);
		// #359: the emails, URLs and credentials in the text; their fragments aren't words.
		List<RedactablePatterns.Span> spans = RedactablePatterns.spans(text);
		for (NLPText word : nlpText.getLeaves()) {
			if (word.in(PartOfSpeech.PUNCTUATION, PartOfSpeech.NUMBER, PartOfSpeech.SYMBOL)
					|| word.in(ParseTag.POS, ParseTag.CD)) {
				continue;
			}
			if (Boolean.TRUE.equals(spellChecker.process(word))) {
				continue;
			}
			// Issue #268: project vocabulary, acronyms, CamelCase names, identifiers and
			// hyphenated compounds of known words aren't misspellings; nor (#359) are the pieces of
			// an email address, URL or credential.
			if (SpellingSkips.reason(word.getText(), text, spans, vocabulary,
					part -> isKnownWord(projectId, part)) != null) {
				continue;
			}
			// #268/#269: never report a word the author didn't write (a parser fragment).
			if (!LexicalEvidence.occurs(text, word.getText())) {
				log.warn("spelling: dropping \"{}\" on the {} of {}: not in the source text",
						word.getText(), propertyName, targetRef);
				continue;
			}
			emitSpellingIssue(builder, targetRef, entityType, entityId, propertyName, word,
					similarWordFinder);
		}
	}

	private void emitSpellingIssue(AssistantResult.Builder builder, EntityRef targetRef,
			String entityType, Long entityId, String propertyName, NLPText word,
			NLPProcessor<Collection<NLPText>> similarWordFinder) {
		String wordText = word.getText();
		String issueKey = ASSISTANT_ID + ":" + entityType + ":" + entityId + ":unknown-word:"
				+ propertyName + ":" + wordText;
		List<EvidenceRef> evidence = List.of(EvidenceRef.ofLocator("property=" + propertyName),
				EvidenceRef.ofSnippet(wordText));

		Map<String, Object> issueMeta = Map.of(
				"kind", "LEXICAL",
				"word", wordText,
				"annotatableEntityPropertyName", propertyName,
				"mustResolve", Boolean.FALSE,
				"findingType", "unknown-word");
		builder.annotationAction(new AnnotationAction(issueKey,
				AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, targetRef, null,
				MessageFormat.format(UNKNOWN_WORD_MSG, wordText, propertyName), null, null, evidence,
				issueMeta));

		builder.annotationAction(position(issueKey + ":add-dictionary", issueKey,
				"ADD_WORD_TO_DICTIONARY", MessageFormat.format(ADD_TO_DICTIONARY_MSG, wordText),
				evidence));
		// Issue #320: accepting this records an ignored finding (IgnorePosition).
		builder.annotationAction(position(issueKey + ":ignore", issueKey, "IGNORE", IGNORE_WORD_MSG,
				evidence));
		builder.annotationAction(position(issueKey + ":add-glossary", issueKey,
				"ADD_WORD_TO_GLOSSARY", MessageFormat.format(ADD_TO_GLOSSARY_MSG, wordText),
				evidence));
		builder.annotationAction(position(issueKey + ":add-actor", issueKey, "ADD_ACTOR_TO_PROJECT",
				MessageFormat.format(ADD_AS_ACTOR_MSG, wordText), evidence));

		Collection<NLPText> suggestions = similarWordFinder.process(word);
		if (suggestions != null) {
			for (NLPText suggestion : suggestions) {
				String suggestedWord = suggestion.getText();
				builder.annotationAction(new AnnotationAction(
						issueKey + ":change-spelling:" + suggestedWord,
						AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, null, issueKey,
						MessageFormat.format(SUGGESTED_SPELLING_MSG, wordText, suggestedWord), null,
						null, evidence, Map.of("kind", "CHANGE_SPELLING", "proposedWord",
								suggestedWord)));
			}
		}
	}

	private boolean isKnownWord(Long projectId, String word) {
		try {
			return Boolean.TRUE.equals(dictionaryRepository.isKnownWord(projectId, word));
		} catch (RuntimeException e) {
			log.debug("dictionary lookup of \"{}\" failed: {}", word, e.toString());
			return false;
		}
	}

	private static AnnotationAction position(String actionKey, String parentIssueKey, String kind,
			String text, List<EvidenceRef> evidence) {
		Map<String, Object> metadata = kind == null ? Map.of() : Map.of("kind", kind);
		return new AnnotationAction(actionKey, AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION,
				null, parentIssueKey, text, null, null, evidence, metadata);
	}
}
