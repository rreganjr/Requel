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
package com.rreganjr.requel.service.query;

import static com.rreganjr.requel.service.api.dto.TraceGapDto.*;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalContainer;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.GoalTraceDto;
import com.rreganjr.requel.service.api.dto.TraceGapDto;
import com.rreganjr.requel.service.api.dto.TraceabilityCoverageDto;
import com.rreganjr.requel.service.api.dto.TraceabilityDto;

/**
 * #497: the goal matrix and the gaps for a project, from the links the model already has. Every
 * entity is visited once; nothing is written.
 */
@Service
@Transactional(readOnly = true)
public class TraceabilityService {

	private static final Comparator<EntityReferenceDto> BY_NAME = Comparator
			.comparing((EntityReferenceDto r) -> r.name() == null ? "" : r.name(), String.CASE_INSENSITIVE_ORDER)
			.thenComparing(EntityReferenceDto::id);

	/** #609: the constraint tag; without it no goal counts as a constraint. */
	private com.rreganjr.requel.tagging.TagRepository tagRepository;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setTagRepository(com.rreganjr.requel.tagging.TagRepository tagRepository) {
		this.tagRepository = tagRepository;
	}

	public TraceabilityDto traceability(Project project) {
		return traceability(project, KINDS);
	}

	/**
	 * #586: the same, keeping only the gaps of the given kinds; the goals always come back whole.
	 *
	 * @param kinds the gap kinds to keep, such as {@link TraceGapDto#parseKinds(String)} gives
	 */
	public TraceabilityDto traceability(Project project, java.util.Collection<String> kinds) {
		List<GoalTraceDto> goals = new ArrayList<>();
		Map<UseCase, List<ModelRelationship>> citing = relationshipsByUseCase(project);
		Map<Long, String> statuses = goalStatuses(project);
		for (Goal goal : byId(project.getGoals(), Goal::getId)) {
			List<EntityReferenceDto> stakeholders = new ArrayList<>();
			List<EntityReferenceDto> actors = new ArrayList<>();
			List<EntityReferenceDto> stories = new ArrayList<>();
			List<EntityReferenceDto> useCases = new ArrayList<>();
			for (GoalContainer referer : goal.getReferers()) {
				if (referer instanceof Stakeholder s) {
					stakeholders.add(ref("Stakeholder", s.getId(), s.getDisplayName(), s));
				} else if (referer instanceof Actor a) {
					actors.add(ref("Actor", a.getId(), a.getName(), a));
				} else if (referer instanceof Story s) {
					stories.add(ref("Story", s.getId(), s.getName(), s));
				} else if (referer instanceof UseCase u) {
					useCases.add(ref("UseCase", u.getId(), u.getName(), u));
				}
			}
			stakeholders.sort(BY_NAME);
			actors.sort(BY_NAME);
			stories.sort(BY_NAME);
			useCases.sort(BY_NAME);
			List<EntityReferenceDto> elements = new ArrayList<>();
			List<EntityReferenceDto> relationships = new ArrayList<>();
			Set<Object> seen = new HashSet<>();
			for (GoalContainer referer : goal.getReferers()) {
				if (referer instanceof UseCase u) {
					for (ModelRelationship r : citing.getOrDefault(u, List.of())) {
						if (seen.add(r)) {
							relationships.add(ref("ModelRelationship", r.getId(), r.getName(), r));
						}
						for (Object end : java.util.Arrays.asList(r.getFrom(), r.getTo())) {
							if (end instanceof SolutionElement e && seen.add(e)) {
								elements.add(ref("SolutionElement", e.getId(), e.getName(), e));
							}
						}
					}
				}
			}
			elements.sort(BY_NAME);
			relationships.sort(BY_NAME);
			boolean realized = !stories.isEmpty() || !useCases.isEmpty();
			goals.add(new GoalTraceDto(goal.getId(), goal.getName(), realized, stakeholders, actors,
					stories, useCases, ProjectQueryController.keyOf(goal), elements, relationships,
					statuses.get(goal.getId())));
		}

		Map<String, List<EntityReferenceDto>> gaps = gaps(project, statuses, citing.keySet());
		List<TraceGapDto> flat = new ArrayList<>();
		for (String kind : KINDS) {
			if (kinds.contains(kind)) {
				gaps.get(kind).forEach(entity -> flat.add(new TraceGapDto(kind, entity)));
			}
		}
		return new TraceabilityDto(goals, flat, modeled(project));
	}

