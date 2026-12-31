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
package com.rreganjr.command;

import java.io.InputStream;
import java.io.OutputStream;
import java.io.Reader;
import java.io.Writer;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.UnaryOperator;

import org.springframework.aop.framework.Advised;

/**
 * #659: a command as it was before it ran, so it can be put back and run again.
 * <p>
 * Commands keep what they make. A create stores the new entity in the command, and the commands
 * nested in it (a scenario's steps) store theirs. When the transaction is rolled back those rows are
 * gone, but the command still holds them, so a second run would try to update rows that don't exist.
 * <p>
 * Records the fields of the command and of every command it holds, directly or in a collection. A
 * collection changed in place gets its original contents back.
 * <p>
 * Restoring gives back the same entities, and the first run may have changed those too: some commands
 * edit the entity they were given and merge it. {@link #reread} puts the current ones in their place.
 */
final class CommandState {

	private record FieldValue(Object owner, Field field, Object value) {
	}

	private record Contents(Collection<Object> collection, List<Object> elements) {
	}

	private record Entries(Map<Object, Object> map, Map<Object, Object> entries) {
	}

	private final List<FieldValue> fields = new ArrayList<>();
	private final List<Contents> collections = new ArrayList<>();
	private final List<Entries> maps = new ArrayList<>();
	private final Set<Object> recorded = Collections.newSetFromMap(new IdentityHashMap<>());
	private boolean repeatable = true;

	private CommandState() {
	}

	static CommandState of(Command command) {
		CommandState state = new CommandState();
		state.record(command);
		return state;
	}

	/**
	 * Whether the command can run a second time. One that holds a stream can't: the first run has
	 * read some of its input, or written some of its output. Nor can one that {@link RunsOnce}.
	 */
	boolean isRepeatable() {
		return repeatable;
	}

	/** Put the command, and the commands it holds, back as they were. */
	void restore() {
		for (FieldValue recordedField : fields) {
			try {
				recordedField.field().set(recordedField.owner(), recordedField.value());
			} catch (IllegalAccessException e) {
				throw new IllegalStateException("could not restore " + recordedField.field(), e);
			}
		}
		for (Contents contents : collections) {
			if (!sameElements(contents.collection(), contents.elements())) {
				contents.collection().clear();
				contents.collection().addAll(contents.elements());
			}
		}
		for (Entries entries : maps) {
			if (!sameElements(entries.map().keySet(), entries.entries().keySet())
					|| !sameElements(entries.map().values(), entries.entries().values())) {
				entries.map().clear();
				entries.map().putAll(entries.entries());
			}
		}
	}

	/**
	 * Replace every entity the command, and the commands it holds, were given.
	 *
	 * @param current answers the current version of an entity, and anything else as it is
	 */
	void reread(UnaryOperator<Object> current) {
		for (FieldValue recordedField : fields) {
			Object value = recordedField.value();
			Object reread = value == null ? null : current.apply(value);
			if (reread != value) {
				try {
					recordedField.field().set(recordedField.owner(), reread);
				} catch (IllegalAccessException e) {
					throw new IllegalStateException("could not replace " + recordedField.field(), e);
				}
			}
		}
		for (Contents contents : collections) {
			List<Object> reread = new ArrayList<>(contents.elements());
			reread.replaceAll(element -> element == null ? null : current.apply(element));
			if (!sameElements(contents.collection(), reread)) {
				contents.collection().clear();
				contents.collection().addAll(reread);
			}
		}
	}

	private void record(Object candidate) {
		if (!(candidate instanceof Command)) {
			return;
		}
		Object command = unproxied(candidate);
		if (!recorded.add(command)) {
			return;
		}
		if (command instanceof RunsOnce) {
			repeatable = false;
		}
		for (Class<?> type = command.getClass(); type != null && type != Object.class;
				type = type.getSuperclass()) {
			for (Field field : type.getDeclaredFields()) {
				if (Modifier.isStatic(field.getModifiers())) {
					continue;
				}
				field.setAccessible(true);
				Object value;
				try {
					value = field.get(command);
				} catch (IllegalAccessException e) {
					throw new IllegalStateException("could not record " + field, e);
				}
				if (!Modifier.isFinal(field.getModifiers())) {
					fields.add(new FieldValue(command, field, value));
				}
				recordValue(value);
			}
		}
	}

	@SuppressWarnings("unchecked")
	private void recordValue(Object value) {
		if (value instanceof InputStream || value instanceof OutputStream || value instanceof Reader
				|| value instanceof Writer) {
			repeatable = false;
		} else if (value instanceof Collection<?> collection && isPlain(collection)) {
			List<Object> elements = new ArrayList<>(collection);
			collections.add(new Contents((Collection<Object>) collection, elements));
			elements.forEach(this::record);
		} else if (value instanceof Map<?, ?> map && isPlain(map)) {
			Map<Object, Object> entries = new LinkedHashMap<>(map);
			maps.add(new Entries((Map<Object, Object>) map, entries));
			entries.values().forEach(this::record);
		} else {
			record(value);
		}
	}

	/** A JDK collection. One of Hibernate's belongs to an entity, and reading it may load it. */
	private static boolean isPlain(Object collection) {
		return collection.getClass().getName().startsWith("java.util.");
	}

	/** Commands are Spring beans and usually proxied; the state is in the object behind the proxy. */
	private static Object unproxied(Object candidate) {
		Object current = candidate;
		while (current instanceof Advised advised) {
			try {
				current = advised.getTargetSource().getTarget();
			} catch (Exception e) {
				throw new IllegalStateException("could not reach the command behind " + candidate.getClass(), e);
			}
		}
		return current;
	}

	/** The same objects in the same order. By identity: an entity's equals() can load it. */
	private static boolean sameElements(Collection<?> left, Collection<?> right) {
		if (left.size() != right.size()) {
			return false;
		}
		Iterator<?> other = right.iterator();
		for (Object element : left) {
			if (element != other.next()) {
				return false;
			}
		}
		return true;
	}
}
