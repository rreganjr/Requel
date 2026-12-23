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

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.ClassUtils;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.requel.gateway.ProjectContentTooLargeException;
import com.rreganjr.requel.gateway.ProjectContentTooLargeException.SectionSize;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.service.api.dto.ProjectModelDto;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.ActorModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.GoalModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.GoalRelationModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.ProjectModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.Ref;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.ScenarioModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.StepModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.StoryModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.TermModel;
import com.rreganjr.requel.service.api.dto.ProjectModelDto.UseCaseModel;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.tagging.Tag;
import com.rreganjr.requel.tagging.TagRepository;
import com.rreganjr.requel.tagging.TagToken;
import com.rreganjr.requel.tagging.spi.TaggableTypeRegistry;

/**
 * Issue #580: a project in the compact shape an agent building a model from it needs, the lean
 * sibling of {@link ProjectContentQueryService}. Each entity has its own id and key, relations
 * name the related entity by key and name, steps are inside their scenario with their role and
 * how they read, and there are no annotations, versions or stakeholders. The same character cap
 * applies; {@code entityTypes} narrows the read when a project is over it.
 */
@Service
@Transactional(readOnly = true)
public class ProjectModelQueryService {

	/** The entity types a read can be narrowed to, in read order. */
	public static final List<String> ENTITY_TYPES = List.of("goals", "actors", "stories",
			"useCases", "scenarios", "glossary", "solutionElements", "relationships");

	private final ProjectRepository projectRepository;
	private final CurrentUserResolver currentUserResolver;
	private final ObjectProvider<TagRepository> tagRepository;
	private final ObjectProvider<TaggableTypeRegistry> taggableTypeRegistry;
	private final int maxCharacters;

	public ProjectModelQueryService(ProjectRepository projectRepository,
			CurrentUserResolver currentUserResolver, ObjectProvider<TagRepository> tagRepository,
			ObjectProvider<TaggableTypeRegistry> taggableTypeRegistry,
			@Value("${" + ProjectContentQueryService.MAX_CHARACTERS_PROPERTY + ":400000}")
			int maxCharacters) {
		this.projectRepository = projectRepository;
		this.currentUserResolver = currentUserResolver;
		this.tagRepository = tagRepository;
		this.taggableTypeRegistry = taggableTypeRegistry;
		this.maxCharacters = Math.max(0, maxCharacters);
	}

	/**
	 * @param entityTypes a comma-separated subset of {@link #ENTITY_TYPES}, any case; null or blank
	 *                    for all
	 * @throws com.rreganjr.requel.project.exception.NoSuchProjectException when there is no such
	 *                                                                      project
	 * @throws AuthorizationException          when the caller cannot read the project
	 * @throws IllegalArgumentException        for an entity type not in {@link #ENTITY_TYPES}
	 * @throws ProjectContentTooLargeException when the read is over the cap
	 */
	public ProjectModelDto read(String projectName, String entityTypes) {
		Set<String> types = parseTypes(entityTypes);
		Project project = projectRepository.findProjectByName(projectName);
		if (!ProjectReadAccess.canRead(project, currentUserResolver.resolve())) {
			throw new AuthorizationException("You do not have access to this project.");
		}
		Build build = new Build();
		List<GoalModel> goals = types.contains("goals")
				? sorted(project.getGoals()).stream().map(build::goal).toList() : null;
		List<ActorModel> actors = types.contains("actors")
				? sorted(project.getActors()).stream().map(build::actor).toList() : null;
		List<StoryModel> stories = types.contains("stories")
				? sorted(project.getStories()).stream().map(build::story).toList() : null;
		List<UseCaseModel> useCases = types.contains("useCases")
				? sorted(project.getUseCases()).stream().map(build::useCase).toList() : null;
		List<ScenarioModel> scenarios = null;
		if (types.contains("scenarios")) {
			List<Scenario> all = new ArrayList<>();
			ProjectContentQueryService.collectScenariosAndSteps(project, all, new ArrayList<>());
			scenarios = sorted(all).stream().map(build::scenario).toList();
		}
		List<TermModel> glossary = types.contains("glossary")
				? sorted(project.getGlossaryTerms()).stream().map(build::term).toList() : null;

		List<ProjectModelDto.SolutionElementModel> solutionElements = types.contains("solutionElements")
				? com.rreganjr.requel.project.SolutionElements.inTreeOrder(project.getSolutionElements())
						.stream().map(build::solutionElement).toList()
				: null;

		List<ProjectModelDto.RelationshipModel> relationships = types.contains("relationships")
				? project.getModelRelationships().stream()
						.sorted(com.rreganjr.requel.project.ModelRelationship.BY_ENDS)
						.map(build::relationship).toList()
				: null;

		int characters = build.totalCharacters();
		if (maxCharacters > 0 && characters > maxCharacters) {
			throw new ProjectContentTooLargeException(project.getName(), characters, maxCharacters,
					build.sections(), "Retry with entityTypes naming fewer of "
							+ String.join(", ", ENTITY_TYPES) + ".");
		}
		return new ProjectModelDto(new ProjectModel(project.getName(), project.getText()),
				characters, maxCharacters, goals, actors, stories, useCases, scenarios, glossary,
				solutionElements, relationships);
	}