	/**
	 * #615: how many entities of each type the checks look at and how many of them have a gap, from
	 * the same checks as {@link #traceability} and without building the goal matrix. An entity with
	 * two kinds of gap counts once. Always one entry per type, in this order; a project with no
	 * solution model has 0 solution elements.
	 */
	public List<TraceabilityCoverageDto> summary(Project project) {
		Map<String, Set<Long>> withGaps = new HashMap<>();
		gaps(project, goalStatuses(project), relationshipsByUseCase(project).keySet()).values()
				.forEach(entities -> entities.forEach(entity -> withGaps
						.computeIfAbsent(entity.entityType(), type -> new HashSet<>()).add(entity.id())));
		Map<String, Integer> eligible = new java.util.LinkedHashMap<>();
		eligible.put("Goal", project.getGoals().size());
		eligible.put("UseCase", project.getUseCases().size());
		eligible.put("SolutionElement", project.getSolutionElements().size());
		eligible.put("Stakeholder", checkedStakeholders(project).size());
		eligible.put("Actor", project.getActors().size());
		eligible.put("Scenario", project.getScenarios().size());
		eligible.put("Story", project.getStories().size());
		return eligible.entrySet().stream().map(e -> new TraceabilityCoverageDto(e.getKey(), e.getValue(),
				withGaps.getOrDefault(e.getKey(), Set.of()).size())).toList();
	}

	/** Each goal's {@link GoalTraceDto#status()}, by the goal's id. */
	private Map<Long, String> goalStatuses(Project project) {
		Set<Long> constraints = constraintGoalIds(project);
		Map<Long, String> statuses = new HashMap<>();
		for (Goal goal : project.getGoals()) {
			statuses.put(goal.getId(), realizedDirectly(goal) ? GoalTraceDto.REALIZED
					: constraints.contains(goal.getId()) ? GoalTraceDto.CONSTRAINT
					: realizedThroughRefiningGoals(goal) ? GoalTraceDto.THROUGH_REFINING_GOALS
					: GoalTraceDto.NOT_REALIZED);
		}
		return statuses;
	}

	private static boolean realizedDirectly(Goal goal) {
		return goal.getReferers().stream().anyMatch(r -> r instanceof Story || r instanceof UseCase);
	}

	/** #609: an assistant is a stakeholder so it can annotate; it never owns goals, so isn't checked. */
	private static List<Stakeholder> checkedStakeholders(Project project) {
		return byId(project.getStakeholders(), Stakeholder::getId).stream()
				.filter(s -> !(s instanceof com.rreganjr.requel.project.UserStakeholder us
						&& com.rreganjr.platform.identity.User.isAssistant(us.getUser())))
				.toList();
	}

	private static boolean modeled(Project project) {
		return !project.getSolutionElements().isEmpty();
	}

