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
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.identity.User;
import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorContainer;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainBundleMember.DomainEntityType;
import com.rreganjr.requel.project.ExternalSource;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalContainer;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.GoalRelationType;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ModelRelationshipEnds;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProvenanceStore;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SourceLinkRelation;
import com.rreganjr.requel.project.SourceLinks;
import com.rreganjr.requel.project.StakeholderAuthorizationChecker;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryContainer;
import com.rreganjr.requel.project.TextEntity;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.AddActorToActorContainerCommand;
import com.rreganjr.requel.project.command.AddGoalToGoalContainerCommand;
import com.rreganjr.requel.project.command.AddScenarioToStoryCommand;
import com.rreganjr.requel.project.command.AddScenarioToUseCaseCommand;
import com.rreganjr.requel.project.command.AddStoryToStoryContainerCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditGoalRelationCommand;
import com.rreganjr.requel.project.command.EditModelRelationshipCommand;
import com.rreganjr.requel.project.command.EditNonUserStakeholderCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditSolutionElementCommand;
import com.rreganjr.requel.project.command.EditStoryCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.SetPrimaryScenarioOnUseCaseCommand;
import com.rreganjr.requel.project.impl.ActorImpl;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;
import com.rreganjr.requel.project.impl.GoalImpl;
import com.rreganjr.requel.project.impl.ModelRelationshipImpl;
import com.rreganjr.requel.project.impl.NonUserStakeholderImpl;
import com.rreganjr.requel.project.impl.ProvenanceEntityTypes;
import com.rreganjr.requel.project.impl.ScenarioImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;
import com.rreganjr.requel.project.impl.StoryImpl;
import com.rreganjr.requel.project.impl.UseCaseImpl;
import com.rreganjr.requel.tagging.TagImportHandler;
import com.rreganjr.validator.EntityValidationException;

/**
 * #515: copies a domain bundle (an option's entities, or #516's base set) into a project.
 *
 * <p>
 * Each domain entity is matched to a project entity of the same type by name, as the project's
 * own unique-name checks match. A missing one is created through its edit command, with what it
 * needs to exist (a use case's primary actor and scenarios, a scenario's steps and sub-scenarios, a
 * story's primary actor). An existing one is linked and its gaps are filled: a blank description,
 * an actor's kind when nobody has chosen one (#611),
 * the actors, goals and stories it lacks, goal relations it lacks between goals the project has,
 * a use case's other scenarios (#720), the steps of a scenario that has none, and the domain entity's
 * tags. Nothing is overwritten, reordered or removed, and a use case's primary actor is never changed.
 *
 * <p>
 * #720: a link the domain has is made once the project has both its ends, whichever came first: a goal of
 * the bundle is added to the stakeholders, actors, stories and use cases that list it in the domain,
 * whether or not they are in the bundle too. Two goals that have a relation keep it, whatever its type.
 *
 * <p>
 * #581: a project scenario that has steps other than the domain scenario's (by name, role and
 * named actor, in order) keeps its steps; the pair is reported in {@link CopyResult#differing()}
 * so the caller can ask, through {@link DomainQuestionRaiser#raiseDifferingSteps}, whether to use
 * the domain's steps ({@link #replaceSteps}).
 *
 * <p>
 * #645: a solution element is matched by name under its parent, and brings the elements it sits in; a
 * stakeholder without an account by name; a relationship by its two ends, since a project has one per
 * direction. A relationship brings no end: one the project hasn't, after the rest is copied, refuses the
 * whole bundle.
 *
 * <p>
 * Each entity it creates is linked, through #272's provenance, to the source
 * {@value #SOURCE_SYSTEM}/{@code <domain key>} with the caller's fragment.
 *
 * <p>
 * Runs inside the caller's command and transaction; the caller has checked {@code Edit} on each
 * type the bundle may create (the nested edit commands check again).
 */
@Component
public class DomainBundleCopier {

	/** The provenance system a domain's entities are recorded under. */
	public static final String SOURCE_SYSTEM = "requel-domain";

	/** The tagging registry's names for the taggable types. */
	private static final Map<Class<?>, String> TAGGABLE = Map.of(Goal.class, "Goal", Actor.class,
			"Actor", Story.class, "Story", Scenario.class, "Scenario", UseCase.class, "UseCase",
			NonUserStakeholder.class, "NonUserStakeholder", SolutionElement.class, "SolutionElement",
			ModelRelationship.class, "ModelRelationship");

	private static final Map<DomainEntityType, Class<?>> IMPL = Map.of(DomainEntityType.GOAL,
			GoalImpl.class, DomainEntityType.ACTOR, ActorImpl.class, DomainEntityType.STORY,
			StoryImpl.class, DomainEntityType.USE_CASE, UseCaseImpl.class, DomainEntityType.SCENARIO,
			ScenarioImpl.class, DomainEntityType.GLOSSARY_TERM, GlossaryTermImpl.class,
			DomainEntityType.STAKEHOLDER, NonUserStakeholderImpl.class, DomainEntityType.SOLUTION_ELEMENT,
			SolutionElementImpl.class, DomainEntityType.MODEL_RELATIONSHIP, ModelRelationshipImpl.class);

	/**
	 * What a copy did: the project entities it created and the existing ones it linked, each in
	 * the order it reached them.
	 */
	public record CopyResult(List<ProjectOrDomainEntity> created, List<ProjectOrDomainEntity> linked,
			List<DifferingSteps> differing) {
	}

	/** #581: a project scenario whose steps differ from those of the domain scenario of its name. */
	public record DifferingSteps(Scenario projectScenario, Scenario domainScenario) {
	}

