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

import java.util.Collection;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.rreganjr.requel.assistant.core.corpus.CorpusCandidateFinder.Member;
import com.rreganjr.requel.assistant.core.corpus.CorpusPackBuilder;

/**
 * Issue #703: puts an item's name where a model wrote its ref. The model gets each item with a ref
 * such as {@code Goal:GO-7Q2K9M}, to say which ones a finding is about, and is told to use names in
 * what people read. One that writes "Goal GO-7Q2K9M" anyway leaves the reader to look it up.
 *
 * <p>Only a ref that was sent is replaced, so a number the document itself uses ("US-7", "Step 3")
 * stays as it is.
 */
final class ItemNames {

	private static final String TYPE = "Goal|Story|Actor|Use ?Case|Scenario|Step|Glossary ?Term|Term";
	private static final String KEY = "[A-Z]{2}-[0-9A-Z]{6}";

	/** A ref in parentheses, which usually follows the name it stands for. */
	private static final Pattern ASIDE = Pattern.compile("(?i)\\s*\\(\\s*(?:(" + TYPE
			+ ")(?:\\s*[:#]\\s*|\\s+))?(" + KEY + ")\\s*\\)");

	/** A ref anywhere else: its type if there is one, and the key, with or without quotes. */
	private static final Pattern MENTION = Pattern.compile("(?i)(?:\\b(" + TYPE
			+ ")(?:\\s*[:#]\\s*|\\s+))?(?:[\"\u201C'\u2018](" + KEY + ")[\"\u201D'\u2019]|\\b(" + KEY
			+ ")\\b)");

	private final Map<String, String> namesByKey = new HashMap<>();
	/** For a member without a key: only the exact form that was sent. */
	private final Map<String, String> namesByRef = new HashMap<>();

	ItemNames(Collection<Member> members) {
		for (Member member : members) {
			if (member.name() == null || member.name().isBlank()) {
				continue;
			}
			if (member.key() == null) {
				namesByRef.put(CorpusPackBuilder.ref(member), member.name().strip());
			} else {
				namesByKey.put(member.key().toUpperCase(Locale.ROOT), member.name().strip());
			}
		}
	}

	/** @return {@code text} with the name of each item in place of its ref; null for null */
	String in(String text) {
		if (text == null) {
			return null;
		}
		String named = mentions(asides(text));
		for (Map.Entry<String, String> entry : namesByRef.entrySet()) {
			String type = entry.getKey().substring(0, entry.getKey().indexOf(':'));
			named = Pattern.compile("\\b" + Pattern.quote(entry.getKey()) + "\\b").matcher(named)
					.replaceAll(Matcher.quoteReplacement(words(type) + " " + quoted(entry.getValue())));
		}
		return named;
	}

	private String asides(String text) {
		return ASIDE.matcher(text).replaceAll(aside -> {
			String name = name(aside.group(2));
			if (name == null) {
				return Matcher.quoteReplacement(aside.group());
			}
			boolean said = text.toLowerCase(Locale.ROOT).contains(name.toLowerCase(Locale.ROOT));
			return said ? "" : Matcher.quoteReplacement(" (" + quoted(name) + ")");
		});
	}

	private String mentions(String text) {
		StringBuilder named = new StringBuilder();
		Matcher mention = MENTION.matcher(text);
		int from = 0;
		while (from <= text.length() && mention.find(from)) {
			String name = name(mention.group(2) != null ? mention.group(2) : mention.group(3));
			if (name == null) {
				named.append(text, from, mention.end());
				from = mention.end();
				continue;
			}
			named.append(text, from, mention.start());
			if (mention.group(1) != null) {
				named.append(words(mention.group(1))).append(' ');
			}
			named.append(quoted(name));
			from = mention.end();
			// "Goal:GO-7Q2K9M 'Two-week loans'": the name is there already
			Matcher after = Pattern.compile("(?iu)\\s*[-\u2013\u2014:,]?\\s*[\"\u201C'\u2018(]"
					+ Pattern.quote(name) + "[\"\u201D'\u2019)]").matcher(text)
					.region(from, text.length());
			if (after.lookingAt()) {
				from = after.end();
			}
		}
		return named.append(text, Math.min(from, text.length()), text.length()).toString();
	}

	private String name(String key) {
		return namesByKey.get(key.toUpperCase(Locale.ROOT));
	}

	private static String quoted(String name) {
		return "\"" + name + "\"";
	}

	/** {@code UseCase} as people write it; anything else as it was. */
	private static String words(String type) {
		return switch (type) {
		case "UseCase" -> "Use case";
		case "GlossaryTerm" -> "Glossary term";
		default -> type;
		};
	}
}
