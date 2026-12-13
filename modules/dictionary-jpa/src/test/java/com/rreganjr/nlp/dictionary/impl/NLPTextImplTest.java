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
package com.rreganjr.nlp.dictionary.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.rreganjr.nlp.dictionary.GrammaticalRelation;
import com.rreganjr.nlp.dictionary.GrammaticalRelationType;
import com.rreganjr.nlp.dictionary.GrammaticalStructureLevel;
import com.rreganjr.nlp.dictionary.NLPText;
import com.rreganjr.nlp.dictionary.ParseTag;
import com.rreganjr.nlp.dictionary.PartOfSpeech;
import com.rreganjr.nlp.dictionary.SenseRelationInfo;

/** Issue #565: the parse tree the NLP assistants read. */
class NLPTextImplTest {

    /** "Users approve orders": a sentence, a noun phrase, and three words. */
    private final NLPTextImpl sentence = new NLPTextImpl("Users approve orders",
            GrammaticalStructureLevel.SENTENCE);
    private final NLPTextImpl phrase = new NLPTextImpl(sentence, ParseTag.NP);
    private final NLPTextImpl users = new NLPTextImpl(phrase, 0, "Users", ParseTag.NN);
    private final NLPTextImpl approve = new NLPTextImpl(sentence, 1, "approve", ParseTag.VB);
    private final NLPTextImpl orders = new NLPTextImpl(sentence, 2, "orders", ParseTag.NN);

    @Test
    void aWordKnowsItsAncestors() {
        assertThat(users.getAncestors()).containsExactly(phrase, sentence);
        assertThat(users.isDescendentOf(sentence)).isTrue();
        assertThat(sentence.isDescendentOf(users)).isFalse();
        assertThat(phrase.is(GrammaticalStructureLevel.PHRASE)).isTrue();
        assertThat(users.getPartOfSpeech()).isEqualTo(PartOfSpeech.NOUN);
        assertThat(new NLPTextImpl().is(GrammaticalStructureLevel.BAGOFWORDS)).isTrue();
        assertThat(new NLPTextImpl(sentence, "a clause", GrammaticalStructureLevel.CLAUSE)
                .getParent()).isSameAs(sentence);
    }

    @Test
    void appendingTextMakesANewNodeOverBoth() {
        NLPTextImpl first = new NLPTextImpl("first", PartOfSpeech.NOUN);
        NLPTextImpl second = new NLPTextImpl("second", PartOfSpeech.NOUN);

        NLPText both = first.appendText(second);

        assertThat(both.getChildren()).hasSize(2).startsWith(first);
        assertThat(first.getParent()).isSameAs(both);
        assertThat(both.getChildren().get(1).getText()).isEqualTo("second");
        assertThat(first.appendText((List<NLPText>) null).getChildren()).containsExactly(first);
    }

    @Test
    void governorAndDependentRelationsAreFoundByTypeAndEnd() {
        GrammaticalRelation subject = new Relation(GrammaticalRelationType.NOMINAL_SUBJECT,
                approve, users);
        approve.addGovernorOf(subject);
        users.addDependentOf(subject);

        // A nominal subject is a subject, and an argument further up.
        assertThat(approve.getGovernorOfType(GrammaticalRelationType.SUBJECT))
                .containsExactly(subject);
        assertThat(approve.isGovernorOf(GrammaticalRelationType.SUBJECT, users)).isTrue();
        assertThat(approve.isGovernorOf(GrammaticalRelationType.SUBJECT, orders)).isFalse();
        assertThat(approve.isGovernorOf(GrammaticalRelationType.AUXILIARY, users)).isFalse();
        assertThat(users.isDependentOf(GrammaticalRelationType.SUBJECT, approve)).isTrue();
        assertThat(users.isDependentOf(GrammaticalRelationType.SUBJECT, orders)).isFalse();
        assertThat(users.getDependentOfType(GrammaticalRelationType.AUXILIARY)).isEmpty();
    }

    /** #565: a sentence has lexical errors if any word has; it used to read only the first. */
    @Test
    void aSentenceHasLexicalErrorsWhenAnyWordHas() {
        NLPTextImpl clause = new NLPTextImpl("Users aprove orders",
                GrammaticalStructureLevel.SENTENCE);
        NLPTextImpl first = new NLPTextImpl(clause, 0, "Users", ParseTag.NN);
        NLPTextImpl misspelled = new NLPTextImpl(clause, 1, "aprove", ParseTag.VB);
        clause.addChild(first);
        clause.addChild(misspelled);
        assertThat(clause.hasLexicalErrors()).isFalse();

        misspelled.setLexicalErrors(true);

        assertThat(misspelled.hasLexicalErrors()).isTrue();
        assertThat(clause.hasLexicalErrors()).isTrue();
        assertThat(new NLPTextImpl("empty", GrammaticalStructureLevel.SENTENCE)
                .hasLexicalErrors()).isFalse();
    }

    /** #565: the setter assigned the field to itself, so the relation info was always null. */
    @Test
    void aWordKeepsItsSenseRelationInfo() {
        Set<SenseRelationInfo> info = Set.of(mock(SenseRelationInfo.class));

        approve.setDictionaryWordSenseRelationInfo(info);

        assertThat(approve.getDictionaryWordSenseRelationInfo()).isSameAs(info);
    }

    @Test
    void wordsCompareByPartOfSpeechThenTextAndAreEqualOnLevelPartTextAndIndex() {
        NLPTextImpl noun = new NLPTextImpl("order", PartOfSpeech.NOUN);
        NLPTextImpl verb = new NLPTextImpl("order", PartOfSpeech.VERB);
        NLPTextImpl otherNoun = new NLPTextImpl("invoice", PartOfSpeech.NOUN);

        assertThat(noun.compareTo(verb)).isEqualTo(
                PartOfSpeech.NOUN.compareTo(PartOfSpeech.VERB));
        assertThat(noun.compareTo(otherNoun)).isPositive();
        assertThat(noun).isEqualTo(noun).isEqualTo(new NLPTextImpl("order", PartOfSpeech.NOUN))
                .isNotEqualTo(null).isNotEqualTo("order").isNotEqualTo(verb)
                .isNotEqualTo(otherNoun)
                .isNotEqualTo(new NLPTextImpl("order", GrammaticalStructureLevel.PHRASE));
        assertThat(noun.hashCode()).isEqualTo(new NLPTextImpl("order", PartOfSpeech.NOUN)
                .hashCode());
        assertThat(new NLPTextImpl(null, 0, "order", ParseTag.NN))
                .isNotEqualTo(new NLPTextImpl(null, 1, "order", ParseTag.NN));
        assertThat(new NLPTextImpl((String) null, PartOfSpeech.NOUN))
                .isEqualTo(new NLPTextImpl((String) null, PartOfSpeech.NOUN))
                .isNotEqualTo(noun);
        assertThat(noun.clone()).isEqualTo(noun).isNotSameAs(noun);
    }

    private record Relation(GrammaticalRelationType type, NLPText governor, NLPText dependent)
            implements GrammaticalRelation {
        @Override
        public GrammaticalRelationType getType() {
            return type;
        }

        @Override
        public NLPText getGovernor() {
            return governor;
        }

        @Override
        public NLPText getDependent() {
            return dependent;
        }

        @Override
        public int compareTo(GrammaticalRelation o) {
            return toString().compareTo(String.valueOf(o));
        }
    }
}
