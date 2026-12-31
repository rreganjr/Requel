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

import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * #542: the keys entities are cited by. A key is a two-letter type prefix, a hyphen and six
 * random Crockford base32 characters ({@code 0-9} and {@code A-Z} without {@code I}, {@code L},
 * {@code O} and {@code U}), such as {@code GO-7Q2K9M}. Keys are random rather than counted, so
 * nothing has to coordinate them; each table's unique constraint on (project, key) catches the
 * rare clash, and the command is retried with a fresh key.
 */
public final class EntityKeys {

	/** The Crockford base32 alphabet. */
	public static final String ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

	/** The number of random characters after the prefix. */
	public static final int RANDOM_LENGTH = 6;

	/** The longest key: two prefix letters, the hyphen and the random part. */
	public static final int MAX_LENGTH = 3 + RANDOM_LENGTH;

	private static final Pattern SHAPE = Pattern
			.compile("^([A-Za-z]{2})-([0-9A-Za-z]{" + RANDOM_LENGTH + "})$");

	/** Digits only, and few enough of them to always fit a long. */
	private static final Pattern ID = Pattern.compile("^[0-9]{1,18}$");

	private static final SecureRandom RANDOM = new SecureRandom();

	/** Prefix to the entity type name the gateway uses. Order matters: Scenario before Step. */
	private static final Map<String, String> TYPES = new LinkedHashMap<>();
	static {
		TYPES.put("GO", "Goal");
		TYPES.put("ST", "Story");
		TYPES.put("AC", "Actor");
		TYPES.put("UC", "UseCase");
		TYPES.put("SC", "Scenario");
		TYPES.put("SP", "Step");
		TYPES.put("GT", "GlossaryTerm");
		TYPES.put("SE", "SolutionElement"); // #582
		TYPES.put("RL", "ModelRelationship"); // #583
		TYPES.put("SH", "Stakeholder"); // #648
		TYPES.put("RP", "ReportGenerator"); // #648
	}

	private static final Deque<String> forced = new ArrayDeque<>();

	private EntityKeys() {
	}

	/**
	 * @param prefix
	 *            one of the type prefixes
	 * @return a new random key with that prefix
	 */
	public static String next(String prefix) {
		if (!TYPES.containsKey(prefix)) {
			throw new IllegalArgumentException("unknown entity key prefix: " + prefix);
		}
		synchronized (forced) {
			String key = forced.pollFirst();
			if (key != null) {
				return key;
			}
		}
		StringBuilder sb = new StringBuilder(MAX_LENGTH).append(prefix).append('-');
		for (int i = 0; i < RANDOM_LENGTH; i++) {
			sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
		}
		return sb.toString();
	}

	/**
	 * @param entity
	 *            a keyed entity (Goal, Story, Actor, UseCase, Scenario, Step, GlossaryTerm, SolutionElement,
	 *            ModelRelationship, Stakeholder or ReportGenerator)
	 * @return the prefix for its type
	 */
	public static String prefixFor(Object entity) {
		if (entity instanceof Goal) {
			return "GO";
		} else if (entity instanceof Story) {
			return "ST";
		} else if (entity instanceof Actor) {
			return "AC";
		} else if (entity instanceof UseCase) {
			return "UC";
		} else if (entity instanceof Scenario) {
			return "SC";
		} else if (entity instanceof Step) {
			return "SP";
		} else if (entity instanceof GlossaryTerm) {
			return "GT";
		} else if (entity instanceof ModelRelationship) {
			return "RL"; // #583
		} else if (entity instanceof SolutionElement) {
			return "SE";
		} else if (entity instanceof Stakeholder) {
			return "SH"; // #648
		} else if (entity instanceof ReportGenerator) {
			return "RP"; // #648
		}
		throw new IllegalArgumentException("not a keyed entity: " + entity);
	}

	/**
	 * @param text
	 *            text that may be a key, in any case, with Crockford's look-alikes ({@code O} for
	 *            zero, {@code I} or {@code L} for one)
	 * @return the key in its canonical form, or empty if the text isn't a key with a known prefix
	 */
	public static Optional<String> normalize(String text) {
		if (text == null) {
			return Optional.empty();
		}
		var matcher = SHAPE.matcher(text.trim());
		if (!matcher.matches()) {
			return Optional.empty();
		}
		String prefix = matcher.group(1).toUpperCase(Locale.ROOT);
		if (!TYPES.containsKey(prefix)) {
			return Optional.empty();
		}
		StringBuilder sb = new StringBuilder(MAX_LENGTH).append(prefix).append('-');
		for (char c : matcher.group(2).toUpperCase(Locale.ROOT).toCharArray()) {
			char d = switch (c) {
				case 'O' -> '0';
				case 'I', 'L' -> '1';
				default -> c;
			};
			if (ALPHABET.indexOf(d) < 0) {
				return Optional.empty();
			}
			sb.append(d);
		}
		return Optional.of(sb.toString());
	}

	/**
	 * #648: what tells an id from a key wherever either is accepted. A key has a prefix and a
	 * hyphen, so digits alone are always an id.
	 *
	 * @param idOrKey
	 *            an id or a key, as a caller gave it
	 * @return the id, or empty if the text isn't digits only or is too long to be an id
	 */
	public static Optional<Long> idOf(String idOrKey) {
		if (idOrKey == null || !ID.matcher(idOrKey.trim()).matches()) {
			return Optional.empty();
		}
		return Optional.of(Long.valueOf(idOrKey.trim()));
	}

	/**
	 * @param key
	 *            a key in canonical form
	 * @return the gateway entity type its prefix names (Goal, Story, Actor, UseCase, Scenario,
	 *         Step, GlossaryTerm, SolutionElement, ModelRelationship, Stakeholder, ReportGenerator)
	 */
	public static String typeOf(String key) {
		String type = key == null || key.length() < 2 ? null : TYPES.get(key.substring(0, 2));
		if (type == null) {
			throw new IllegalArgumentException("not an entity key: " + key);
		}
		return type;
	}

	/**
	 * @param key
	 *            a key from an import
	 * @param entity
	 *            the entity it is on
	 * @return true if the key is canonical and its prefix is the entity's type
	 */
	public static boolean isValidFor(String key, Object entity) {
		return key != null && normalize(key).filter(key::equals).isPresent()
				&& key.startsWith(prefixFor(entity) + "-");
	}

	/**
	 * Test seam: the next calls to {@link #next(String)} return these keys, in order, whatever
	 * prefix they ask for.
	 */
	public static void forceNextForTesting(String... keys) {
		synchronized (forced) {
			for (String key : keys) {
				forced.addLast(key);
			}
		}
	}

	/** Test seam: drops any keys {@link #forceNextForTesting} queued and didn't use. */
	public static void clearForcedForTesting() {
		synchronized (forced) {
			forced.clear();
		}
	}
}
