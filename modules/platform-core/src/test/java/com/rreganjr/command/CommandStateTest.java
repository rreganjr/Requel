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

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.io.StringWriter;
import java.util.AbstractList;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;

/** #659: a command is put back as it was sent before it runs again. */
class CommandStateTest {

	/** The parent's field is recorded too. */
	private abstract static class Base implements Command {
		String name = "sent";
	}

	private static class Step extends Base {
		Object made;

		@Override
		public void execute() {
			made = new Object();
			name = "changed";
		}
	}

	private static final class Scenario extends Step {
		final List<Command> steps = new ArrayList<>();
		final Map<String, Object> options = new HashMap<>();
		List<String> fixed = List.of("a");
		Command detail;
		Scenario self = this;
	}

	@Test
	void theCommandsOwnFieldsArePutBack() {
		Step step = new Step();
		CommandState state = CommandState.of(step);
		step.execute();

		state.restore();

		assertThat(step.made).isNull();
		assertThat(step.name).isEqualTo("sent");
	}

	@Test
	void theCommandsInItArePutBackToo() {
		Scenario scenario = new Scenario();
		Step first = new Step();
		Step detail = new Step();
		scenario.steps.add(first);
		scenario.detail = detail;
		CommandState state = CommandState.of(scenario);
		first.execute();
		detail.execute();

		state.restore();

		assertThat(first.made).isNull();
		assertThat(detail.made).isNull();
	}

	@Test
	void aProxiedCommandIsPutBackBehindItsProxy() {
		Scenario scenario = new Scenario();
		Step step = new Step();
		ProxyFactory factory = new ProxyFactory(step);
		factory.addInterface(Command.class);
		scenario.steps.add((Command) factory.getProxy());
		CommandState state = CommandState.of(scenario);
		step.execute();

		state.restore();

		assertThat(step.made).isNull();
	}

	@Test
	void collectionsChangedInPlaceGetTheirContentsBack() {
		Scenario scenario = new Scenario();
		Step first = new Step();
		scenario.steps.add(first);
		scenario.options.put("mode", "sent");
		CommandState state = CommandState.of(scenario);
		scenario.steps.set(0, new Step());
		scenario.steps.add(new Step());
		scenario.options.put("mode", "changed");
		scenario.options.put("more", 1);
		scenario.fixed = List.of("b");

		state.restore();

		assertThat(scenario.steps).containsExactly(first);
		assertThat(scenario.options).containsExactly(Map.entry("mode", "sent"));
		assertThat(scenario.fixed).containsExactly("a");
	}

	/** An unchanged list that can't be modified, such as List.of(), is left alone. */
	@Test
	void anUnchangedCollectionIsNotTouched() {
		Scenario scenario = new Scenario();
		CommandState state = CommandState.of(scenario);

		state.restore();

		assertThat(scenario.fixed).containsExactly("a");
	}

	/** One of Hibernate's own collections belongs to an entity, and reading it can load it. */
	@Test
	void aCollectionThatIsNotTheJdksIsNotRead() {
		class Holder extends Step {
			final List<Object> lazy = new AbstractList<>() {
				@Override
				public Object get(int index) {
					throw new IllegalStateException("read");
				}

				@Override
				public int size() {
					throw new IllegalStateException("read");
				}
			};
		}
		Holder holder = new Holder();

		CommandState.of(holder).restore();

		assertThat(holder.name).isEqualTo("sent");
	}

	/** Every entity is replaced, in the command and in the ones it holds; the rest is left as it was sent. */
	@Test
	void entitiesAreReplacedWithCurrentOnes() {
		class Edit extends Step {
			Object entity = 1L;
		}
		Edit nested = new Edit();
		Scenario scenario = new Scenario();
		scenario.steps.add(nested);
		scenario.options.put("mode", 1L);
		class Links extends Step {
			final List<Object> entities = new ArrayList<>(List.of(1L, "text"));
		}
		Links links = new Links();
		scenario.detail = links;
		CommandState state = CommandState.of(scenario);

		state.restore();
		state.reread(value -> value.equals(1L) ? 2L : value);

		assertThat(nested.entity).isEqualTo(2L);
		assertThat(links.entities).containsExactly(2L, "text");
		assertThat(scenario.steps).containsExactly(nested);
		assertThat(scenario.name).isEqualTo("sent");
	}

	@Test
	void aCommandWithAStreamCannotRunTwice() {
		class Import extends Step {
			Object source = new ByteArrayInputStream(new byte[0]);
		}
		class Export extends Step {
			Object target = new StringWriter();
		}
		Scenario withImport = new Scenario();
		withImport.steps.add(new Import());

		assertThat(CommandState.of(new Step()).isRepeatable()).isTrue();
		assertThat(CommandState.of(new Export()).isRepeatable()).isFalse();
		assertThat(CommandState.of(withImport).isRepeatable()).isFalse();
		RunsOnce inParts = () -> {
		};
		assertThat(CommandState.of(inParts).isRepeatable()).isFalse();
	}
}
