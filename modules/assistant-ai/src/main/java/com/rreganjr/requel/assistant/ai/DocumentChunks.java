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

/**
 * #503: splits a document into pieces of at most a given length for extraction. A document
 * that fits is one piece. A longer one is cut at Markdown headings, and the sections are packed
 * into pieces; a section longer than a piece is cut at blank lines, then at line ends, then
 * anywhere.
 */
final class DocumentChunks {

	private DocumentChunks() {
	}

	static List<String> split(String text, int maxChars) {
		if (text == null || text.isBlank()) {
			return List.of("");
		}
		if (text.length() <= maxChars) {
			return List.of(text);
		}
		List<String> pieces = new ArrayList<>();
		for (String section : sections(text)) {
			pieces.addAll(cut(section, maxChars));
		}
		return pack(pieces, maxChars);
	}

	/** The text cut before each Markdown heading line ({@code #} to {@code ######}). */
	static List<String> sections(String text) {
		List<String> sections = new ArrayList<>();
		StringBuilder current = new StringBuilder();
		boolean fenced = false;
		for (String line : text.split("(?<=\n)")) {
			if (line.stripLeading().startsWith("```")) {
				fenced = !fenced;
			}
			if (!fenced && line.matches("#{1,6}\\s.*(\\r?\\n)?") && current.length() > 0) {
				sections.add(current.toString());
				current.setLength(0);
			}
			current.append(line);
		}
		if (current.length() > 0) {
			sections.add(current.toString());
		}
		return sections;
	}

	/** A section as pieces of at most {@code maxChars}. */
	private static List<String> cut(String section, int maxChars) {
		if (section.length() <= maxChars) {
			return List.of(section);
		}
		for (String separator : new String[] { "\n\n", "\n", " " }) {
			List<String> parts = splitKeeping(section, separator);
			if (parts.size() > 1 && parts.stream().allMatch(p -> p.length() <= maxChars)) {
				return pack(parts, maxChars);
			}
			if (parts.size() > 1) {
				List<String> out = new ArrayList<>();
				for (String part : parts) {
					out.addAll(cut(part, maxChars));
				}
				return pack(out, maxChars);
			}
		}
		List<String> hard = new ArrayList<>();
		for (int i = 0; i < section.length(); i += maxChars) {
			hard.add(section.substring(i, Math.min(section.length(), i + maxChars)));
		}
		return hard;
	}

	/** {@code text} split after each {@code separator}, which stays with the part before it. */
	private static List<String> splitKeeping(String text, String separator) {
		List<String> parts = new ArrayList<>();
		int from = 0;
		int at;
		while ((at = text.indexOf(separator, from)) >= 0) {
			parts.add(text.substring(from, at + separator.length()));
			from = at + separator.length();
		}
		if (from < text.length()) {
			parts.add(text.substring(from));
		}
		return parts;
	}

	/** Consecutive pieces joined while they fit. */
	private static List<String> pack(List<String> pieces, int maxChars) {
		List<String> packed = new ArrayList<>();
		StringBuilder current = new StringBuilder();
		for (String piece : pieces) {
			if (current.length() > 0 && current.length() + piece.length() > maxChars) {
				packed.add(current.toString());
				current.setLength(0);
			}
			current.append(piece);
		}
		if (current.length() > 0) {
			packed.add(current.toString());
		}
		return packed;
	}
}
