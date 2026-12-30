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

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.corpus.CorpusCandidateFinder.Member;

/** Issue #703: names in place of refs in what a consistency review says. */
class ItemNamesTest {

	private final ItemNames names = new ItemNames(List.of(
			new Member(EntityRef.of("Goal", 1395L), "GO-7Q2K9M", "Two-week loans", "x"),
			new Member(EntityRef.of("Story", 7L), "ST-9C2MKD", " US-7 Keep a tool ", "x"),
			new Member(EntityRef.of("UseCase", 3L), "UC-4T8WXA", "Pay $5 (a fine)", "x"),
			new Member(EntityRef.of("Actor", 4L), "AC-1B2C3D", " ", "x"),
			new Member(EntityRef.of("Goal", 12L), "Not saved yet", "x")));

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '~', value = {
			// however the ref is written
			"Goal:GO-7Q2K9M is strict.|Goal \"Two-week loans\" is strict.",
			"The goal GO-7Q2K9M is strict.|The goal \"Two-week loans\" is strict.",
			"Goal #GO-7Q2K9M, GO-7Q2K9M's rule|Goal \"Two-week loans\", \"Two-week loans\"'s rule",
			"go-7q2k9m and 'ST-9C2MKD'|\"Two-week loans\" and \"US-7 Keep a tool\"",
			"UseCase:UC-4T8WXA charges.|Use case \"Pay $5 (a fine)\" charges.",
			"use case UC-4T8WXA charges.|use case \"Pay $5 (a fine)\" charges.",
			// beside the name, it says nothing more
			"Goal \"Two-week loans\" (Goal:GO-7Q2K9M) is strict.|Goal \"Two-week loans\" is strict.",
			"Goal:GO-7Q2K9M \"Two-week loans\" is strict.|Goal \"Two-week loans\" is strict.",
			"GO-7Q2K9M: 'two-week loans' is strict.|\"Two-week loans\" is strict.",
			"The story (ST-9C2MKD) is loose.|The story (\"US-7 Keep a tool\") is loose.",
			"Two clash (GO-7Q2K9M, ST-9C2MKD).|Two clash (\"Two-week loans\", \"US-7 Keep a tool\").",
			// what isn't a ref that was sent stays
			"Goal 1395, story US-7 and step 3.|Goal 1395, story US-7 and step 3.",
			"Live (on-demand) or goal on-demand.|Live (on-demand) or goal on-demand.",
			"GO-ZZZZZZ (GO-ZZZZZZ) and AC-1B2C3D|GO-ZZZZZZ (GO-ZZZZZZ) and AC-1B2C3D",
			"XGO-7Q2K9M and GO-7Q2K9MX|XGO-7Q2K9M and GO-7Q2K9MX",
			// a member without a key goes by the form that was sent
			"Goal:12, Goal:123 and Goal 12.|Goal \"Not saved yet\", Goal:123 and Goal 12.",
	})
	void namesTheItem(String text, String expected) {
		assertThat(names.in(text)).isEqualTo(expected);
	}

	@Test
	void leavesNothingAsItIs() {
		assertThat(names.in(null)).isNull();
		assertThat(names.in("")).isEmpty();
	}
}