	private final ProjectRepository projectRepository;
	private final ProjectCommandFactory commands;
	private final CommandHandler commandHandler;
	private final ObjectProvider<ProvenanceStore> provenanceStore;
	private final ObjectProvider<TagImportHandler> tagImportHandler;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	public DomainBundleCopier(ProjectRepository projectRepository, ProjectCommandFactory commands,
			CommandHandler commandHandler, ObjectProvider<ProvenanceStore> provenanceStore,
			ObjectProvider<TagImportHandler> tagImportHandler) {
		this.projectRepository = projectRepository;
		this.commands = commands;
		this.commandHandler = commandHandler;
		this.provenanceStore = provenanceStore;
		this.tagImportHandler = tagImportHandler;
	}

	/**
	 * The entity types a copy of {@code members} may create, with what they bring: a use case its
	 * primary actor and scenarios, a scenario its steps' actors, a story its primary actor. As the class
	 * their {@code Edit} permission is on: a stakeholder's is Stakeholder (#645).
	 */
	public static Set<Class<?>> typesCreatedBy(Collection<DomainBundleMember> members) {
		Set<Class<?>> types = new LinkedHashSet<>();
		for (DomainBundleMember member : members) {
			types.add(ProvenanceEntityTypes.permissionType(member.entityType().entityClass()));
			switch (member.entityType()) {
			case USE_CASE -> {
				types.add(Actor.class);
				types.add(Scenario.class);
			}
			case STORY, SCENARIO -> types.add(Actor.class);
			default -> {
			}
			}
		}
		return types;
	}

	/**
	 * Copy {@code members} of {@code domain} into {@code project}.
	 *
	 * @param fragment
	 *            the provenance fragment for what this copy creates ({@code <version>/<option ref>}
	 *            for an option)
	 */
	public CopyResult copy(Project project, Domain domain, Collection<DomainBundleMember> members,
			String fragment, User by) throws Exception {
		// The caller's project may be detached (a gateway command's), and nested commands read its
		// stakeholders; work on the managed one.
		project = EntityProxyInterceptor.unwrap(projectRepository.get(project));
		by = EntityProxyInterceptor.unwrap(projectRepository.get(by));
		Copy copy = new Copy(project, domain, by);
		List<Object> sources = new ArrayList<>();
		for (DomainEntityType type : DomainEntityType.values()) {
			for (DomainBundleMember member : members) {
				if (member.entityType() == type) {
					Object entity = entityManager.find(IMPL.get(type), member.entityId());
					if (entity != null) {
						sources.add(entity);
						copy.arrived.add(real(entity));
					}
				}
			}
		}
		// Terms and actors first: stories, steps and use cases name actors.
		for (Object source : sources) {
			if (source instanceof GlossaryTerm term) {
				copy.term(term);
			}
		}
		for (Object source : sources) {
			if (source instanceof Actor actor) {
				copy.actor(actor);
			}
		}
		for (Object source : sources) {
			if (source instanceof Goal goal) {
				copy.goal(goal);
			}
		}
		for (Object source : sources) {
			if (source instanceof Story story) {
				copy.story(story);
			}
		}
		for (Object source : sources) {
			if (source instanceof Scenario scenario) {
				copy.scenario(scenario);
			}
		}
		for (Object source : sources) {
			if (source instanceof UseCase useCase) {
				copy.useCase(useCase);
			}
		}
		for (Object source : sources) {
			if (source instanceof NonUserStakeholder stakeholder) {
				copy.stakeholder(stakeholder);
			}
		}
		for (Object source : sources) {
			if (source instanceof SolutionElement element) {
				copy.element(element);
			}
		}
		// Last: a relationship names actors, elements and use cases.
		for (Object source : sources) {
			if (source instanceof ModelRelationship relationship) {
				copy.relationship(relationship);
			}
		}
		copy.links();
		copy.tags();
		copy.provenance(domain, fragment);
		return new CopyResult(List.copyOf(copy.created), List.copyOf(copy.linked),
				List.copyOf(copy.differing));
	}

	/**
	 * #581: give {@code projectScenario} the steps of {@code domainScenario}, in its order, with
	 * their roles and named actors. A step the project has by name is used as it is; the others
	 * (and a named actor the project lacks) are created. Steps that drop out stay in the project,
	 * as when a step is removed in the editor.
	 */
	public CopyResult replaceSteps(Project project, Domain domain, Scenario projectScenario,
			Scenario domainScenario, User by) throws Exception {
		project = EntityProxyInterceptor.unwrap(projectRepository.get(project));
		by = EntityProxyInterceptor.unwrap(projectRepository.get(by));
		Copy copy = new Copy(project, domain, by);
		Scenario target = EntityProxyInterceptor.unwrap(projectRepository.get(projectScenario));
		List<EditScenarioStepCommand> steps = new ArrayList<>();
		for (Step step : domainScenario.getSteps()) {
			steps.add(copy.stepCommand(step));
		}
		EditScenarioCommand command = commands.newEditScenarioCommand();
		command.setEditedBy(by);
		command.setProjectOrDomain(project);
		command.setScenario(target);
		command.setStepCommands(steps);
		commandHandler.execute(command);
		copy.provenance(domain, domain.getDomainVersion() + "/steps");
		return new CopyResult(List.copyOf(copy.created), List.copyOf(copy.linked),
				List.copyOf(copy.differing));
	}

