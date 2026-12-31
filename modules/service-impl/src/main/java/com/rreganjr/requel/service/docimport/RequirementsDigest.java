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
package com.rreganjr.requel.service.docimport;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorKind;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.project.UseCase;

/**
 * #587: the project's requirements as the Markdown a model proposal reads, each item with its key
 * in brackets so a candidate can cite it: the actors, the use cases with their steps and who acts,
 * the goals tagged constraint, the glossary and the solution model the project already has. It is
 * stored as the session's text, so the run and the review see the same snapshot.
 */
public final class RequirementsDigest {

	private RequirementsDigest() {
	}

	/**
	 * @param constraintGoalIds the ids of the goals tagged constraint
	 */
	public static String render(Project project, Set<Long> constraintGoalIds) {
		StringBuilder md = new StringBuilder();
		md.append("# Requirements of ").append(project.getName()).append('\n');
		if (!blank(project.getText())) {
			md.append('\n').append(project.getText().strip()).append('\n');
		}

		md.append("\n## Actors\n\n");
		List<Actor> actors = sorted(project.getActors(), Actor::getName);
		if (actors.isEmpty()) {
			md.append("None.\n");
		}
		for (Actor actor : actors) {
			md.append("- ").append(key(actor)).append(actor.getName());
			if (actor.getKind() == ActorKind.SYSTEM) {
				md.append(" (system)"); // #611
			}
			appendText(md, actor.getText());
			md.append('\n');
		}

		md.append("\n## Use cases\n");
		for (UseCase useCase : sorted(project.getUseCases(), UseCase::getName)) {
			md.append("\n### ").append(key(useCase)).append(useCase.getName()).append("\n\n");
			Actor primary = useCase.getPrimaryActor();
			md.append("Primary actor: ").append(primary == null ? "none" : primary.getName())
					.append('\n');
			List<String> others = sorted(useCase.getActors(), Actor::getName).stream()
					.filter(a -> primary == null || !a.equals(primary)).map(Actor::getName).toList();
			if (!others.isEmpty()) {
				md.append("Other actors: ").append(String.join(", ", others)).append('\n');
			}
			List<String> goals = sorted(useCase.getGoals(), Goal::getName).stream()
					.map(g -> key(g) + g.getName()).toList();
			if (!goals.isEmpty()) {
				md.append("Goals: ").append(String.join("; ", goals)).append('\n');
			}
			if (!blank(useCase.getText())) {
				md.append('\n').append(useCase.getText().strip()).append('\n');
			}
			Scenario scenario = useCase.getScenario();
			if (scenario != null && !scenario.getSteps().isEmpty()) {
				md.append("\nSteps:\n");
				int n = 1;
				for (Step step : scenario.getSteps()) {
					md.append(n++).append(". ").append(StepNames.render(step, primary)).append('\n');
				}
			}
		}

		md.append("\n## Constraints\n\n");
		List<Goal> constraints = sorted(project.getGoals(), Goal::getName).stream()
				.filter(g -> constraintGoalIds.contains(g.getId())).toList();
		if (constraints.isEmpty()) {
			md.append("None.\n");
		}
		for (Goal goal : constraints) {
			md.append("- ").append(key(goal)).append(goal.getName());
			appendText(md, goal.getText());
			md.append('\n');
		}

		md.append("\n## Glossary\n\n");
		List<GlossaryTerm> terms = sorted(project.getGlossaryTerms(), GlossaryTerm::getName)
				.stream().filter(t -> t.getCanonicalTerm() == null).toList();
		if (terms.isEmpty()) {
			md.append("None.\n");
		}
		for (GlossaryTerm term : terms) {
			md.append("- ").append(key(term)).append(term.getName());
			appendText(md, term.getText());
			md.append('\n');
		}

		md.append("\n## Solution model so far\n\n");
		List<SolutionElement> roots = sorted(project.getSolutionElements(), SolutionElement::getName)
				.stream().filter(e -> e.getParent() == null).toList();
		List<ModelRelationship> relationships = sorted(project.getModelRelationships(),
				ModelRelationship::getName);
		if (roots.isEmpty() && relationships.isEmpty()) {
			md.append("None yet.\n");
		}
		for (SolutionElement root : roots) {
			element(md, root, 0);
		}
		for (ModelRelationship relationship : relationships) {
			md.append("- ").append(key(relationship)).append(relationship.getName());
			if (!blank(relationship.getText())) {
				md.append(": ").append(oneLine(relationship.getText()));
			}
			if (!blank(relationship.getTechnology())) {
				md.append(" [").append(relationship.getTechnology().strip()).append(']');
			}
			md.append('\n');
		}
		return md.toString();
	}

	private static void element(StringBuilder md, SolutionElement element, int depth) {
		md.append("  ".repeat(depth)).append("- ").append(key(element))
				.append(element.getKind()).append(' ').append(element.getName());
		if (element.isExternal()) {
			md.append(" (external)");
		}
		if (!blank(element.getTechnology())) {
			md.append(" [").append(element.getTechnology().strip()).append(']');
		}
		appendText(md, element.getText());
		md.append('\n');
		for (SolutionElement child : sorted(element.getChildren(), SolutionElement::getName)) {
			element(md, child, depth + 1);
		}
	}

	/** {@code [KEY] }, or nothing for an entity not keyed yet. */
	static String key(Object entity) {
		String key = entity instanceof Keyed keyed ? keyed.getEntityKey() : null;
		return key == null ? "" : "[" + key + "] ";
	}

	private static void appendText(StringBuilder md, String text) {
		if (!blank(text)) {
			md.append(": ").append(oneLine(text));
		}
	}

	private static String oneLine(String text) {
		return text.strip().replaceAll("\\s+", " ");
	}

	private static <T> List<T> sorted(Collection<? extends T> items,
			java.util.function.Function<T, String> name) {
		List<T> list = new ArrayList<>(items == null ? List.of() : items);
		list.sort(Comparator.comparing((T t) -> name.apply(t) == null ? "" : name.apply(t),
				String.CASE_INSENSITIVE_ORDER));
		return list;
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}
}