	/**
	 * Every gap in the project, by kind, each kind's in creation order. The one place the checks are
	 * made: the detail and the summary (#615) both read it.
	 *
	 * @param statuses each goal's status, by id
	 * @param cited    the use cases a model relationship cites
	 */
	private static Map<String, List<EntityReferenceDto>> gaps(Project project, Map<Long, String> statuses,
			Set<UseCase> cited) {
		Map<String, List<EntityReferenceDto>> gaps = new HashMap<>();
		KINDS.forEach(kind -> gaps.put(kind, new ArrayList<>()));

		for (Goal goal : byId(project.getGoals(), Goal::getId)) {
			if (GoalTraceDto.NOT_REALIZED.equals(statuses.get(goal.getId()))) {
				gaps.get(GOAL_NOT_REALIZED).add(ref("Goal", goal.getId(), goal.getName(), goal));
			}
		}

		Set<Actor> usedActors = usedActors(project);
		for (Actor actor : byId(project.getActors(), Actor::getId)) {
			if (!usedActors.contains(actor)) {
				gaps.get(ACTOR_NOT_USED).add(ref("Actor", actor.getId(), actor.getName(), actor));
			}
		}

		for (Story story : byId(project.getStories(), Story::getId)) {
			if (story.getGoals().isEmpty()) {
				gaps.get(STORY_WITHOUT_GOAL).add(ref("Story", story.getId(), story.getName(), story));
			}
			if (story.getReferers().stream().noneMatch(UseCase.class::isInstance)) {
				gaps.get(STORY_NOT_IN_USE_CASE).add(ref("Story", story.getId(), story.getName(), story));
			}
		}

		for (UseCase useCase : byId(project.getUseCases(), UseCase::getId)) {
			if (useCase.getGoals().isEmpty()) {
				gaps.get(USE_CASE_WITHOUT_GOAL).add(ref("UseCase", useCase.getId(), useCase.getName(), useCase));
			}
		}

		Set<Scenario> reached = scenariosReachedByUseCases(project);
		for (Scenario scenario : byId(project.getScenarios(), Scenario::getId)) {
			if (!reached.contains(scenario)) {
				gaps.get(SCENARIO_NOT_IN_USE_CASE).add(ref("Scenario", scenario.getId(), scenario.getName(), scenario));
			}
		}

		for (Stakeholder stakeholder : checkedStakeholders(project)) {
			if (stakeholder.getGoals().isEmpty()) {
				gaps.get(STAKEHOLDER_WITHOUT_GOAL).add(
						ref("Stakeholder", stakeholder.getId(), stakeholder.getDisplayName(), stakeholder));
			}
		}

		if (modeled(project)) {
			for (UseCase useCase : byId(project.getUseCases(), UseCase::getId)) {
				if (!cited.contains(useCase)) {
					gaps.get(USE_CASE_NOT_REALIZED).add(ref("UseCase", useCase.getId(), useCase.getName(), useCase));
				}
			}
			Set<SolutionElement> covered = coveredElements(project);
			for (SolutionElement element : byId(project.getSolutionElements(), SolutionElement::getId)) {
				if (!covered.contains(element)) {
					gaps.get(ELEMENT_WITHOUT_USE_CASE).add(
							ref("SolutionElement", element.getId(), element.getName(), element));
				}
			}
		}

		return gaps;
	}

	/**
	 * #609: true when a goal that refines this one, directly or through other refining goals, is
	 * realized by a story or a use case.
	 */
	private static boolean realizedThroughRefiningGoals(Goal goal) {
		Set<Goal> seen = new HashSet<>();
		java.util.Deque<Goal> todo = new java.util.ArrayDeque<>();
		todo.add(goal);
		seen.add(goal);
		while (!todo.isEmpty()) {
			Goal current = todo.poll();
			for (com.rreganjr.requel.project.GoalRelation relation : current.getRelationsToThisGoal()) {
				if (relation.getRelationType() != com.rreganjr.requel.project.GoalRelationType.Refines) {
					continue;
				}
				Goal refining = relation.getFromGoal();
				if (refining == null || !seen.add(refining)) {
					continue;
				}
				if (realizedDirectly(refining)) {
					return true;
				}
				todo.add(refining);
			}
		}
		return false;
	}

	/** #609: the ids of the goals tagged constraint, by a project tag or a global one. */
	private Set<Long> constraintGoalIds(Project project) {
		Set<Long> ids = new HashSet<>();
		if (tagRepository == null) {
			return ids;
		}
		for (Long scope : java.util.Arrays.asList(project.getId(), null)) {
			com.rreganjr.requel.tagging.Tag tag = tagRepository.findTag(scope, null, "constraint");
			if (tag != null) {
				ids.addAll(tagRepository.findTaggedIds(tag.getId(), "Goal"));
			}
		}
		return ids;
	}

