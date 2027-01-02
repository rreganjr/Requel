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

import static com.rreganjr.requel.assistant.core.CommandBackedAssistantResultApplicator.LEGACY_ANNOTATION_ID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

import com.rreganjr.nlp.dictionary.GrammaticalStructureLevel;
import com.rreganjr.nlp.dictionary.NLPProcessor;
import com.rreganjr.nlp.dictionary.NLPProcessorFactory;
import com.rreganjr.nlp.dictionary.NLPText;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.impl.LexicalIssue;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.project.TextEntity;

class LexicalComplexityAssistantTest {

	private static final String WRITTEN =
			"The operator rotates the key while the stream that the panel feeds is live.";

	private final NLPProcessorFactory nlpProcessorFactory = mock(NLPProcessorFactory.class);
	private final LexicalComplexityAssistant assistant = new LexicalComplexityAssistant(
			nlpProcessorFactory);

	@Test
	void declaresIdentityAndTargetType() {
		assertThat(assistant.assistantId()).isEqualTo("legacy-lexical-complexity");
		assertThat(assistant.targetType()).isEqualTo(TextEntity.class);
	}

	/** #268/#269: a complex sentence is quoted only if the author wrote it. */
	@Test
	void aComplexSentenceIsReportedOnlyIfItIsInTheSourceText() {
		String written = "The operator rotates the key while the stream that the panel feeds is live.";
		AssistantResult found = analyzeOneComplexSentence(written, written);
		assertThat(found.annotationActions()).hasSize(2);
		assertThat(found.annotationActions()).filteredOn(
				a -> a.actionType() == AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE)
				.singleElement().satisfies(
						a -> assertThat(a.metadata()).containsEntry("mustResolve", Boolean.FALSE));
		assertThat(analyzeOneComplexSentence(written, "le, not a person that the panel feeds")
				.annotationActions()).isEmpty();
	}

	/** #706: the issue is about a sentence. It offered "Ignore this word.", as the word checks do. */
	@Test
	void theIssueOffersToIgnoreTheSentence() {
		assertThat(analyzeOneComplexSentence(WRITTEN, WRITTEN).annotationActions()).filteredOn(
				a -> a.actionType() == AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION)
				.singleElement().satisfies(a -> {
					assertThat(a.text()).isEqualTo("Ignore this sentence.");
					assertThat(a.metadata()).containsEntry("kind", "IGNORE");
				});
	}

	/** A paragraph is checked sentence by sentence; only the deep one is reported. */
	@Test
	void eachSentenceOfAParagraphIsCheckedOnItsOwn() {
		String text = "The host starts. The operator rotates the key while the stream that the panel feeds is live.";
		@SuppressWarnings("unchecked")
		NLPProcessor<Integer> depthFinder = mock(NLPProcessor.class);
		NLPText paragraph = mock(NLPText.class);
		NLPText shallow = mock(NLPText.class);
		NLPText deep = mock(NLPText.class);
		when(nlpProcessorFactory.processText(text)).thenReturn(paragraph);
		when(nlpProcessorFactory.getConstituentTreeDepthFinder()).thenReturn(depthFinder);
		when(paragraph.is(GrammaticalStructureLevel.PARAGRAPH)).thenReturn(true);
		when(paragraph.getChildren()).thenReturn(java.util.List.of(shallow, deep));
		for (NLPText sentence : java.util.List.of(shallow, deep)) {
			when(sentence.is(GrammaticalStructureLevel.PARAGRAPH)).thenReturn(false);
			when(sentence.is(GrammaticalStructureLevel.SENTENCE)).thenReturn(true);
		}
		when(shallow.getText()).thenReturn("The host starts.");
		when(deep.getText()).thenReturn(
				"The operator rotates the key while the stream that the panel feeds is live.");
		when(depthFinder.process(shallow)).thenReturn(3);
		when(depthFinder.process(deep)).thenReturn(99);

		AssistantResult result = assistant.analyze(context(), textEntity("", text));

		assertThat(result.annotationActions()).filteredOn(
				a -> a.actionType() == AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE)
				.singleElement().satisfies(a -> assertThat(a.text()).contains("rotates the key"));
	}