	/**
	 * #581: the project's scenarios, named as one of the domain's, whose steps differ from it. A
	 * domain update (#516) asks about these, since the options a project chose aren't copied again.
	 */
	public List<DifferingSteps> differingScenarios(Project project, Domain domain) {
		Project target = EntityProxyInterceptor.unwrap(projectRepository.get(project));
		List<Scenario> scenarios = new ArrayList<>();
		for (ProjectOrDomainEntity entity : domain.getProjectEntities()) {
			Object real = org.hibernate.Hibernate.unproxy(EntityProxyInterceptor.unwrap(entity));
			if (real instanceof Scenario scenario) {
				scenarios.add(scenario);
			}
		}
		scenarios.sort(java.util.Comparator.comparing(Scenario::getName, String.CASE_INSENSITIVE_ORDER));
		List<DifferingSteps> differing = new ArrayList<>();
		for (Scenario source : scenarios) {
			Scenario existing = find(() -> projectRepository.findScenarioByProjectOrDomainAndName(target,
					source.getName()));
			if (existing != null && !existing.getSteps().isEmpty()
					&& !sameSteps(existing.getSteps(), source.getSteps())) {
				differing.add(new DifferingSteps(existing, source));
			}
		}
		return differing;
	}

	/**
	 * #611: give the project's actors, named as one of the domain's, the domain's kind where nobody
	 * has chosen one. A domain update (#516) calls this for every actor of the domain, since the
	 * options a project chose aren't copied again; nothing else about the actor changes.
	 */
	public void fillActorKinds(Project project, Domain domain, User by) throws Exception {
		Project target = EntityProxyInterceptor.unwrap(projectRepository.get(project));
		User editedBy = EntityProxyInterceptor.unwrap(projectRepository.get(by));
		List<Actor> actors = new ArrayList<>(domain.getActors());
		actors.sort(java.util.Comparator.comparing(Actor::getName, String.CASE_INSENSITIVE_ORDER));
		for (Actor source : actors) {
			Actor existing = find(() -> projectRepository.findActorByProjectOrDomainAndName(target,
					source.getName()));
			if (existing != null && fillsKind(existing, source)) {
				EditActorCommand command = commands.newEditActorCommand();
				command.setEditedBy(editedBy);
				command.setActor(existing);
				command.setKind(source.getChosenKind());
				commandHandler.execute(command);
			}
		}
	}

	/**
	 * #720: make every link the domain has between two items the project has. A domain update (#516)
	 * calls this for the whole domain, since the options a project chose aren't copied again. It creates
	 * no item, and leaves out a link {@code by} may not make: an update needs {@code Edit} only on what
	 * the base set adds.
	 */
	public void linkExisting(Project project, Domain domain, User by) throws Exception {
		Copy links = new Copy(EntityProxyInterceptor.unwrap(projectRepository.get(project)), domain,
				EntityProxyInterceptor.unwrap(projectRepository.get(by)));
		links.linkEverything = true;
		links.links();
	}

	/** #581: the same steps, by kind, name, role and named actor, in the same order. */
	static boolean sameSteps(List<? extends Step> a, List<? extends Step> b) {
		if (a.size() != b.size()) {
			return false;
		}
		for (int i = 0; i < a.size(); i++) {
			if (!stepKey(a.get(i)).equals(stepKey(b.get(i)))) {
				return false;
			}
		}
		return true;
	}

	private static String stepKey(Step step) {
		Step real = (Step) org.hibernate.Hibernate.unproxy(EntityProxyInterceptor.unwrap(step));
		return (real instanceof Scenario ? "scenario:" : "step:") + normalize(real.getName()) + "|"
				+ (real.getActorRole() == null ? "" : real.getActorRole().name()) + "|"
				+ (real.getActor() == null ? "" : normalize(real.getActor().getName()));
	}

	/** One copy's state: the domain entity each project entity came from. */
	private final class Copy {
		private final Project project;
		private final Domain domain;
		private final User by;
		private final Map<Object, ProjectOrDomainEntity> copies = new LinkedHashMap<>();
		/** #720: what {@link #inProject} has looked up; null for what the project lacks. */
		private final Map<Object, ProjectOrDomainEntity> lookedUp = new HashMap<>();
		/**
		 * #720: the domain entities whose links this run makes: those the bundle names, and those it
		 * created. Not one that only came along and was there before, such as a use case's primary actor.
		 */
		private final Set<Object> arrived = new HashSet<>();
		/** #720: link all of the domain's items that the project has, not only what arrived. */
		private boolean linkEverything;
		private final List<ProjectOrDomainEntity> created = new ArrayList<>();
		private final List<ProjectOrDomainEntity> linked = new ArrayList<>();
		private final List<DifferingSteps> differing = new ArrayList<>();

		Copy(Project project, Domain domain, User by) {
			this.project = project;
			this.domain = domain;
			this.by = by;
		}

		private void record(Object source, ProjectOrDomainEntity copy, boolean isNew) {
			ProjectOrDomainEntity real = EntityProxyInterceptor.unwrap(copy);
			copies.put(source, real);
			if (isNew) {
				arrived.add(real(source));
			}
			List<ProjectOrDomainEntity> list = isNew ? created : linked;
			if (!created.contains(real) && !linked.contains(real)) {
				list.add(real);
			}
		}

		GlossaryTerm term(GlossaryTerm source) throws Exception {
			if (copies.get(source) instanceof GlossaryTerm done) {
				return done;
			}
			GlossaryTerm existing = find(() -> projectRepository.findGlossaryTermForProjectOrDomain(
					project, source.getName()));
			EditGlossaryTermCommand command = commands.newEditGlossaryTermCommand();
			command.setProjectOrDomain(project);
			command.setEditedBy(by);
			if (existing == null) {
				command.setName(source.getName());
				command.setText(textOf(source));
			} else if (fills(existing, source)) {
				command.setGlossaryTerm(existing);
				command.setText(textOf(source));
			} else {
				record(source, existing, false);
				return existing;
			}
			GlossaryTerm copy = commandHandler.execute(command).getGlossaryTerm();
			record(source, copy, existing == null);
			return copy;
		}

