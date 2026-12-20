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
package com.rreganjr.requel.service.baseline;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.service.api.dto.BaselineDiffDto.TextSegmentDto;

/** #500: the word diff. */
class WordDiffTest {

	private static List<String> ops(String before, String after) {
		return WordDiff.diff(before, after).stream().map(s -> s.op() + ":" + s.text()).toList();
	}

	@Test
	void identicalTextIsOneEqualRun() {
		assertThat(ops("the quick fox", "the  quick\nfox")).containsExactly("EQUAL:the quick fox");
		assertThat(WordDiff.sameWords("the quick fox", " the quick   fox ")).isTrue();
	}

	@Test
	void insertion() {
		assertThat(ops("the fox", "the quick fox")).containsExactly("EQUAL:the", "ADDED:quick",
				"EQUAL:fox");
	}

	@Test
	void deletion() {
		assertThat(ops("the quick brown fox", "the fox")).containsExactly("EQUAL:the",
				"REMOVED:quick brown", "EQUAL:fox");
	}

	@Test
	void replacementListsTheRemovedWordsBeforeTheAddedOnes() {
		assertThat(ops("cut returns by ten percent", "cut returns by twenty percent"))
				.containsExactly("EQUAL:cut returns by", "REMOVED:ten", "ADDED:twenty",
						"EQUAL:percent");
	}

	@Test
	void emptyAndNullSides() {
		assertThat(ops(null, "new text")).containsExactly("ADDED:new text");
		assertThat(ops("old text", "")).containsExactly("REMOVED:old text");
		assertThat(WordDiff.diff(null, null)).isEmpty();
	}

	@Test
	void pastTheTokenCapTheMiddleIsOneRemovedAndOneAddedRun() {
		StringBuilder before = new StringBuilder("start");
		StringBuilder after = new StringBuilder("start");
		for (int i = 0; i <= WordDiff.MAX_TOKENS; i++) {
			before.append(" a").append(i);
			after.append(" b").append(i);
		}
		before.append(" end");
		after.append(" end");
		List<TextSegmentDto> diff = WordDiff.diff(before.toString(), after.toString());
		assertThat(diff).extracting(TextSegmentDto::op).containsExactly("EQUAL", "REMOVED",
				"ADDED", "EQUAL");
		assertThat(diff.get(1).text()).startsWith("a0 a1").endsWith("a" + WordDiff.MAX_TOKENS);
	}
}
