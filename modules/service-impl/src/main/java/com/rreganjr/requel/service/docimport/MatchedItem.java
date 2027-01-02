/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2027 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.service.docimport;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.rreganjr.requel.annotation.AnnotationAuthorship;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryType;
import com.rreganjr.requel.project.UseCase;

/**
 * #718: the item a candidate matches, in the words of a candidate's payload, so the review can show
 * the two side by side and an apply can tell whether it would change anything.
 */
final class MatchedItem {

	private MatchedItem() {
	}

	/**
	 * What the item has besides a name and a text: a story's {@code storyType}, a story's or use
	 * case's {@code primaryActor} and a use case's {@code steps}. Empty for the other types.
	 */
	static Map<String, Object> payload(ProjectOrDomainEntity item) {
		Map<String, Object> payload = new LinkedHashMap<>();
		if (item instanceof Story story) {
			payload.put("storyType",
					story.getStoryType() == StoryType.Exception ? "Failure" : "Success");
			putActor(payload, story.getPrimaryActor());
		} else if (item instanceof UseCase useCase) {
			putActor(payload, useCase.getPrimaryActor());
			payload.put("steps", currentSteps(useCase.getScenario()));
		}
		return payload;
	}

	private static void putActor(Map<String, Object> payload, Actor actor) {
		if (actor != null) {
			payload.put("primaryActor", actor.getName());
		}
	}

	private static List<Map<String, Object>> currentSteps(Scenario scenario) {
		List<Map<String, Object>> steps = new ArrayList<>();
		if (scenario != null) {
			for (Step step : scenario.getSteps()) {
				// a candidate's step has no actor of its own: one that names an actor reads with it
				boolean named = step.getActorRole() == ActorRole.NAMED;
				steps.add(step(named ? StepNames.render(step, null) : step.getName(),
						named || step.getActorRole() == null ? null : step.getActorRole().name()));
			}
		}
		return steps;
	}

	static boolean hasSteps(ProjectOrDomainEntity item) {
		return item instanceof UseCase useCase && useCase.getScenario() != null
				&& !useCase.getScenario().getSteps().isEmpty();
	}

	/**
	 * Why replacing the steps that the source gave the use case, with the ones {@code proposed},
	 * would lose more than their wording. Null when it wouldn't.
	 */
	static StepsKept keeps(UseCase useCase, Map<String, Object> proposed) {
		Scenario scenario = useCase.getScenario();
		if (!scenario.getUsingScenarios().isEmpty() || StepNames.useCasesOf(scenario).stream()
				.anyMatch(other -> !useCase.getId().equals(other.getId()))) {
			return StepsKept.SHARED;
		}
		if (scenario.getSteps().stream().anyMatch(Scenario.class::isInstance)) {
			return StepsKept.NESTED;
		}
		return dropped(scenario, proposed).stream().flatMap(s -> s.getAnnotations().stream())
				.anyMatch(AnnotationAuthorship::holdsAPersonsWork) ? StepsKept.DISCUSSED : null;
	}

	/** The steps that go: a step named like a proposed one is kept, as EditUseCase does it. */
	private static List<Step> dropped(Scenario scenario, Map<String, Object> proposed) {
		Set<String> names = new HashSet<>();
		steps(proposed).forEach(step -> names.add(nameKey(step.get("name"))));
		return scenario.getSteps().stream().filter(s -> !names.remove(nameKey(s.getName())))
				.toList();
	}

	private static String nameKey(Object name) {
		return text(name).toLowerCase(Locale.ROOT);
	}

	/** The steps a payload proposes: each one's {@code name}, and its {@code actorRole} if it has one. */
	static List<Map<String, Object>> steps(Map<String, Object> payload) {
		List<Map<String, Object>> steps = new ArrayList<>();
		if (payload.get("steps") instanceof List<?> list) {
			for (Object item : list) {
				if (item instanceof Map<?, ?> step && !text(step.get("name")).isEmpty()) {
					String role = text(step.get("actorRole"));
					steps.add(step(text(step.get("name")),
							"PRIMARY_ACTOR".equals(role) || "SYSTEM".equals(role) ? role : null));
				}
			}
		}
		return steps;
	}

	private static Map<String, Object> step(String name, String actorRole) {
		Map<String, Object> step = new LinkedHashMap<>();
		step.put("name", name);
		if (actorRole != null) {
			step.put("actorRole", actorRole);
		}
		return step;
	}

	/**
	 * Whether an update from {@code proposed} would change the item. A field it doesn't have is
	 * left as it is, so it changes nothing.
	 *
	 * @param current the item's {@link #payload}
	 * @param keepSteps whether the update leaves a use case's steps alone
	 */
	static boolean changes(Map<String, Object> proposed, String currentName, String currentText,
			Map<String, Object> current, boolean keepSteps) {
		return !text(proposed.get("name")).equals(text(currentName))
				|| !text(proposed.get("text")).equals(text(currentText))
				|| differs(proposed.get("storyType"), current.get("storyType"))
				|| differs(proposed.get("primaryActor"), current.get("primaryActor"))
				|| (!keepSteps && changesSteps(proposed, current));
	}

	private static boolean differs(Object proposed, Object current) {
		return !text(proposed).isEmpty() && !DocumentImportTarget.normalize(text(proposed))
				.equals(DocumentImportTarget.normalize(text(current)));
	}

	/** Whether {@code proposed} has steps, and other ones than {@code current}. */
	static boolean changesSteps(Map<String, Object> proposedPayload,
			Map<String, Object> currentPayload) {
		List<Map<String, Object>> proposed = steps(proposedPayload);
		List<Map<String, Object>> current = steps(currentPayload);
		if (proposed.isEmpty()) {
			return false;
		}
		if (proposed.size() != current.size()) {
			return true;
		}
		for (int i = 0; i < proposed.size(); i++) {
			Object role = proposed.get(i).get("actorRole");
			if (!proposed.get(i).get("name").equals(text(current.get(i).get("name")))
					|| (role != null && !role.equals(current.get(i).get("actorRole")))) {
				return true;
			}
		}
		return false;
	}

	private static String text(Object value) {
		return value == null ? "" : value.toString().strip();
	}
}