		Actor actor(Actor source) throws Exception {
			if (copies.get(source) instanceof Actor done) {
				return done;
			}
			Actor existing = find(() -> projectRepository.findActorByProjectOrDomainAndName(project,
					source.getName()));
			EditActorCommand command = commands.newEditActorCommand();
			command.setEditedBy(by);
			if (existing == null) {
				command.setProjectOrDomain(project);
				command.setActorContainer(project);
				command.setName(source.getName());
				command.setText(textOf(source));
				command.setKind(source.getChosenKind());
			} else if (fills(existing, source) || fillsKind(existing, source)) {
				command.setActor(existing);
				if (fills(existing, source)) {
					command.setText(textOf(source));
				}
				if (fillsKind(existing, source)) {
					command.setKind(source.getChosenKind());
				}
			} else {
				record(source, existing, false);
				return existing;
			}
			Actor copy = commandHandler.execute(command).getActor();
			record(source, copy, existing == null);
			return copy;
		}

		Goal goal(Goal source) throws Exception {
			if (copies.get(source) instanceof Goal done) {
				return done;
			}
			Goal existing = find(() -> projectRepository.findGoalByProjectOrDomainAndName(project,
					source.getName()));
			EditGoalCommand command = commands.newEditGoalCommand();
			command.setEditedBy(by);
			if (existing == null) {
				command.setGoalContainer(project);
				command.setName(source.getName());
				command.setText(textOf(source));
			} else if (fills(existing, source)) {
				command.setGoal(existing);
				command.setText(textOf(source));
			} else {
				record(source, existing, false);
				return existing;
			}
			Goal copy = commandHandler.execute(command).getGoal();
			record(source, copy, existing == null);
			return copy;
		}

		Story story(Story source) throws Exception {
			if (copies.get(source) instanceof Story done) {
				return done;
			}
			Story existing = find(() -> projectRepository.findStoryByProjectOrDomainAndName(project,
					source.getName()));
			Actor primary = source.getPrimaryActor() == null ? null : actor(source.getPrimaryActor());
			EditStoryCommand command = commands.newEditStoryCommand();
			command.setEditedBy(by);
			if (existing == null) {
				command.setStoryContainer(project);
				command.setName(source.getName());
				command.setText(textOf(source));
				if (source.getStoryType() != null) {
					command.setStoryTypeName(source.getStoryType().name());
				}
				if (primary != null) {
					command.setPrimaryActorName(primary.getName());
				}
			} else if (fills(existing, source)) {
				command.setStory(existing);
				command.setText(textOf(source));
			} else {
				record(source, existing, false);
				return existing;
			}
			Story copy = commandHandler.execute(command).getStory();
			record(source, copy, existing == null);
			return copy;
		}

		Scenario scenario(Scenario source) throws Exception {
			if (copies.get(source) instanceof Scenario done) {
				return done;
			}
			Scenario existing = find(() -> projectRepository.findScenarioByProjectOrDomainAndName(
					project, source.getName()));
			if (existing == null) {
				refuseStepNamed(source.getName());
				EditScenarioCommand command = commands.newEditScenarioCommand();
				command.setEditedBy(by);
				command.setProjectOrDomain(project);
				command.setName(source.getName());
				command.setText(textOf(source));
				if (source.getType() != null) {
					command.setScenarioTypeName(source.getType().name());
				}
				List<EditScenarioStepCommand> steps = new ArrayList<>();
				for (Step step : source.getSteps()) {
					steps.add(stepCommand(step));
				}
				command.setStepCommands(steps);
				Scenario copy = commandHandler.execute(command).getScenario();
				record(source, copy, true);
				return copy;
			}
			// Fill: a blank description, and the domain's steps when the scenario has none. #581: a
			// scenario with other steps keeps them, and the caller asks whether to use the domain's.
			boolean hasSteps = !existing.getSteps().isEmpty();
			boolean steps = !hasSteps && !source.getSteps().isEmpty();
			if (hasSteps && !sameSteps(existing.getSteps(), source.getSteps())) {
				differing.add(new DifferingSteps(existing, source));
			}
			boolean text = fills(existing, source);
			if (!steps && !text) {
				record(source, existing, false);
				return existing;
			}
			EditScenarioCommand command = commands.newEditScenarioCommand();
			command.setEditedBy(by);
			command.setProjectOrDomain(project);
			command.setScenario(existing);
			if (text) {
				command.setText(textOf(source));
			}
			if (steps) {
				List<EditScenarioStepCommand> stepCommands = new ArrayList<>();
				for (Step step : source.getSteps()) {
					stepCommands.add(stepCommand(step));
				}
				command.setStepCommands(stepCommands);
			}
			Scenario copy = commandHandler.execute(command).getScenario();
			record(source, copy, false);
			return copy;
		}

		/** The command that puts a domain step (or sub-scenario) in a project scenario. */
		private EditScenarioStepCommand stepCommand(Step step) throws Exception {
			if (step instanceof Scenario sub) {
				return keep(scenario(sub));
			}
			Step existing = find(() -> projectRepository.findStepByProjectOrDomainAndName(project,
					step.getName()));
			if (existing != null) {
				return keep(existing);
			}
			EditScenarioStepCommand command = commands.newEditScenarioStepCommand();
			command.setEditedBy(by);
			command.setProjectOrDomain(project);
			command.setName(step.getName());
			command.setText(step.getText());
			if (step.getType() != null) {
				command.setScenarioTypeName(step.getType().name());
			}
			if (step.getActorRole() != null) {
				command.setActorRoleName(step.getActorRole().name());
			}
			if (step.getActor() != null) {
				command.setActorName(actor(step.getActor()).getName());
			}
			return command;
		}