	/**
	 * #706: an open issue from before gets today's position, also when this run reports something
	 * else, and whether 1.x or a run raised it. One that has it is not asked for again, and stays if it
	 * quotes several sentences. One that another check raised is left alone.
	 */
	@Test
	void anOlderIssueIsOfferedTheNewPosition() {
		TextEntity goal = textEntity("", WRITTEN);
		LexicalIssue wholeText = issue(7L, "Text", "Members wait. " + WRITTEN, "Ignore this word.");
		LexicalIssue hasIt = issue(8L, "Text", "It was edited. They left.", "Ignore this sentence.");
		LexicalIssue restored = issue(13L, "Text", "It was restored.", "Ignore this sentence.");
		LexicalIssue ofARun = issue(14L, "Text", "It was reported.", "Ignore this word.");
		when(ofARun.getSource()).thenReturn("ASSISTANT:legacy-lexical-complexity");
		LexicalIssue resolved = issue(9L, "Name", "It was ignored.", "Ignore this word.");
		when(resolved.isResolved()).thenReturn(true);
		LexicalIssue ofAWord = issue(10L, "Text", WRITTEN, "Ignore this word.");
		when(ofAWord.getWord()).thenReturn("panel");
		LexicalIssue ofAnotherCheck = issue(11L, "Text", WRITTEN, "Ignore this word.");
		when(ofAnotherCheck.getText()).thenReturn("The word \"panel\" in the Text is vague.");
		LexicalIssue withoutText = issue(12L, "Text", WRITTEN, "Ignore this word.");
		when(withoutText.getText()).thenReturn(null);
		doReturn(new LinkedHashSet<>(List.of(wholeText, hasIt, resolved, ofAWord, ofAnotherCheck,
				withoutText, restored, ofARun, mock(Issue.class)))).when(goal).getAnnotations();

		AssistantResult result = analyze(goal, WRITTEN, WRITTEN);

		assertThat(issueTexts(result)).singleElement().asString().contains("\"" + WRITTEN + "\"");
		assertThat(result.annotationActions()).filteredOn(a -> a.actionType()
				== AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION
				&& a.metadata().containsKey(LEGACY_ANNOTATION_ID)).allSatisfy(a -> {
					assertThat(a.text()).isEqualTo("Ignore this sentence.");
					assertThat(a.metadata()).containsEntry("kind", "IGNORE");
				}).extracting(a -> a.metadata().get(LEGACY_ANNOTATION_ID))
				.containsExactlyInAnyOrder(7L, 14L);
		assertThat(result.annotationActions()).filteredOn(a -> a.actionType()
				== AnnotationAction.ActionType.REMOVE_ANNOTATION_FROM_ANNOTATABLE)
				.extracting(a -> a.metadata().get(LEGACY_ANNOTATION_ID))
				.as("the one about several sentences stays once it has the position of today")
				.doesNotContain(8L, 14L).contains(7L, 13L);
	}

	/** #706: who ignored a text of several sentences ignored each, in that property, as a whole. */
	@Test
	void aSentenceOfAnIgnoredTextIsNotReported() {
		assertThat(reportedBeside("Text", true, "Members wait. " + WRITTEN)).isEmpty();

		assertThat(reportedBeside("Text", false, "Members wait. " + WRITTEN)).as("open").hasSize(1);
		assertThat(reportedBeside("Name", true, "Members wait. " + WRITTEN)).as("of the name")
				.hasSize(1);
		assertThat(reportedBeside("Text", true, "Members wait. They said: " + WRITTEN))
				.as("only a part of a sentence").hasSize(1);
		assertThat(reportedBeside("Text", true, "Members wait. They leave.")).as("another text")
				.hasSize(1);
	}

