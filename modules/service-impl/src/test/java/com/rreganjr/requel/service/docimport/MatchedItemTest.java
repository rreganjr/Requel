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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.Argument;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Note;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryType;
import com.rreganjr.requel.project.UseCase;

/** #718: what a matched item has, and whether an update would change it. */
class MatchedItemTest {

	private static final Map<String, Object> PICKS = Map.of("name", "picks a tool", "actorRole",
			"PRIMARY_ACTOR");
	private static final Map<String, Object> RECORDS = Map.of("name", "records the loan",
			"actorRole", "SYSTEM");

	@Test
	void aUseCaseReadsInACandidatesWords() {
		Actor member = actor("Member");
		Actor librarian = actor("Librarian");
		List<Step> steps = List.of(step("picks a tool", ActorRole.PRIMARY_ACTOR, null),
				step("checks the card", ActorRole.NAMED, librarian), step("Done", null, null));
		Scenario scenario = mock(Scenario.class);
		when(scenario.getSteps()).thenReturn(steps);
		UseCase useCase = mock(UseCase.class);
		when(useCase.getPrimaryActor()).thenReturn(member);
		when(useCase.getScenario()).thenReturn(scenario);

		assertEquals(Map.of("primaryActor", "Member", "steps", List.of(PICKS,
				Map.of("name", "Librarian checks the card"), Map.of("name", "Done"))),
				MatchedItem.payload(useCase));
		assertTrue(MatchedItem.hasSteps(useCase));
	}

	@Test
	void aUseCaseWithoutAScenarioOrAnActorHasNoSteps() {
		UseCase useCase = mock(UseCase.class);

		assertEquals(Map.of("steps", List.of()), MatchedItem.payload(useCase));
		assertFalse(MatchedItem.hasSteps(useCase));
	}

	@Test
	void aStoryHasItsTypeAndAGoalHasNothingMore() {
		Story story = mock(Story.class);
		when(story.getStoryType()).thenReturn(StoryType.Exception, StoryType.Success);

		assertEquals(Map.of("storyType", "Failure"), MatchedItem.payload(story));
		assertEquals(Map.of("storyType", "Success"), MatchedItem.payload(story));
		assertEquals(Map.of(), MatchedItem.payload(mock(Goal.class)));
	}

	@Test
	void onlyTheStepsThatHaveANameAreProposed() {
		assertEquals(List.of(PICKS, Map.of("name", "waits")), MatchedItem.steps(Map.of("steps",
				List.of(PICKS, Map.of("actorRole", "SYSTEM"), "not a step",
						Map.of("name", " waits ", "actorRole", "SOMEBODY")))));
		assertEquals(List.of(), MatchedItem.steps(Map.of()));
	}

	@Test
	void aFieldTheCandidateDoesNotHaveChangesNothing() {
		assertFalse(changes(Map.of(), Map.of("primaryActor", "Member", "storyType", "Success",
				"steps", List.of(PICKS))));
		assertFalse(changes(Map.of("primaryActor", "member", "steps", List.of(PICKS, RECORDS)),
				Map.of("primaryActor", "Member", "steps", List.of(PICKS, RECORDS))));
	}

	@Test
	void anotherActorTypeOrStepIsAChange() {
		Map<String, Object> current = Map.of("primaryActor", "Member", "storyType", "Success",
				"steps", List.of(PICKS, RECORDS));

		assertTrue(changes(Map.of("primaryActor", "Librarian"), current));
		assertTrue(changes(Map.of("storyType", "Failure"), current));
		assertTrue(changes(Map.of("steps", List.of(PICKS)), current));
		assertTrue(changes(Map.of("steps", List.of(RECORDS, PICKS)), current));
		assertTrue(changes(Map.of("steps", List.of(PICKS, Map.of("name", "records the loan",
				"actorRole", "PRIMARY_ACTOR"))), current), "only who does it changed");
		assertFalse(changes(Map.of("steps", List.of(PICKS, Map.of("name", "records the loan"))),
				current), "the candidate doesn't say who does it");
	}

	@Test
	void stepsThatStayAreNotAChange() {
		Map<String, Object> proposed = Map.of("name", "Borrow a tool", "text", "A loan.", "steps",
				List.of(RECORDS));

		assertFalse(MatchedItem.changes(proposed, "Borrow a tool", "A loan.",
				Map.of("steps", List.of(PICKS)), true));
		assertTrue(MatchedItem.changes(proposed, "Borrow a tool", "A loan.",
				Map.of("steps", List.of(PICKS)), false));
	}

