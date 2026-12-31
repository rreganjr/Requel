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
package com.rreganjr.requel.project.impl.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElements;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.impl.DomainImpl;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * Removes a domain and everything in it (#514), when a newer version of its file replaces it.
 *
 * <p>
 * Not {@code DeleteProject}: that runs project commands and clears stakeholders, stores and
 * annotations a domain doesn't have. A domain's entities only point at each other, so they are
 * all removed in one flush. Every collection on the domain is cleared first, so nothing still
 * managed cascades a persist onto a removed entity, and the entities are removed so that what
 * points at something goes before it: model relationships, solution elements from the deepest up,
 * stakeholders (#645), use cases, stories, scenarios, steps, actors, goal
 * relations, goals, synonyms, terms, then the domain. Join rows go with the entity that owns
 * them; Hibernate deletes those before any entity. Tags are by type and id, with no mapping from
 * the entity side, so they are deleted in SQL first.
 */
@Component
public class DomainRemover {

	/** The tagging registry's names for the taggable types a domain holds. */
	private static final Map<Class<?>, String> TAGGABLE_TYPES = Map.of(Goal.class, "Goal",
			Actor.class, "Actor", Story.class, "Story", Scenario.class, "Scenario", UseCase.class,
			"UseCase", NonUserStakeholder.class, "NonUserStakeholder", SolutionElement.class,
			"SolutionElement", ModelRelationship.class, "ModelRelationship");

	@PersistenceContext
	private EntityManager entityManager;

	@Transactional(propagation = Propagation.MANDATORY)
	public void remove(DomainImpl domain) {
		removeTags(domain);

		List<DomainQuestion> questions = new ArrayList<>(domain.getQuestions());
		List<UseCase> useCases = new ArrayList<>(domain.getUseCases());
		List<Story> stories = new ArrayList<>(domain.getStories());
		List<Scenario> scenarios = new ArrayList<>(domain.getScenarios());
		Set<Step> steps = new LinkedHashSet<>();
		for (Scenario scenario : scenarios) {
			for (Step step : scenario.getSteps()) {
				if (!(step instanceof Scenario)) {
					steps.add(step);
				}
			}
		}
		List<Actor> actors = new ArrayList<>(domain.getActors());
		List<Goal> goals = new ArrayList<>(domain.getGoals());
		Set<GoalRelation> relations = new LinkedHashSet<>();
		for (Goal goal : goals) {
			relations.addAll(goal.getRelationsFromThisGoal());
			relations.addAll(goal.getRelationsToThisGoal());
		}
		List<GlossaryTerm> terms = new ArrayList<>(domain.getGlossaryTerms());
		// a synonym points at its canonical term, so it goes first
		terms.sort(Comparator.comparing(term -> term.getCanonicalTerm() == null));

		List<ModelRelationship> relationships = new ArrayList<>(domain.getModelRelationships());
		relationships.forEach(relationship -> relationship.getUseCases().clear());
		List<SolutionElement> elements = new ArrayList<>(domain.getSolutionElements());
		elements.sort(Comparator.comparingInt(SolutionElements::depthOf).reversed());
		List<Stakeholder> stakeholders = new ArrayList<>(domain.getStakeholders());

		domain.getQuestions().clear();
		domain.getModelRelationships().clear();
		domain.getSolutionElements().clear();
		domain.getStakeholders().clear();
		domain.getUseCases().clear();
		domain.getStories().clear();
		domain.getScenarios().clear();
		domain.getActors().clear();
		domain.getGoals().clear();
		domain.getGlossaryTerms().clear();

		// a question an option raises points at that option, so the deepest go first; each
		// question takes its options with it
		questions.sort(Comparator.comparingInt(DomainRemover::depth).reversed());
		questions.forEach(entityManager::remove);
		relationships.forEach(entityManager::remove);
		elements.forEach(entityManager::remove);
		stakeholders.forEach(entityManager::remove);
		useCases.forEach(entityManager::remove);
		stories.forEach(entityManager::remove);
		scenarios.forEach(entityManager::remove);
		steps.forEach(entityManager::remove);
		actors.forEach(entityManager::remove);
		relations.forEach(entityManager::remove);
		goals.forEach(entityManager::remove);
		terms.forEach(entityManager::remove);
		entityManager.remove(domain);
		entityManager.flush();
	}

	private static int depth(DomainQuestion question) {
		int depth = 0;
		DomainOption parent = question.getParentOption();
		while (parent != null) {
			depth++;
			parent = parent.getQuestion().getParentOption();
		}
		return depth;
	}

	private void removeTags(DomainImpl domain) {
		Long domainId = domain.getId();
		for (Map.Entry<Class<?>, String> type : TAGGABLE_TYPES.entrySet()) {
			List<Long> ids = new ArrayList<>();
			for (Object entity : domain.getProjectEntities()) {
				if (type.getKey().isInstance(entity) && !(type.getKey() == Scenario.class
						&& !(entity instanceof Scenario))) {
					ids.add(((com.rreganjr.requel.project.ProjectOrDomainEntity) entity).getId());
				}
			}
			if (!ids.isEmpty()) {
				entityManager.createNativeQuery(
						"DELETE FROM tag_taggable WHERE taggable_type = :type AND taggable_id IN (:ids)")
						.setParameter("type", type.getValue()).setParameter("ids", ids).executeUpdate();
			}
		}
		entityManager.createNativeQuery(
				"DELETE FROM tag_taggable WHERE tag_id IN (SELECT id FROM tag WHERE project_id = :domain)")
				.setParameter("domain", domainId).executeUpdate();
		entityManager.createNativeQuery("DELETE FROM tag WHERE project_id = :domain")
				.setParameter("domain", domainId).executeUpdate();
	}
}
