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
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Consumer;

/**
 * #646: what the domain editor shows and changes of a domain file: its details, its items and its
 * questions. {@link DomainDocument} reads it from the file and writes it back, keeping whatever the
 * file has that isn't here, so the file stays the only form a domain is stored in.
 *
 * @param name the domain's name; may be blank while it is being written
 * @param description may be null
 * @param items everything an answer or the starter set can hold, in file order
 * @param questions the top-level questions, in file order
 */
public record DomainContent(String name, String description, List<Item> items, List<Question> questions) {

	/** The item types, as {@code DomainBundleMember.DomainEntityType} names them. */
	public static final String GOAL = "GOAL";
	public static final String ACTOR = "ACTOR";
	public static final String STORY = "STORY";
	public static final String USE_CASE = "USE_CASE";
	public static final String SCENARIO = "SCENARIO";
	public static final String GLOSSARY_TERM = "GLOSSARY_TERM";
	public static final String STAKEHOLDER = "STAKEHOLDER";
	public static final String SOLUTION_ELEMENT = "SOLUTION_ELEMENT";
	public static final String MODEL_RELATIONSHIP = "MODEL_RELATIONSHIP";

	public DomainContent {
		items = copy(items);
		questions = copy(questions);
	}

	/**
	 * An item. Its {@code id} is the one its element has in the file; others name it by that. A field
	 * its type doesn't have is null, false or empty.
	 *
	 * @param type one of the constants above
	 * @param name null for a relationship, which has none
	 * @param tags such as {@code constraint} or {@code category:value}
	 * @param kind an actor's PERSON or SYSTEM, or null when the file doesn't say; a solution element's
	 *        SYSTEM, CONTAINER, COMPONENT or MODULE
	 * @param technology a solution element's or relationship's
	 * @param external a system someone else runs
	 * @param parent the solution element it sits in
	 * @param storyType Success or Exception
	 * @param canonicalTerm the term this one is a synonym of
	 * @param primaryActor a story's or use case's
	 * @param actors a story's or use case's
	 * @param goals an actor's, story's, use case's or stakeholder's
	 * @param stories a use case's
	 * @param scenarios a story's, or a use case's with its primary one first
	 * @param steps a scenario's, in order
	 * @param from the actor or solution element a relationship starts at
	 * @param to the one it ends at
	 * @param useCases the ones a relationship realizes
	 * @param relations a goal's relations to other goals
	 */
	public record Item(String id, String type, String name, String text, List<String> tags, String kind,
			String technology, boolean external, String parent, String storyType, String canonicalTerm,
			String primaryActor, List<String> actors, List<String> goals, List<String> stories,
			List<String> scenarios, List<Step> steps, String from, String to, List<String> useCases,
			List<Relation> relations) {

		public Item {
			tags = copy(tags);
			actors = copy(actors);
			goals = copy(goals);
			stories = copy(stories);
			scenarios = copy(scenarios);
			steps = copy(steps);
			useCases = copy(useCases);
			relations = copy(relations);
		}
	}

	/**
	 * A scenario's step.
	 *
	 * @param role PRIMARY_ACTOR, SYSTEM or NAMED, or null when the wording says who does it
	 * @param actor the actor a NAMED step names
	 * @param scenario whether it is another scenario, which is an item of its own and is edited there
	 */
	public record Step(String id, String name, String text, String role, String actor, boolean scenario) {
	}

	/** A goal's relation to {@code goal}, such as Refines. */
	public record Relation(String type, String goal) {
	}

	/** The one field a written answer can fill so far: the name of a stakeholder without an account. */
	public static final String STAKEHOLDER_NAME = "STAKEHOLDER_NAME";

	/**
	 * A question.
	 *
	 * @param openText how its written answer is used, or null when it is answered with an option (#647)
	 */
	public record Question(String id, String text, String severity, List<Option> options, OpenText openText) {

		public Question {
			options = copy(options);
		}

		public Question(String id, String text, String severity, List<Option> options) {
			this(id, text, severity, options, null);
		}
	}

	/**
	 * #647: a written answer.
	 *
	 * @param fills the field it fills in an item offered for review ({@link #STAKEHOLDER_NAME}), or null
	 *        when it is only kept with the question
	 */
	public record OpenText(String fills) {
	}

	/**
	 * An answer.
	 *
	 * @param id its id, or null for one that is named by its place in the file (#515)
	 * @param ref what a project's question names it by: the id, or the place. Read only.
	 * @param adds the ids of the items it adds
	 * @param questions the questions it raises
	 */
	public record Option(String id, String ref, String text, List<String> adds, List<Question> questions) {

		public Option {
			adds = copy(adds);
			questions = copy(questions);
		}
	}

	/** Every question, each before the ones its answers raise. */
	public List<Question> allQuestions() {
		List<Question> all = new ArrayList<>();
		visit(questions, all::add);
		return all;
	}

	/** The ids of the items at least one answer adds. The rest are the starter set. */
	public Set<String> answerItems() {
		Set<String> ids = new LinkedHashSet<>();
		visit(questions, question -> question.options().forEach(option -> ids.addAll(option.adds())));
		return ids;
	}

	private static void visit(List<Question> questions, Consumer<Question> visitor) {
		for (Question question : questions) {
			visitor.accept(question);
			question.options().forEach(option -> visit(option.questions(), visitor));
		}
	}

	private static <T> List<T> copy(List<T> list) {
		return list == null ? List.of() : List.copyOf(list);
	}
}