		/** A step command that keeps a project step or sub-scenario as it is. */
		private EditScenarioStepCommand keep(Step step) {
			if (step instanceof Scenario scenario) {
				EditScenarioCommand command = commands.newEditScenarioCommand();
				command.setEditedBy(by);
				command.setProjectOrDomain(project);
				command.setScenario(scenario);
				return command;
			}
			EditScenarioStepCommand command = commands.newEditScenarioStepCommand();
			command.setEditedBy(by);
			command.setProjectOrDomain(project);
			command.setStep(step);
			return command;
		}

		/** A plain step can't share a scenario's name (one table, one name constraint). */
		private void refuseStepNamed(String name) {
			Step step = find(() -> projectRepository.findStepByProjectOrDomainAndName(project, name));
			if (step != null && !(EntityProxyInterceptor.unwrap(step) instanceof Scenario)) {
				throw new IllegalStateException("the project has a step named \"" + name
						+ "\", so the domain's scenario of that name can't be added");
			}
		}

		UseCase useCase(UseCase source) throws Exception {
			if (copies.get(source) instanceof UseCase done) {
				return done;
			}
			UseCase existing = find(() -> projectRepository.findUseCaseByProjectOrDomainAndName(
					project, source.getName()));
			Scenario scenario = source.getScenario() == null ? null : scenario(source.getScenario());
			for (Scenario each : scenariosOf(source)) {
				scenario(each); // #720: links() adds the others to the use case
			}
			if (existing == null) {
				Actor primary = actor(source.getPrimaryActor());
				UseCase copy;
				if (scenario == null) {
					EditUseCaseCommand command = commands.newEditUseCaseCommand();
					command.setEditedBy(by);
					command.setProjectOrDomain(project);
					command.setName(source.getName());
					command.setText(textOf(source));
					command.setPrimaryActorName(primary.getName());
					copy = commandHandler.execute(command).getUseCase();
				} else {
					// EditUseCase always makes a new scenario named for the use case; this one has
					// the domain's, so the use case is stored as EditUseCase stores it, with that
					// scenario. Its Edit permission was checked before the copy began.
					User user = EntityProxyInterceptor.unwrap(projectRepository.get(by));
					Actor actor = EntityProxyInterceptor.unwrap(projectRepository.get(primary));
					Project target = EntityProxyInterceptor.unwrap(projectRepository.get(project));
					UseCaseImpl impl = EntityProxyInterceptor.unwrap(projectRepository.persist(
							new UseCaseImpl(target, actor, user, source.getName(), textOf(source),
									EntityProxyInterceptor.unwrap(projectRepository.get(scenario)))));
					target.getUseCases().add(impl);
					actor.getReferers().add(impl);
					copy = impl;
				}
				record(source, copy, true);
				return copy;
			}
			UseCase copy = existing;
			if (fills(existing, source)) {
				EditUseCaseCommand command = commands.newEditUseCaseCommand();
				command.setEditedBy(by);
				command.setProjectOrDomain(project);
				command.setUseCase(existing);
				command.setText(textOf(source));
				copy = commandHandler.execute(command).getUseCase();
			}
			if (scenario != null && copy.getScenario() == null) {
				SetPrimaryScenarioOnUseCaseCommand command = commands
						.newSetPrimaryScenarioOnUseCaseCommand();
				command.setEditedBy(by);
				command.setUseCase(copy);
				command.setScenario(scenario);
				copy = commandHandler.execute(command).getUseCase();
			}
			record(source, copy, false);
			return copy;
		}

		/** #645: a record of someone with an interest in the project; it never makes a user. */
		NonUserStakeholder stakeholder(NonUserStakeholder source) throws Exception {
			if (copies.get(source) instanceof NonUserStakeholder done) {
				return done;
			}
			NonUserStakeholder existing = find(() -> projectRepository
					.findStakeholderByProjectOrDomainAndName(project, source.getName()));
			EditNonUserStakeholderCommand command = commands.newEditNonUserStakeholderCommand();
			command.setEditedBy(by);
			command.setProjectOrDomain(project);
			command.setText(textOf(source));
			if (existing == null) {
				command.setName(source.getName());
			} else if (fills(existing, source)) {
				command.setStakeholder(existing);
			} else {
				record(source, existing, false);
				return existing;
			}
			NonUserStakeholder copy = commandHandler.execute(command).getStakeholder();
			record(source, copy, existing == null);
			return copy;
		}

		/** #645: an element, after the ones it sits in. */
		SolutionElement element(SolutionElement source) throws Exception {
			if (copies.get(source) instanceof SolutionElement done) {
				return done;
			}
			SolutionElement parent = source.getParent() == null ? null : element(real(source.getParent()));
			SolutionElement existing = childNamed(parent, source.getName());
			if (existing != null && existing.getKind() != source.getKind()) {
				throw refused(SolutionElement.class, "the project already has " + existing.getName() + ", a "
						+ existing.getKind() + (parent == null ? "" : " in " + parent.getName())
						+ ", so the domain's " + source.getKind() + " of that name can't be added");
			}
			EditSolutionElementCommand command = commands.newEditSolutionElementCommand();
			command.setEditedBy(by);
			if (existing == null) {
				command.setProjectOrDomain(project);
				command.setParent(parent);
				command.setKind(source.getKind());
				command.setName(source.getName());
				command.setText(textOf(source));
				command.setTechnology(source.getTechnology());
				command.setExternal(source.isExternal());
			} else {
				boolean text = fills(existing, source);
				boolean technology = blank(existing.getTechnology()) && !blank(source.getTechnology());
				if (!text && !technology) {
					record(source, existing, false);
					return existing;
				}
				command.setSolutionElement(existing);
				if (text) {
					command.setText(textOf(source));
				}
				if (technology) {
					command.setTechnology(source.getTechnology());
				}
			}
			SolutionElement copy = commandHandler.execute(command).getSolutionElement();
			record(source, copy, existing == null);
			return copy;
		}

