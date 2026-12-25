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
package com.rreganjr.requel.assistant.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.assistant.api.AnalysisRequest;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.RequelAssistant;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.project.ProjectAssistantSettingsStore;
import com.rreganjr.requel.project.SwitchableAssistantCatalog;

class SimpleAssistantRegistryTest {

	@Test
	void findsAssistantsByTargetType() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(
				List.of(new NumberAssistant(), new StringAssistant()));

		assertThat(registry.findAssistantsFor("goal", context())).extracting(
				RequelAssistant::assistantId).containsExactly("string-assistant");
	}

	/** #268: a switchable assistant switched off in project 1 doesn't run there. */
	@Test
	void aSwitchedOffAssistantIsLeftOutOfThatProjectOnly() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(
				List.of(new StringAssistant(), new SwitchableStringAssistant()));
		registry.setSettingsStore(storeDisabling(1L, "switchable-assistant"));

		assertThat(registry.findAssistantsFor("goal", context(1L)))
				.extracting(RequelAssistant::assistantId).containsExactly("string-assistant");
		assertThat(registry.findAssistantsFor("goal", context(2L)))
				.extracting(RequelAssistant::assistantId)
				.containsExactly("string-assistant", "switchable-assistant");
	}

	/** #268: a setting for an assistant that isn't switchable is ignored. */
	@Test
	void aNonSwitchableAssistantRunsWhateverTheSetting() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(
				List.of(new StringAssistant()));
		registry.setSettingsStore(storeDisabling(1L, "string-assistant"));

		assertThat(registry.findAssistantsFor("goal", context(1L)))
				.extracting(RequelAssistant::assistantId).containsExactly("string-assistant");
	}

	/** #268: settings are per project; without a project context everything runs. */
	@Test
	void withoutAProjectContextNoSettingApplies() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(
				List.of(new SwitchableStringAssistant()));
		registry.setSettingsStore(storeDisabling(1L, "switchable-assistant"));

		assertThat(registry.findAssistantsFor("goal", null)).hasSize(1);
		assertThat(registry.findAssistantsFor("goal", new AssistantContext(UUID.randomUUID(),
				new UserRef(2L, "human"), new UserRef(3L, "assistant"), null, java.util.Locale.US,
				Clock.systemUTC(), Map.of()))).hasSize(1);
		assertThat(registry.findAssistantsFor("goal", new AssistantContext(UUID.randomUUID(),
				new UserRef(2L, "human"), new UserRef(3L, "assistant"), EntityRef.of("Domain", 1L),
				java.util.Locale.US, Clock.systemUTC(), Map.of()))).hasSize(1);
	}

	@Test
	void theCatalogListsOnlySwitchableAssistants() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(
				List.of(new StringAssistant(), new SwitchableStringAssistant()));

		assertThat(registry.switchableAssistants()).containsExactly(
				new SwitchableAssistantCatalog.SwitchableAssistant("switchable-assistant",
						"Switchable"));
		assertThat(registry.find("string-assistant")).isEmpty();
	}

	/** #638: a run of chosen checks runs those and nothing else, switched off or not. */
	@Test
	void aSelectionRunsOnlyTheChosenChecksWhateverTheSwitches() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(List.of(
				new StringAssistant(), new SwitchableStringAssistant(), new OtherCheck()));
		registry.setSettingsStore(storeDisabling(1L, "switchable-assistant"));

		assertThat(registry.findAssistantsFor("goal", selecting(null, "switchable-assistant")))
				.extracting(RequelAssistant::assistantId)
				.containsExactly("switchable-assistant");
		// a list rebuilt from the stored run is a plain list, and a target no choice takes has none
		assertThat(registry.findAssistantsFor(5, selecting(null, "switchable-assistant")))
				.isEmpty();
		// the next ordinary run follows the switches again
		assertThat(registry.findAssistantsFor("goal", context(1L)))
				.extracting(RequelAssistant::assistantId)
				.containsExactly("string-assistant", "other-check");
	}

	/** #638: what isn't an automatic check can't be chosen, even by naming it. */
	@Test
	void aSelectionLeavesOutWhatIsNotAnAutomaticCheck() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(List.of(
				new StringAssistant(), new OnDemandCheck(), new CorpusCheck(),
				new OtherCheck()));

		assertThat(registry.findAssistantsFor("goal", selecting(null, "string-assistant",
				"on-demand", "corpus-check", "other-check")))
				.extracting(RequelAssistant::assistantId).containsExactly("other-check");
		assertThat(registry.automaticChecks(1L)).extracting(
				SwitchableAssistantCatalog.SwitchableAssistant::assistantId)
				.containsExactly("other-check");
		assertThat(registry.switchableAssistants()).hasSize(3);
	}

	/** #638: a run with a task of its own (a review, a corpus run) has no selection to follow. */
	@Test
	void aSelectionIsOnlyForAnOrdinaryRun() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(List.of(
				new SwitchableStringAssistant(), new OtherCheck()));

		assertThat(registry.findAssistantsFor("goal", selecting("REQUIREMENTS_REVIEW",
				"other-check"))).hasSize(2);
	}

	/** #638: running the defaults in place of a choice that was lost would go unnoticed. */
	@Test
	void aSelectionThatCannotBeReadFailsTheRun() {
		SimpleAssistantRegistry registry = new SimpleAssistantRegistry(
				List.of(new SwitchableStringAssistant()));
		AssistantContext broken = context(1L, null,
				Map.of(AnalysisRequest.SELECTED_ASSISTANTS, "switchable-assistant"));

		assertThatThrownBy(() -> registry.findAssistantsFor("goal", broken))
				.isInstanceOf(IllegalStateException.class)
				.hasMessageContaining(AnalysisRequest.SELECTED_ASSISTANTS);
	}

	/** #266: by default a catalog describes only what it can switch. */
	@Test
	void aCatalogDescribesItsSwitchableAssistantsByDefault() {
		SwitchableAssistantCatalog catalog = () -> List.of(
				new SwitchableAssistantCatalog.SwitchableAssistant("a", "A"));

		assertThat(catalog.describe("a")).contains(
				new SwitchableAssistantCatalog.SwitchableAssistant("a", "A",
						SwitchableAssistantCatalog.LEXICAL_CHECKS));
		assertThat(catalog.describe("b")).isEmpty();
	}

	private static ProjectAssistantSettingsStore storeDisabling(Long projectId,
			String assistantId) {
		return new ProjectAssistantSettingsStore() {
			@Override
			public Set<String> disabledAssistants(Long id) {
				return projectId.equals(id) ? Set.of(assistantId) : Set.of();
			}

			@Override
			public void setEnabled(Long id, String assistant, boolean enabled,
					com.rreganjr.platform.identity.User by) {
			}

			@Override
			public int deleteForProject(Long id) {
				return 0;
			}
		};
	}

	private AssistantContext context() {
		return context(1L);
	}

	private AssistantContext context(Long projectId) {
		return context(projectId, null, Map.of());
	}

	private AssistantContext selecting(String taskType, String... assistantIds) {
		return context(1L, taskType,
				Map.of(AnalysisRequest.SELECTED_ASSISTANTS, List.of(assistantIds)));
	}

	private AssistantContext context(Long projectId, String taskType,
			Map<String, Object> attributes) {
		return new AssistantContext(UUID.randomUUID(), new UserRef(2L, "human"),
				new UserRef(3L, "assistant"), EntityRef.of("Project", projectId), taskType,
				java.util.Locale.US, Clock.systemUTC(), attributes);
	}

	/** A second automatic check. */
	private static class OtherCheck implements RequelAssistant<String> {
		@Override
		public String assistantId() {
			return "other-check";
		}

		@Override
		public Class<String> targetType() {
			return String.class;
		}

		@Override
		public boolean projectSwitchable() {
			return true;
		}

		@Override
		public AssistantResult analyze(AssistantContext context, String target) {
			return AssistantResult.builder().assistantId(assistantId()).build();
		}
	}

	/** Switchable, but only for a task someone asks for. */
	private static final class OnDemandCheck extends OtherCheck {
		@Override
		public String assistantId() {
			return "on-demand";
		}

		@Override
		public boolean handlesTask(String taskType) {
			return "ON_DEMAND".equals(taskType);
		}
	}

	private static final class CorpusCheck extends OtherCheck {
		@Override
		public String assistantId() {
			return "corpus-check";
		}

		@Override
		public String group() {
			return SwitchableAssistantCatalog.CORPUS;
		}
	}

	private static final class SwitchableStringAssistant implements RequelAssistant<String> {
		@Override
		public String assistantId() {
			return "switchable-assistant";
		}

		@Override
		public Class<String> targetType() {
			return String.class;
		}

		@Override
		public boolean projectSwitchable() {
			return true;
		}

		@Override
		public String displayName() {
			return "Switchable";
		}

		@Override
		public AssistantResult analyze(AssistantContext context, String target) {
			return AssistantResult.builder().assistantId(assistantId()).build();
		}
	}

	private static final class StringAssistant implements RequelAssistant<String> {
		@Override
		public String assistantId() {
			return "string-assistant";
		}

		@Override
		public Class<String> targetType() {
			return String.class;
		}

		@Override
		public AssistantResult analyze(AssistantContext context, String target) {
			return AssistantResult.builder().assistantId(assistantId()).build();
		}
	}

	private static final class NumberAssistant implements RequelAssistant<Number> {
		@Override
		public String assistantId() {
			return "number-assistant";
		}

		@Override
		public Class<Number> targetType() {
			return Number.class;
		}

		@Override
		public AssistantResult analyze(AssistantContext context, Number target) {
			return AssistantResult.builder().assistantId(assistantId()).build();
		}
	}
}
