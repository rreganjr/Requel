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
package com.rreganjr.requel.domain.format;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import com.rreganjr.requel.domain.format.DomainContent.Item;
import com.rreganjr.requel.domain.format.DomainContent.Option;
import com.rreganjr.requel.domain.format.DomainContent.Question;
import com.rreganjr.requel.domain.format.DomainContent.Relation;
import com.rreganjr.requel.domain.format.DomainContent.Step;

/**
 * #646: what a draft changes in the domain it replaces, for the review before it is published.
 *
 * @param details which of the domain's own fields changed: name, description
 */
public record DomainChanges(List<String> details, List<ItemChange> items, List<QuestionChange> questions) {

	public enum Action {
		ADDED, CHANGED, REMOVED
	}

	/** Where an item goes: every project gets a starter item; the others come with an answer. */
	public enum Place {
		STARTER, ANSWER
	}

	/**
	 * @param type the item's type
	 * @param previousName its name before, when that changed
	 * @param fields what changed in it, such as name, description or steps
	 * @param place where it goes now, when it is new or that changed
	 */
	public record ItemChange(Action action, String id, String type, String name, String previousName,
			List<String> fields, Place place) {
	}

	/**
	 * @param previousText its text before, when that changed
	 * @param fields what changed in it: question, severity, place, answer type, and use of the answer for
	 *        what an open-text question's answer fills
	 */
	public record QuestionChange(Action action, String id, String text, String previousText, List<String> fields,
			List<AnswerChange> answers) {
	}

	/**
	 * @param adds the names of the items it adds now and didn't before
	 * @param drops the names of the ones it added before and doesn't now
	 */
	public record AnswerChange(Action action, String text, String previousText, List<String> adds,
			List<String> drops) {
	}

	public boolean none() {
		return details.isEmpty() && items.isEmpty() && questions.isEmpty();
	}

	public static DomainChanges between(DomainContent before, DomainContent after) {
		List<String> details = new ArrayList<>();
		if (!Objects.equals(before.name(), after.name())) {
			details.add("name");
		}
		if (!Objects.equals(before.description(), after.description())) {
			details.add("description");
		}
		return new DomainChanges(details, items(before, after), questions(before, after));
	}

	private static List<ItemChange> items(DomainContent before, DomainContent after) {
		Map<String, String> oldNames = names(before);
		Map<String, String> newNames = names(after);
		Map<String, Item> old = new LinkedHashMap<>();
		before.items().forEach(item -> old.put(item.id(), item));
		Set<String> oldAnswers = before.answerItems();
		Set<String> newAnswers = after.answerItems();
		List<ItemChange> changes = new ArrayList<>();
		for (Item item : after.items()) {
			Item was = old.remove(item.id());
			Place place = newAnswers.contains(item.id()) ? Place.ANSWER : Place.STARTER;
			String name = newNames.get(item.id());
			if (was == null || !was.type().equals(item.type())) {
				changes.add(new ItemChange(Action.ADDED, item.id(), item.type(), name, null, List.of(), place));
				if (was != null) {
					old.put(item.id(), was);
				}
				continue;
			}
			boolean moved = oldAnswers.contains(item.id()) != newAnswers.contains(item.id());
			List<String> fields = fields(was, item);
			if (moved || !fields.isEmpty()) {
				String wasName = oldNames.get(item.id());
				changes.add(new ItemChange(Action.CHANGED, item.id(), item.type(), name,
						Objects.equals(wasName, name) ? null : wasName, fields, moved ? place : null));
			}
		}
		for (Item gone : old.values()) {
			changes.add(new ItemChange(Action.REMOVED, gone.id(), gone.type(), oldNames.get(gone.id()), null,
					List.of(), null));
		}
		return changes;
	}

	private static List<String> fields(Item was, Item is) {
		List<String> fields = new ArrayList<>();
		compare(fields, "name", was.name(), is.name());
		compare(fields, "description", was.text(), is.text());
		compare(fields, "tags", Set.copyOf(was.tags()), Set.copyOf(is.tags()));
		compare(fields, "kind", was.kind(), is.kind());
		compare(fields, "technology", was.technology(), is.technology());
		compare(fields, "external", was.external(), is.external());
		compare(fields, "place in the solution", was.parent(), is.parent());
		compare(fields, "story type", was.storyType(), is.storyType());
		compare(fields, "synonym", was.canonicalTerm(), is.canonicalTerm());
		compare(fields, "primary actor", was.primaryActor(), is.primaryActor());
		compare(fields, "actors", Set.copyOf(was.actors()), Set.copyOf(is.actors()));
		compare(fields, "goals", Set.copyOf(was.goals()), Set.copyOf(is.goals()));
		compare(fields, "stories", Set.copyOf(was.stories()), Set.copyOf(is.stories()));
		compare(fields, "scenarios", was.scenarios(), is.scenarios());
		compare(fields, "steps", steps(was), steps(is));
		compare(fields, "ends", List.of(String.valueOf(was.from()), String.valueOf(was.to())),
				List.of(String.valueOf(is.from()), String.valueOf(is.to())));
		compare(fields, "use cases", Set.copyOf(was.useCases()), Set.copyOf(is.useCases()));
		compare(fields, "relations", Set.<Relation>copyOf(was.relations()), Set.<Relation>copyOf(is.relations()));
		return fields;
	}