		/** The project's element of that name in {@code parent}, any case; with no parent, its system. */
		private SolutionElement childNamed(SolutionElement parent, String name) {
			for (SolutionElement element : managedProject().getSolutionElements()) {
				boolean sibling = parent == null ? element.getParent() == null
						: element.getParent() != null && sameEntity(element.getParent(), parent);
				if (sibling && normalize(element.getName()).equals(normalize(name))) {
					return EntityProxyInterceptor.unwrap(element);
				}
			}
			return null;
		}

		/**
		 * #645: the arrow between two of the project's actors and elements. A project has one per
		 * direction, so one with the same ends is the match whatever it says: its gaps are filled, and
		 * it is linked to the domain's use cases that the project has.
		 */
		ModelRelationship relationship(ModelRelationship source) throws Exception {
			if (copies.get(source) instanceof ModelRelationship done) {
				return done;
			}
			ProjectOrDomainEntity from = end(source, source.getFrom());
			ProjectOrDomainEntity to = end(source, source.getTo());
			ModelRelationship existing = null;
			for (ModelRelationship candidate : managedProject().getModelRelationships()) {
				if (sameEnd(candidate.getFrom(), from) && sameEnd(candidate.getTo(), to)) {
					existing = EntityProxyInterceptor.unwrap(candidate);
				}
			}
			List<UseCase> useCases = existing == null ? new ArrayList<>() : new ArrayList<>(existing.getUseCases());
			boolean realizesMore = false;
			for (UseCase useCase : source.getUseCases()) {
				if (inProject(useCase) instanceof UseCase match && !containsReal(useCases, match)) {
					useCases.add(match);
					realizesMore = true;
				}
			}
			EditModelRelationshipCommand command = commands.newEditModelRelationshipCommand();
			command.setEditedBy(by);
			if (existing == null) {
				command.setProjectOrDomain(project);
				command.setFrom(from);
				command.setTo(to);
				command.setText(textOf(source));
				command.setTechnology(source.getTechnology());
			} else {
				boolean text = fills(existing, source);
				boolean technology = blank(existing.getTechnology()) && !blank(source.getTechnology());
				if (!text && !technology && !realizesMore) {
					record(source, existing, false);
					return existing;
				}
				command.setModelRelationship(existing);
				if (text) {
					command.setText(textOf(source));
				}
				if (technology) {
					command.setTechnology(source.getTechnology());
				}
			}
			if (realizesMore) {
				command.setUseCases(useCases);
			}
			ModelRelationship copy = commandHandler.execute(command).getModelRelationship();
			record(source, copy, existing == null);
			return copy;
		}

		/** The project's entity for an end of a relationship: copied in this run, or there already. */
		private ProjectOrDomainEntity end(ModelRelationship relationship, ProjectOrDomainEntity end) {
			ProjectOrDomainEntity source = real(end);
			ProjectOrDomainEntity copy = copies.get(source);
			if (copy == null) {
				copy = source instanceof SolutionElement element ? existingElement(element)
						: find(() -> projectRepository.findActorByProjectOrDomainAndName(project, source.getName()));
			}
			if (copy == null) {
				throw refused(ModelRelationship.class, "the domain's relationship " + relationship.getName()
						+ " needs " + source.getName() + ", which this project doesn't have yet; add it, or choose the"
						+ " answer that adds it, first");
			}
			return copy;
		}

		/** The project's element at the same place in the tree as the domain's, or null. */
		private SolutionElement existingElement(SolutionElement source) {
			if (source.getParent() == null) {
				return childNamed(null, source.getName());
			}
			SolutionElement parent = existingElement(real(source.getParent()));
			return parent == null ? null : childNamed(parent, source.getName());
		}

		/** The project as it is now, with what this copy has created. */
		private Project managedProject() {
			return EntityProxyInterceptor.unwrap(projectRepository.get(project));
		}