	@Test
	void onlyWhatAPersonDidOnAStepThatGoesKeepsTheSteps() {
		Map<String, Object> proposed = Map.of("steps", List.of(Map.of("name", " Picks a tool")));
		User assistant = mock(User.class);
		when(assistant.getUsername()).thenReturn("assistant");
		User person = mock(User.class);
		when(person.getUsername()).thenReturn("librarian");
		Note persons = mock(Note.class);
		when(persons.getCreatedBy()).thenReturn(person);
		Note assistants = mock(Note.class);
		when(assistants.getCreatedBy()).thenReturn(assistant);

		assertNull(MatchedItem.keeps(useCase(List.of(persons), List.of()), proposed),
				"the step with the note stays");
		assertNull(MatchedItem.keeps(useCase(List.of(), List.of(assistants)), proposed));
		assertEquals(StepsKept.DISCUSSED,
				MatchedItem.keeps(useCase(List.of(), List.of(assistants, persons)), proposed));
		assertEquals(StepsKept.DISCUSSED, MatchedItem.keeps(useCase(List.of(),
				List.of(persons)), Map.of()), "without proposed steps, all would go");

		Position suggested = mock(Position.class);
		when(suggested.getCreatedBy()).thenReturn(assistant);
		Issue issue = mock(Issue.class);
		when(issue.getSource()).thenReturn("ASSISTANT:requirements-review");
		when(issue.getCreatedBy()).thenReturn(person);
		when(issue.getPositions()).thenReturn(Set.of(suggested));
		UseCase analyzed = useCase(List.of(), List.of(issue));
		assertNull(MatchedItem.keeps(analyzed, proposed), "untouched, whoever ran the analysis");
		Argument argument = mock(Argument.class);
		when(argument.getCreatedBy()).thenReturn(person);
		when(suggested.getArguments()).thenReturn(Set.of(argument));
		assertEquals(StepsKept.DISCUSSED, MatchedItem.keeps(analyzed, proposed));
		when(suggested.getArguments()).thenReturn(Set.of());
		when(issue.isResolved()).thenReturn(true);
		assertEquals(StepsKept.DISCUSSED, MatchedItem.keeps(analyzed, proposed));
	}

	@Test
	void aLaterApplyFindsWhatTheFirstOneSaidAboutTheSteps() {
		for (StepsKept kept : StepsKept.values()) {
			assertEquals(kept.outcome(), StepsKept.outcomeIn(kept.outcome() + " Not in the project."));
		}
		assertNull(StepsKept.outcomeIn("Not in the project."));
		assertNull(StepsKept.outcomeIn(null));
	}

	/** With the steps "picks a tool" and "records the loan", and what is on each. */
	private static UseCase useCase(List<Annotation> onFirst, List<Annotation> onSecond) {
		Step first = step("picks a tool", null, null);
		when(first.getAnnotations()).thenReturn(new LinkedHashSet<>(onFirst));
		Step second = step("records the loan", null, null);
		when(second.getAnnotations()).thenReturn(new LinkedHashSet<>(onSecond));
		Scenario scenario = mock(Scenario.class);
		when(scenario.getSteps()).thenReturn(List.of(first, second));
		UseCase useCase = mock(UseCase.class);
		when(useCase.getId()).thenReturn(7L);
		when(useCase.getScenario()).thenReturn(scenario);
		when(scenario.getUsingUseCases()).thenReturn(Set.of(useCase));
		return useCase;
	}

	/** With the same name and text on both sides. */
	private static boolean changes(Map<String, Object> proposed, Map<String, Object> current) {
		return MatchedItem.changes(proposed, null, null, current, false);
	}

	private static Actor actor(String name) {
		Actor actor = mock(Actor.class);
		when(actor.getName()).thenReturn(name);
		return actor;
	}

	private static Step step(String name, ActorRole role, Actor actor) {
		Step step = mock(Step.class);
		when(step.getName()).thenReturn(name);
		when(step.getActorRole()).thenReturn(role);
		when(step.getActor()).thenReturn(actor);
		return step;
	}
}