	/** Without the ids, which nobody sees. */
	private static List<Step> steps(Item scenario) {
		return scenario.steps().stream()
				.map(step -> new Step(null, step.name(), step.text(), step.role(), step.actor(), step.scenario())).toList();
	}

	private static void compare(List<String> fields, String field, Object was, Object is) {
		if (!Objects.equals(was, is)) {
			fields.add(field);
		}
	}

	private static List<QuestionChange> questions(DomainContent before, DomainContent after) {
		Map<String, String> oldNames = names(before);
		Map<String, String> newNames = names(after);
		Map<String, Question> old = new LinkedHashMap<>();
		before.allQuestions().forEach(question -> old.put(question.id(), question));
		Map<String, String> oldParents = parents(before);
		Map<String, String> newParents = parents(after);
		List<QuestionChange> changes = new ArrayList<>();
		for (Question question : after.allQuestions()) {
			Question was = old.remove(question.id());
			if (was == null) {
				changes.add(new QuestionChange(Action.ADDED, question.id(), question.text(), null, List.of(),
						question.options().stream().map(option -> new AnswerChange(Action.ADDED, option.text(), null,
								named(option.adds(), newNames), List.of())).toList()));
				continue;
			}
			List<String> fields = new ArrayList<>();
			compare(fields, "question", was.text(), question.text());
			compare(fields, "severity", was.severity(), question.severity());
			compare(fields, "place", oldParents.get(was.id()), newParents.get(question.id()));
			boolean written = question.openText() != null;
			compare(fields, "answer type", was.openText() != null, written);
			if (written && was.openText() != null) {
				compare(fields, "use of the answer", was.openText(), question.openText());
			}
			List<AnswerChange> answers = answers(was, question, oldNames, newNames);
			if (!fields.isEmpty() || !answers.isEmpty()) {
				changes.add(new QuestionChange(Action.CHANGED, question.id(), question.text(),
						Objects.equals(was.text(), question.text()) ? null : was.text(), fields, answers));
			}
		}
		for (Question gone : old.values()) {
			changes.add(new QuestionChange(Action.REMOVED, gone.id(), gone.text(), null, List.of(), List.of()));
		}
		return changes;
	}

	private static List<AnswerChange> answers(Question was, Question is, Map<String, String> oldNames,
			Map<String, String> newNames) {
		Map<String, Option> old = new LinkedHashMap<>();
		was.options().forEach(option -> old.put(key(option), option));
		List<AnswerChange> changes = new ArrayList<>();
		for (Option option : is.options()) {
			Option before = old.remove(key(option));
			if (before == null) {
				changes.add(new AnswerChange(Action.ADDED, option.text(), null, named(option.adds(), newNames), List.of()));
				continue;
			}
			List<String> adds = new ArrayList<>(option.adds());
			adds.removeAll(before.adds());
			List<String> drops = new ArrayList<>(before.adds());
			drops.removeAll(option.adds());
			boolean reworded = !Objects.equals(before.text(), option.text());
			if (reworded || !adds.isEmpty() || !drops.isEmpty()) {
				changes.add(new AnswerChange(Action.CHANGED, option.text(), reworded ? before.text() : null,
						named(adds, newNames), named(drops, oldNames)));
			}
		}
		old.values().forEach(gone -> changes.add(new AnswerChange(Action.REMOVED, gone.text(), null, List.of(), List.of())));
		return changes;
	}

	/** An answer with no id is the same one as long as its words are: its place moves with the others. */
	private static String key(Option option) {
		return option.id() != null ? option.id() : "text " + (option.text() == null ? "" : option.text().toLowerCase(Locale.ROOT));
	}

	/** Each question an answer raises, by the answer. */
	private static Map<String, String> parents(DomainContent content) {
		Map<String, String> parents = new HashMap<>();
		for (Question question : content.allQuestions()) {
			for (Option option : question.options()) {
				option.questions().forEach(raised -> parents.put(raised.id(), question.id() + " " + key(option)));
			}
		}
		return parents;
	}

	private static List<String> named(List<String> ids, Map<String, String> names) {
		return ids.stream().map(id -> names.getOrDefault(id, id)).toList();
	}

	/** The items' names; a relationship's is its ends. */
	static Map<String, String> names(DomainContent content) {
		Map<String, String> names = new HashMap<>();
		content.items().forEach(item -> names.put(item.id(), item.name() == null ? "" : item.name()));
		for (Item item : content.items()) {
			if (DomainContent.MODEL_RELATIONSHIP.equals(item.type())) {
				names.put(item.id(), names.getOrDefault(item.from(), "?") + " → " + names.getOrDefault(item.to(), "?"));
			}
		}
		return names;
	}
}
