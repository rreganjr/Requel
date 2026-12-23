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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/**
 * #542: the shape of entity keys, their prefixes, and how typed-in text is read as a key.
 */
class EntityKeysTest {

	@AfterEach
	void tearDown() {
		EntityKeys.clearForcedForTesting();
	}

	@Test
	void aKeyIsTwoLettersAHyphenAndSixCrockfordCharacters() {
		Set<String> seen = new HashSet<>();
		for (int i = 0; i < 1000; i++) {
			String key = EntityKeys.next("GO");
			assertThat(key).matches("GO-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{6}");
			seen.add(key);
		}
		assertThat(seen).hasSizeGreaterThan(990);
	}

	@Test
	void eachTypeHasItsPrefix() {
		assertThat(EntityKeys.prefixFor(mock(Goal.class))).isEqualTo("GO");
		assertThat(EntityKeys.prefixFor(mock(Story.class))).isEqualTo("ST");
		assertThat(EntityKeys.prefixFor(mock(Actor.class))).isEqualTo("AC");
		assertThat(EntityKeys.prefixFor(mock(UseCase.class))).isEqualTo("UC");
		assertThat(EntityKeys.prefixFor(mock(Scenario.class))).isEqualTo("SC");
		assertThat(EntityKeys.prefixFor(mock(Step.class))).isEqualTo("SP");
		assertThat(EntityKeys.prefixFor(mock(GlossaryTerm.class))).isEqualTo("GT");
		assertThat(EntityKeys.prefixFor(mock(SolutionElement.class))).isEqualTo("SE"); // #582
		assertThat(EntityKeys.prefixFor(mock(ModelRelationship.class))).isEqualTo("RL"); // #583
		assertThat(EntityKeys.prefixFor(mock(Stakeholder.class))).isEqualTo("SH"); // #648
		assertThat(EntityKeys.prefixFor(mock(ReportGenerator.class))).isEqualTo("RP"); // #648
		assertThatThrownBy(() -> EntityKeys.prefixFor("x"))
				.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> EntityKeys.next("XX")).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void typedTextIsReadAsAKeyIgnoringCaseAndLookAlikes() {
		assertThat(EntityKeys.normalize("GO-7Q2K9M")).contains("GO-7Q2K9M");
		assertThat(EntityKeys.normalize(" go-7q2k9m ")).contains("GO-7Q2K9M");
		assertThat(EntityKeys.normalize("sc-4hxota")).contains("SC-4HX0TA");
		assertThat(EntityKeys.normalize("SP-I1L000")).contains("SP-111000");
	}

	@Test
	void textThatIsNotAKeyIsNotReadAsOne() {
		assertThat(EntityKeys.normalize(null)).isEmpty();
		assertThat(EntityKeys.normalize("Login")).isEmpty();
		assertThat(EntityKeys.normalize("XX-7Q2K9M")).isEmpty();
		assertThat(EntityKeys.normalize("GO-7Q2K9")).isEmpty();
		assertThat(EntityKeys.normalize("GO-7Q2K9MM")).isEmpty();
		assertThat(EntityKeys.normalize("GO-7Q2KUM")).isEmpty();
		assertThat(EntityKeys.normalize("GO 7Q2K9M")).isEmpty();
	}

	@Test
	void aKeyNamesItsType() {
		assertThat(EntityKeys.typeOf("GO-7Q2K9M")).isEqualTo("Goal");
		assertThat(EntityKeys.typeOf("UC-7Q2K9M")).isEqualTo("UseCase");
		assertThat(EntityKeys.typeOf("SP-7Q2K9M")).isEqualTo("Step");
		assertThat(EntityKeys.typeOf("GT-7Q2K9M")).isEqualTo("GlossaryTerm");
		assertThat(EntityKeys.typeOf("SE-7Q2K9M")).isEqualTo("SolutionElement");
		assertThat(EntityKeys.typeOf("RL-7Q2K9M")).isEqualTo("ModelRelationship");
		assertThat(EntityKeys.typeOf("SH-7Q2K9M")).isEqualTo("Stakeholder");
		assertThat(EntityKeys.typeOf("RP-7Q2K9M")).isEqualTo("ReportGenerator");
		assertThatThrownBy(() -> EntityKeys.typeOf("XX-7Q2K9M"))
				.isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void anImportedKeyMustBeCanonicalAndMatchItsEntity() {
		Goal goal = mock(Goal.class);
		assertThat(EntityKeys.isValidFor("GO-7Q2K9M", goal)).isTrue();
		assertThat(EntityKeys.isValidFor("go-7q2k9m", goal)).isFalse();
		assertThat(EntityKeys.isValidFor("ST-7Q2K9M", goal)).isFalse();
		assertThat(EntityKeys.isValidFor("GO-7Q2K9", goal)).isFalse();
		assertThat(EntityKeys.isValidFor(null, goal)).isFalse();
	}

	/** #648: digits only is an id; everything else has to be a key. */
	@Test
	void digitsAloneAreAnId() {
		assertThat(EntityKeys.idOf("123")).contains(123L);
		assertThat(EntityKeys.idOf(" 7 ")).contains(7L);
		assertThat(EntityKeys.idOf("GO-123456")).isEmpty();
		assertThat(EntityKeys.idOf("-1")).isEmpty();
		assertThat(EntityKeys.idOf("12a")).isEmpty();
		assertThat(EntityKeys.idOf("")).isEmpty();
		assertThat(EntityKeys.idOf(null)).isEmpty();
		assertThat(EntityKeys.idOf("9999999999999999999999")).as("too long for an id").isEmpty();
	}

	@Test
	void testsCanForceTheNextKeys() {
		EntityKeys.forceNextForTesting("GO-AAAAAA", "GO-BBBBBB");
		assertThat(EntityKeys.next("GO")).isEqualTo("GO-AAAAAA");
		assertThat(EntityKeys.next("ST")).isEqualTo("GO-BBBBBB");
		assertThat(EntityKeys.next("GO")).startsWith("GO-").isNotEqualTo("GO-AAAAAA");
	}
}