	/** @throws IllegalArgumentException naming each type not in {@link #ENTITY_TYPES} */
	static Set<String> parseTypes(String entityTypes) {
		if (entityTypes == null || entityTypes.isBlank()) {
			return new LinkedHashSet<>(ENTITY_TYPES);
		}
		Map<String, String> byLowerCase = new LinkedHashMap<>();
		ENTITY_TYPES.forEach(t -> byLowerCase.put(t.toLowerCase(Locale.ROOT), t));
		Set<String> types = new LinkedHashSet<>();
		List<String> unknown = new ArrayList<>();
		for (String part : entityTypes.split(",")) {
			String type = part.trim();
			if (type.isEmpty()) {
				continue;
			}
			String known = byLowerCase.get(type.toLowerCase(Locale.ROOT));
			if (known == null) {
				unknown.add(type);
			} else {
				types.add(known);
			}
		}
		if (!unknown.isEmpty()) {
			throw new IllegalArgumentException("Unknown entityTypes: " + String.join(", ", unknown)
					+ " (expected " + String.join(", ", ENTITY_TYPES) + ")");
		}
		return types;
	}

	private static <T extends ProjectOrDomainEntity> List<T> sorted(Collection<T> entities) {
		List<T> list = new ArrayList<>(entities == null ? List.of() : entities);
		list.sort(Comparator.comparing(ProjectOrDomainEntity::getId,
				Comparator.nullsLast(Comparator.naturalOrder())));
		return list;
	}

	/** A related entity by key and name, or null for none. */
	static Ref ref(Object entity) {
		if (entity == null) {
			return null;
		}
		String name = entity instanceof Scenario s ? s.getName()
				: entity instanceof Step s ? s.getName()
				: entity instanceof Goal g ? g.getName()
				: entity instanceof Actor a ? a.getName()
				: entity instanceof Story s ? s.getName()
				: entity instanceof UseCase u ? u.getName()
				: entity instanceof GlossaryTerm t ? t.getName()
				: entity instanceof com.rreganjr.requel.project.SolutionElement e ? e.getName()
				: entity instanceof com.rreganjr.requel.project.ModelRelationship r ? r.getName()
				: String.valueOf(entity);
		return new Ref(ProjectQueryController.keyOf(entity), name);
	}

	private static <T extends ProjectOrDomainEntity> List<Ref> refs(Collection<T> entities) {
		return sorted(entities).stream().map(ProjectModelQueryService::ref).toList();
	}

	/** One read's models, with the character tally per section for the cap. */
	private final class Build {

		private final Map<String, int[]> tallies = new LinkedHashMap<>();

		Build() {
			ENTITY_TYPES.forEach(t -> tallies.put(t, new int[2]));
		}

		GoalModel goal(Goal g) {
			count("goals", g.getName(), g.getText());
			List<GoalRelationModel> relations = g.getRelationsFromThisGoal().stream()
					.sorted(Comparator.comparing((GoalRelation r) -> r.getToGoal() != null
							? r.getToGoal().getId() : null, Comparator.nullsLast(Comparator.naturalOrder())))
					.map(r -> {
						Ref to = ref(r.getToGoal());
						return new GoalRelationModel(r.getRelationType() != null
								? r.getRelationType().name() : null, to != null ? to.key() : null,
								to != null ? to.name() : null);
					})
					.toList();
			return new GoalModel(g.getId(), ProjectQueryController.keyOf(g), g.getName(),
					g.getText(), tags(g), relations);
		}

		ActorModel actor(Actor a) {
			count("actors", a.getName(), a.getText());
			return new ActorModel(a.getId(), ProjectQueryController.keyOf(a), a.getName(),
					a.getText(), tags(a), refs(a.getGoals()),
					a.getKind() == com.rreganjr.requel.project.ActorKind.SYSTEM ? a.getKind().name() : null);
		}