		/**
		 * The links the domain has, between the project's entities of the same names: each owner's goals,
		 * actors, stories and scenarios, and goal relations. One is made when either end arrived with this
		 * run, so the order they arrive in doesn't matter (#518, #720). One with an end the project lacks
		 * is skipped.
		 */
		void links() throws Exception {
			for (ProjectOrDomainEntity owner : owners()) {
				if (owner instanceof GoalContainer container) {
					for (Goal goal : container.getGoals()) {
						if (wanted(owner, goal, Goal.class) && inProject(owner) instanceof GoalContainer target
								&& inProject(goal) instanceof Goal match && !containsReal(target.getGoals(), match)) {
							AddGoalToGoalContainerCommand command = commands.newAddGoalToGoalContainerCommand();
							command.setEditedBy(by);
							command.setGoal(match);
							command.setGoalContainer(target);
							commandHandler.execute(command);
						}
					}
				}
				if (owner instanceof ActorContainer container) {
					for (Actor actor : container.getActors()) {
						if (wanted(owner, actor, Actor.class) && inProject(owner) instanceof ActorContainer target
								&& inProject(actor) instanceof Actor match && !containsReal(target.getActors(), match)) {
							AddActorToActorContainerCommand command = commands.newAddActorToActorContainerCommand();
							command.setEditedBy(by);
							command.setActor(match);
							command.setActorContainer(target);
							commandHandler.execute(command);
						}
					}
				}
				if (owner instanceof StoryContainer container) {
					for (Story story : container.getStories()) {
						if (wanted(owner, story, Story.class) && inProject(owner) instanceof StoryContainer target
								&& inProject(story) instanceof Story match && !containsReal(target.getStories(), match)) {
							AddStoryToStoryContainerCommand command = commands.newAddStoryToStoryContainerCommand();
							command.setEditedBy(by);
							command.setStory(match);
							command.setStoryContainer(target);
							commandHandler.execute(command);
						}
					}
				}
				// #578: the scenarios that realize a story, in order
				if (owner instanceof Story story) {
					for (Scenario scenario : story.getScenarios()) {
						if (wanted(owner, scenario, Story.class) && inProject(owner) instanceof Story target
								&& inProject(scenario) instanceof Scenario match
								&& !containsReal(target.getScenarios(), match)) {
							AddScenarioToStoryCommand command = commands.newAddScenarioToStoryCommand();
							command.setEditedBy(by);
							command.setStory(target);
							command.setScenario(match);
							commandHandler.execute(command);
						}
					}
				}
				// #720: the domain's main one too, when the project's use case has another
				if (owner instanceof UseCase useCase) {
					for (Scenario scenario : scenariosOf(useCase)) {
						if (wanted(owner, scenario, UseCase.class) && inProject(owner) instanceof UseCase target
								&& inProject(scenario) instanceof Scenario match
								&& !sameEntity(target.getScenario(), match)
								&& !containsReal(target.getAdditionalScenarios(), match)) {
							AddScenarioToUseCaseCommand command = commands.newAddScenarioToUseCaseCommand();
							command.setEditedBy(by);
							command.setUseCase(target);
							command.setScenario(match);
							commandHandler.execute(command);
						}
					}
				}
			}
			for (Goal goal : domain.getGoals()) {
				for (GoalRelation relation : goal.getRelationsFromThisGoal()) {
					if (wanted(goal, relation.getToGoal(), Goal.class) && inProject(goal) instanceof Goal from
							&& inProject(relation.getToGoal()) instanceof Goal to
							&& !sameEntity(from, to) // a mistake in the file, which the command would refuse
							&& !hasRelation(from, to, relation)) {
						EditGoalRelationCommand command = commands.newEditGoalRelationCommand();
						command.setEditedBy(by);
						command.setProjectOrDomain(project);
						command.setFromGoal(from.getName());
						command.setToGoal(to.getName());
						command.setRelationType(relation.getRelationType().name());
						commandHandler.execute(command);
					}
				}
			}
		}

		/** #720: the domain's entities that have others: its actors, stories, use cases and stakeholders. */
		private List<ProjectOrDomainEntity> owners() {
			List<ProjectOrDomainEntity> owners = new ArrayList<>();
			owners.addAll(domain.getActors());
			owners.addAll(domain.getStories());
			owners.addAll(domain.getUseCases());
			owners.addAll(domain.getStakeholders());
			owners.replaceAll(DomainBundleCopier::real);
			return owners;
		}

		/**
		 * #720: whether this run makes the link from {@code owner} to {@code item}, if the project has
		 * both. Not when neither arrived with it: somebody may have taken that link out. The caller was
		 * asked for {@code Edit} on what it copies, not on an owner that was there before, so a link that
		 * needs more than {@code by} may do is left out.
		 */
		private boolean wanted(ProjectOrDomainEntity owner, ProjectOrDomainEntity item, Class<?> permission) {
			return arrived.contains(owner) || ((linkEverything || arrived.contains(real(item)))
					&& StakeholderAuthorizationChecker.isSatisfied(project, by, permission,
							StakeholderPermissionType.Edit.name()));
		}

		/** #720: the project's entity for a domain's: its copy, or the one of that name; null for none. */
		private ProjectOrDomainEntity inProject(ProjectOrDomainEntity entity) {
			ProjectOrDomainEntity source = real(entity);
			ProjectOrDomainEntity copy = copies.get(source);
			if (copy != null) {
				return copy;
			}
			if (!lookedUp.containsKey(source)) {
				lookedUp.put(source, find(() -> byName(source)));
			}
			return lookedUp.get(source);
		}

		private ProjectOrDomainEntity byName(ProjectOrDomainEntity source) {
			String name = source.getName();
			if (source instanceof Goal) {
				return projectRepository.findGoalByProjectOrDomainAndName(project, name);
			} else if (source instanceof Actor) {
				return projectRepository.findActorByProjectOrDomainAndName(project, name);
			} else if (source instanceof Story) {
				return projectRepository.findStoryByProjectOrDomainAndName(project, name);
			} else if (source instanceof Scenario) {
				return projectRepository.findScenarioByProjectOrDomainAndName(project, name);
			} else if (source instanceof UseCase) {
				return projectRepository.findUseCaseByProjectOrDomainAndName(project, name);
			}
			return projectRepository.findStakeholderByProjectOrDomainAndName(project, name);
		}