	/** #586: each use case with the relationships citing it, in the relationships' end order. */
	private static Map<UseCase, List<ModelRelationship>> relationshipsByUseCase(Project project) {
		Map<UseCase, List<ModelRelationship>> citing = new HashMap<>();
		List<ModelRelationship> relationships = new ArrayList<>(project.getModelRelationships());
		relationships.sort(Comparator.comparing(ModelRelationship::getId,
				Comparator.nullsLast(Comparator.naturalOrder())));
		for (ModelRelationship relationship : relationships) {
			for (UseCase useCase : relationship.getUseCases()) {
				citing.computeIfAbsent(useCase, u -> new ArrayList<>()).add(relationship);
			}
		}
		return citing;
	}

	/**
	 * #586: the elements that realize a use case: each solution-element end of a relationship
	 * citing one, and every element above it, as C4 rolls relationships up. Credit flows up only,
	 * so a covered component doesn't cover its modules.
	 */
	private static Set<SolutionElement> coveredElements(Project project) {
		Set<SolutionElement> covered = new HashSet<>();
		for (ModelRelationship relationship : project.getModelRelationships()) {
			if (relationship.getUseCases().isEmpty()) {
				continue;
			}
			for (Object end : java.util.Arrays.asList(relationship.getFrom(), relationship.getTo())) {
				if (end instanceof SolutionElement element) {
					SolutionElement e = element;
					while (e != null && covered.add(e)) { // stop at one already covered: its parents are too
						e = e.getParent();
					}
				}
			}
		}
		return covered;
	}

	/**
	 * Actors a story or use case lists or has as primary actor, or a step or scenario names as who
	 * does it (#468).
	 */
	private static Set<Actor> usedActors(Project project) {
		Set<Actor> used = new HashSet<>();
		for (Story story : project.getStories()) {
			used.addAll(story.getActors());
			if (story.getPrimaryActor() != null) { // #630: counted as a use on the Actors list
				used.add(story.getPrimaryActor());
			}
		}
		for (UseCase useCase : project.getUseCases()) {
			used.addAll(useCase.getActors());
			if (useCase.getPrimaryActor() != null) {
				used.add(useCase.getPrimaryActor());
			}
		}
		for (Scenario scenario : project.getScenarios()) {
			if (scenario.getActor() != null) {
				used.add(scenario.getActor());
			}
			for (Step step : scenario.getSteps()) {
				if (step.getActor() != null) {
					used.add(step.getActor());
				}
			}
		}
		return used;
	}

	/**
	 * The scenarios a use case reaches: its main and additional scenarios, and every scenario
	 * those use as a step, at any depth. The visited set stops a cycle.
	 */
	private static Set<Scenario> scenariosReachedByUseCases(Project project) {
		Set<Scenario> reached = new HashSet<>();
		List<Scenario> todo = new ArrayList<>();
		for (UseCase useCase : project.getUseCases()) {
			if (useCase.getScenario() != null) {
				todo.add(useCase.getScenario());
			}
			todo.addAll(useCase.getAdditionalScenarios());
		}
		while (!todo.isEmpty()) {
			Scenario scenario = todo.remove(todo.size() - 1);
			if (reached.add(scenario)) {
				for (Step step : scenario.getSteps()) {
					if (step instanceof Scenario sub) {
						todo.add(sub);
					}
				}
			}
		}
		return reached;
	}

	private static <T> List<T> byId(Set<? extends T> entities, Function<T, Long> id) {
		List<T> sorted = new ArrayList<>(entities);
		sorted.sort(Comparator.comparing(id, Comparator.nullsLast(Comparator.naturalOrder())));
		return sorted;
	}

	private static EntityReferenceDto ref(String type, Long id, String name, Object entity) {
		return new EntityReferenceDto(type, id, name, ProjectQueryController.keyOf(entity)); // #542
	}
}