	/** The issues that are reported for a goal with an issue from before that quotes the text. */
	private List<String> reportedBeside(String property, boolean resolved, String quoted) {
		TextEntity goal = textEntity("", WRITTEN);
		LexicalIssue before = issue(7L, property, quoted, "Ignore this word.");
		when(before.isResolved()).thenReturn(resolved);
		doReturn(Set.of(before)).when(goal).getAnnotations();
		return issueTexts(analyze(goal, WRITTEN, WRITTEN));
	}

	private static List<String> issueTexts(AssistantResult result) {
		return result.annotationActions().stream().filter(a -> a.actionType()
				== AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE).map(AnnotationAction::text)
				.toList();
	}

	private static LexicalIssue issue(Long id, String property, String quoted, String offered) {
		Position position = mock(Position.class);
		when(position.getText()).thenReturn(offered);
		LexicalIssue issue = mock(LexicalIssue.class);
		when(issue.getId()).thenReturn(id);
		when(issue.getAnnotatableEntityPropertyName()).thenReturn(property);
		when(issue.getText()).thenReturn("The text \"" + quoted + "\" in the " + property
				+ " is complex and may be hard to understand.");
		when(issue.getPositions()).thenReturn(Set.of(position));
		return issue;
	}

	/** Splits at a full stop and a space. */
	private void stubTheSentencizer() {
		when(nlpProcessorFactory.createNLPText(anyString())).thenAnswer(call -> {
			List<NLPText> sentences = Stream.of(call.<String>getArgument(0).split("(?<=\\.) "))
					.map(sentence -> {
						NLPText each = mock(NLPText.class);
						when(each.getText()).thenReturn(sentence);
						return each;
					}).toList();
			NLPText text = mock(NLPText.class);
			when(text.getChildren()).thenReturn(sentences.size() > 1 ? sentences : List.of());
			return text;
		});
		when(nlpProcessorFactory.getSentencizer()).thenReturn(text -> text);
	}

	private AssistantResult analyzeOneComplexSentence(String text, String sentenceText) {
		return analyze(textEntity("", text), text, sentenceText);
	}

	private AssistantResult analyze(TextEntity entity, String text, String sentenceText) {
		stubTheSentencizer();
		@SuppressWarnings("unchecked")
		NLPProcessor<Integer> depthFinder = mock(NLPProcessor.class);
		NLPText sentence = mock(NLPText.class);
		when(nlpProcessorFactory.processText(text)).thenReturn(sentence);
		when(nlpProcessorFactory.getConstituentTreeDepthFinder()).thenReturn(depthFinder);
		when(sentence.is(GrammaticalStructureLevel.PARAGRAPH)).thenReturn(false);
		when(sentence.is(GrammaticalStructureLevel.SENTENCE)).thenReturn(true);
		when(sentence.getText()).thenReturn(sentenceText);
		when(depthFinder.process(sentence)).thenReturn(99);
		return assistant.analyze(context(), entity);
	}

	@Test
	void blankTextProducesNoActions() {
		AssistantResult result = assistant.analyze(context(), textEntity("", ""));
		assertThat(result.annotationActions()).isEmpty();
	}

	private static AssistantContext context() {
		return new AssistantContext(UUID.randomUUID(), new UserRef(3L, "ron"),
				new UserRef(11L, "assistant"), EntityRef.of("Project", 7L), Locale.US,
				Clock.systemUTC(), Map.of());
	}

	private static TextEntity textEntity(String name, String text) {
		TextEntity entity = mock(TextEntity.class);
		Class<?> entityInterface = TextEntity.class;
		doReturn(entityInterface).when(entity).getProjectOrDomainEntityInterface();
		when(entity.getId()).thenReturn(1L);
		when(entity.getName()).thenReturn(name);
		when(entity.getText()).thenReturn(text);
		return entity;
	}
}