		/** The domain entities' tags, on the project entities they were matched to. */
		void tags() {
			TagImportHandler handler = tagImportHandler.getIfAvailable();
			if (handler == null) {
				return;
			}
			for (Map.Entry<Object, ProjectOrDomainEntity> entry : copies.entrySet()) {
				String type = taggableType(entry.getKey());
				if (type == null) {
					continue;
				}
				Long id = ((ProjectOrDomainEntity) entry.getKey()).getId();
				@SuppressWarnings("unchecked")
				List<Object[]> rows = entityManager.createNativeQuery("SELECT t.category, t.`value` FROM tag t"
						+ " JOIN tag_taggable tt ON tt.tag_id = t.id"
						+ " WHERE tt.taggable_type = :type AND tt.taggable_id = :id")
						.setParameter("type", type).setParameter("id", id).getResultList();
				for (Object[] row : rows) {
					String category = (String) row[0];
					String value = (String) row[1];
					String token = category == null || category.isBlank() ? value : category + ":" + value;
					handler.assignImportedTag(entry.getValue(), token, by);
				}
			}
		}

		/** A DERIVED_FROM link from each entity this copy created to the domain. */
		void provenance(Domain domain, String fragment) {
			ProvenanceStore store = provenanceStore.getIfAvailable();
			if (store == null || created.isEmpty()) {
				return;
			}
			ExternalSource source = store.recordSource(new ProvenanceStore.SourceSpec(project.getId(),
					SOURCE_SYSTEM, domain.getKey(), null, null, domain.getName(),
					"v" + domain.getDomainVersion()), by).source();
			for (ProjectOrDomainEntity entity : created) {
				store.link(new ProvenanceStore.LinkSpec(source, SourceLinkRelation.DERIVED_FROM,
						ProvenanceEntityTypes.nameOf(entity), entity.getId(), fragment, null,
						source.getContentHash(), SourceLinks.fingerprint(entity)), by);
			}
		}

	}

	/** #720: a domain use case's scenarios: its main one, then the others by id, the order of the file. */
	private static List<Scenario> scenariosOf(UseCase useCase) {
		List<Scenario> scenarios = new ArrayList<>(useCase.getAdditionalScenarios());
		scenarios.sort(java.util.Comparator.comparing(Scenario::getId));
		if (useCase.getScenario() != null) {
			scenarios.add(0, useCase.getScenario());
		}
		return scenarios;
	}

	private static String taggableType(Object entity) {
		for (Map.Entry<Class<?>, String> type : TAGGABLE.entrySet()) {
			if (type.getKey().isInstance(entity)
					&& !(type.getKey() == Scenario.class && !(entity instanceof Scenario))) {
				return type.getValue();
			}
		}
		return null;
	}

	/**
	 * Whether the project's goals have a relation that stands in for the domain's: one from the one goal
	 * to the other, whatever its type, or for a symmetric type the same one the other way round. A second
	 * beside it would be refused (#257), and the whole answer or update with it (#720).
	 */
	private static boolean hasRelation(Goal from, Goal to, GoalRelation like) {
		GoalRelationType type = like.getRelationType();
		return from.getRelationsFromThisGoal().stream().anyMatch(existing -> sameEntity(existing.getToGoal(), to))
				|| (type.isSymmetric() && to.getRelationsFromThisGoal().stream().anyMatch(
						existing -> existing.getRelationType() == type && sameEntity(existing.getToGoal(), from)));
	}

	private static boolean containsReal(Collection<?> items, Object wanted) {
		for (Object item : items) {
			if (sameEntity(item, wanted)) {
				return true;
			}
		}
		return false;
	}

	private static boolean sameEntity(Object a, Object b) {
		Object ra = EntityProxyInterceptor.unwrap(a);
		Object rb = EntityProxyInterceptor.unwrap(b);
		if (ra == rb) {
			return true;
		}
		if (ra instanceof ProjectOrDomainEntity ea && rb instanceof ProjectOrDomainEntity eb) {
			return ea.getId() != null && ea.getId().equals(eb.getId());
		}
		return false;
	}

	/** The entity a finder names, or null when it throws "no such entity". */
	private static <T> T find(java.util.function.Supplier<T> finder) {
		try {
			return EntityProxyInterceptor.unwrap(finder.get());
		} catch (NoSuchEntityException e) {
			return null;
		} catch (EntityException e) {
			if (e.getCause() instanceof NoSuchEntityException || e instanceof NoSuchEntityException) {
				return null;
			}
			throw e;
		}
	}

	/** True when {@code existing}'s description is blank and the domain's isn't. */
	private static boolean fills(Object existing, Object source) {
		String have = textOf(existing);
		String domain = textOf(source);
		return (have == null || have.isBlank()) && domain != null && !domain.isBlank();
	}

	/** #611: the domain says what kind of actor this is and nobody in the project has. */
	private static boolean fillsKind(Actor existing, Actor source) {
		return existing.getChosenKind() == null && source.getChosenKind() != null;
	}

	private static String textOf(Object entity) {
		return entity instanceof TextEntity text ? text.getText()
				: entity instanceof NonUserStakeholder stakeholder ? stakeholder.getText() : null;
	}

	private static boolean blank(String text) {
		return text == null || text.isBlank();
	}

	/** An actor and an element can have the same id, so the type counts too. */
	private static boolean sameEnd(ProjectOrDomainEntity a, ProjectOrDomainEntity b) {
		return java.util.Objects.equals(ModelRelationshipEnds.typeOf(real(a)), ModelRelationshipEnds.typeOf(real(b)))
				&& sameEntity(real(a), real(b));
	}

	/** The entity itself, whether it is a lazy proxy or a repository's wrapper. */
	@SuppressWarnings("unchecked")
	private static <T> T real(T entity) {
		return (T) org.hibernate.Hibernate.unproxy(EntityProxyInterceptor.unwrap(entity));
	}

	/** A bundle that can't be copied into this project: a refusal, with the reason, not a failure. */
	private static EntityValidationException refused(Class<?> type, String message) {
		return EntityValidationException.validationFailed(type, "name", message);
	}

	private static String normalize(String name) {
		return name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
	}
}