		StoryModel story(Story s) {
			count("stories", s.getName(), s.getText());
			return new StoryModel(s.getId(), ProjectQueryController.keyOf(s), s.getName(),
					s.getText(), tags(s), s.getStoryType() != null ? s.getStoryType().name() : null,
					refs(s.getGoals()), refs(s.getActors()),
					s.getScenarios().stream().map(ProjectModelQueryService::ref).toList());
		}

		UseCaseModel useCase(UseCase u) {
			count("useCases", u.getName(), u.getText());
			return new UseCaseModel(u.getId(), ProjectQueryController.keyOf(u), u.getName(),
					u.getText(), tags(u), ref(u.getPrimaryActor()), ref(u.getScenario()),
					refs(u.getAdditionalScenarios()), refs(u.getGoals()), refs(u.getActors()),
					refs(u.getStories()));
		}

		ScenarioModel scenario(Scenario s) {
			count("scenarios", s.getName(), s.getText());
			List<StepModel> steps = new ArrayList<>();
			for (Step step : s.getSteps()) {
				add("scenarios", 0, step.getName());
				// Only a primary-actor step needs "reads": the others carry their actor already
				// (NAMED) or read "the system" (SYSTEM), and a step with no role reads as its name.
				String reads = step.getActorRole() == com.rreganjr.requel.project.ActorRole.PRIMARY_ACTOR
						? StepNames.display(step) : null;
				steps.add(new StepModel(ProjectQueryController.keyOf(step), step.getName(),
						ProjectQueryController.actorRoleOf(step), ref(step.getActor()), reads,
						step instanceof Scenario sub ? ref(sub) : null));
			}
			return new ScenarioModel(s.getId(), ProjectQueryController.keyOf(s), s.getName(),
					s.getText(), tags(s), s.getType() != null ? s.getType().name() : null,
					ProjectQueryController.actorRoleOf(s), ref(s.getActor()), steps);
		}

		ProjectModelDto.SolutionElementModel solutionElement(
				com.rreganjr.requel.project.SolutionElement e) {
			count("solutionElements", e.getName(), e.getText());
			return new ProjectModelDto.SolutionElementModel(e.getId(), ProjectQueryController.keyOf(e),
					e.getName(), e.getText(), tags(e), e.getKind().name(), ref(e.getParent()),
					e.getTechnology(), e.isExternal() ? Boolean.TRUE : null);
		}

		ProjectModelDto.RelationshipModel relationship(com.rreganjr.requel.project.ModelRelationship r) {
			count("relationships", r.getName(), r.getText());
			return new ProjectModelDto.RelationshipModel(r.getId(), ProjectQueryController.keyOf(r),
					r.getText(), tags(r), ref(r.getFrom()), ref(r.getTo()), r.getTechnology(),
					r.getUseCases().stream()
							.sorted(java.util.Comparator.comparing(UseCase::getName,
									java.util.Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
							.map(ProjectModelQueryService::ref).toList());
		}

		TermModel term(GlossaryTerm t) {
			count("glossary", t.getName(), t.getText());
			return new TermModel(t.getId(), ProjectQueryController.keyOf(t), t.getName(),
					t.getText(), tags(t), ref(t.getCanonicalTerm()));
		}

		/** Sorted {@code category:value} tokens; empty without the tagging module. */
		private List<String> tags(ProjectOrDomainEntity entity) {
			TagRepository tags = tagRepository.getIfAvailable();
			TaggableTypeRegistry registry = taggableTypeRegistry.getIfAvailable();
			if (tags == null || registry == null || entity.getId() == null) {
				return List.of();
			}
			String discriminator = registry.resolveDiscriminator(ClassUtils.getUserClass(entity))
					.orElse(null);
			if (discriminator == null) {
				return List.of();
			}
			List<Tag> found = tags.findTagsOnEntity(discriminator, entity.getId());
			if (found == null || found.isEmpty()) {
				return List.of();
			}
			return found.stream()
					.map(t -> new TagToken(t.getCategory(), t.getValue(), null).toToken())
					.sorted()
					.toList();
		}

		private void count(String section, String name, String text) {
			add(section, 1, name);
			add(section, 0, text);
		}

		private void add(String section, int entities, String text) {
			int[] tally = tallies.get(section);
			tally[0] += entities;
			tally[1] += text != null ? text.length() : 0;
		}

		int totalCharacters() {
			return tallies.values().stream().mapToInt(t -> t[1]).sum();
		}

		Map<String, SectionSize> sections() {
			Map<String, SectionSize> sizes = new LinkedHashMap<>();
			tallies.forEach((section, t) -> sizes.put(section, new SectionSize(t[0], t[1])));
			return sizes;
		}
	}
}
