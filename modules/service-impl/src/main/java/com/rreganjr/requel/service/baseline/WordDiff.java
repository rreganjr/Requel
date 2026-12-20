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

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.rreganjr.requel.service.api.dto.BaselineDiffDto.TextSegmentDto;

/**
 * #500: a word-level diff of two texts, as runs of words that are the same on both sides
 * ({@code EQUAL}) or only on one ({@code ADDED}, {@code REMOVED}). Words are split on whitespace and
 * joined with single spaces, so a change to spacing alone is not a change.
 *
 * <p>
 * A longest-common-subsequence diff after trimming the common start and end. When what is left is
 * longer than {@link #MAX_TOKENS} words on either side, it is reported as one removed and one
 * added run rather than compared word by word.
 */
public final class WordDiff {

	public static final String EQUAL = "EQUAL";
	public static final String ADDED = "ADDED";
	public static final String REMOVED = "REMOVED";

	static final int MAX_TOKENS = 2000;

	private static final Pattern WORD = Pattern.compile("\\S+");

	private WordDiff() {
	}

	/** @return true when the texts have the same words, ignoring spacing. */
	public static boolean sameWords(String before, String after) {
		return tokens(before).equals(tokens(after));
	}

	public static List<TextSegmentDto> diff(String before, String after) {
		List<String> a = tokens(before);
		List<String> b = tokens(after);
		int start = 0;
		while (start < a.size() && start < b.size() && a.get(start).equals(b.get(start))) {
			start++;
		}
		int endA = a.size();
		int endB = b.size();
		while (endA > start && endB > start && a.get(endA - 1).equals(b.get(endB - 1))) {
			endA--;
			endB--;
		}
		List<String[]> ops = new ArrayList<>();
		for (int i = 0; i < start; i++) {
			ops.add(new String[] { EQUAL, a.get(i) });
		}
		List<String> midA = a.subList(start, endA);
		List<String> midB = b.subList(start, endB);
		if (midA.size() > MAX_TOKENS || midB.size() > MAX_TOKENS) {
			midA.forEach(t -> ops.add(new String[] { REMOVED, t }));
			midB.forEach(t -> ops.add(new String[] { ADDED, t }));
		} else {
			lcs(midA, midB, ops);
		}
		for (int i = endA; i < a.size(); i++) {
			ops.add(new String[] { EQUAL, a.get(i) });
		}
		return merge(ops);
	}

	private static void lcs(List<String> a, List<String> b, List<String[]> ops) {
		int n = a.size();
		int m = b.size();
		int[][] len = new int[n + 1][m + 1];
		for (int i = n - 1; i >= 0; i--) {
			for (int j = m - 1; j >= 0; j--) {
				len[i][j] = a.get(i).equals(b.get(j)) ? len[i + 1][j + 1] + 1
						: Math.max(len[i + 1][j], len[i][j + 1]);
			}
		}
		int i = 0;
		int j = 0;
		while (i < n && j < m) {
			if (a.get(i).equals(b.get(j))) {
				ops.add(new String[] { EQUAL, a.get(i) });
				i++;
				j++;
			} else if (len[i + 1][j] >= len[i][j + 1]) {
				ops.add(new String[] { REMOVED, a.get(i) });
				i++;
			} else {
				ops.add(new String[] { ADDED, b.get(j) });
				j++;
			}
		}
		for (; i < n; i++) {
			ops.add(new String[] { REMOVED, a.get(i) });
		}
		for (; j < m; j++) {
			ops.add(new String[] { ADDED, b.get(j) });
		}
	}

	/** Join adjacent words with the same op; removed runs come before added ones. */
	private static List<TextSegmentDto> merge(List<String[]> ops) {
		List<TextSegmentDto> segments = new ArrayList<>();
		StringBuilder removed = new StringBuilder();
		StringBuilder added = new StringBuilder();
		StringBuilder equal = new StringBuilder();
		for (String[] op : ops) {
			if (EQUAL.equals(op[0])) {
				flush(segments, REMOVED, removed);
				flush(segments, ADDED, added);
				append(equal, op[1]);
			} else {
				flush(segments, EQUAL, equal);
				append(REMOVED.equals(op[0]) ? removed : added, op[1]);
			}
		}
		flush(segments, REMOVED, removed);
		flush(segments, ADDED, added);
		flush(segments, EQUAL, equal);
		return segments;
	}

	private static void append(StringBuilder run, String token) {
		if (run.length() > 0) {
			run.append(' ');
		}
		run.append(token);
	}

	private static void flush(List<TextSegmentDto> segments, String op, StringBuilder run) {
		if (run.length() > 0) {
			segments.add(new TextSegmentDto(op, run.toString()));
			run.setLength(0);
		}
	}

	static List<String> tokens(String text) {
		List<String> tokens = new ArrayList<>();
		if (text == null) {
			return tokens;
		}
		Matcher m = WORD.matcher(text);
		while (m.find()) {
			tokens.add(m.group());
		}
		return tokens;
	}
}
