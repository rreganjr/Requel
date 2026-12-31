/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025, 2026 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project;

import java.util.List;
import java.util.Set;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.repository.Repository;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.project.impl.AddActorPosition;
import com.rreganjr.requel.project.impl.AddGlossaryTermPosition;
import com.rreganjr.platform.identity.User;

/**
 * A repository for holding projects and project entities.
 * 
 * @author ron
 */
public interface ProjectRepository extends Repository {

	/**
	 * @param name -
	 *            the name of the project
	 * @return the project with the supplied name.
	 * @throws NoSuchProjectException -
	 *             if a project with the given name does not exist.
	 */
	public Project findProjectByName(String name) throws NoSuchProjectException;

	/**
	 * @return every project, ordered by name. Intended for administrative operations
	 *         that must consider the whole estate (issue #256); ordinary reads should
	 *         go through a user's active projects instead.
	 */
	public java.util.List<Project> findAllProjects();

	/**
	 * @param user -
	 *            the user whose active projects to read
	 * @return the projects on the user's {@link ProjectUserRole}, in natural order; empty if the
	 *         user has no project role. This is the way to read the set:
	 *         {@link ProjectUserRole#getActiveProjects()} is lazy (#323), so reading it on a user
	 *         loaded outside the current persistence context throws.
	 */
	public Set<Project> findActiveProjects(User user);

	/**
	 * Find a project-scoped entity by its persistent id. {@code entityType} is the
	 * domain interface (e.g. {@link Goal}, {@link Story}, {@link Project}). Ids are
	 * stable across renames, so this is the preferred lookup for tooling that holds
	 * an id reference (assistant analysis, MCP, etc.) rather than a name.
	 *
	 * @param <T>
	 *            the entity type
	 * @param entityType -
	 *            the domain interface class of the entity to load.
	 * @param id -
	 *            the persistent id.
	 * @return the entity of the requested type with the supplied id.
	 * @throws NoSuchEntityException -
	 *             if no entity of {@code entityType} has the supplied id.
	 */
	public <T> T findById(Class<T> entityType, Long id) throws NoSuchEntityException;

	/**
	 * @param projectOrDomain -
	 *            the project or domain that contains the goal.
	 * @param name -
	 *            the name of the goal.
	 * @return the goal with the supplied name for the supplied project.
	 * @throws NoSuchEntityException -
	 *             if a goal does not exist for the project or domain and name.
	 */
	public Goal findGoalByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws NoSuchEntityException;

	/**
	 * @param projectOrDomain -
	 *            the project or domain that contains the usecase.
	 * @param name -
	 *            the name of the usecase.
	 * @return the usecase with the supplied name for the supplied project.
	 * @throws NoSuchEntityException -
	 *             if a usecase does not exist for the project or domain and
	 *             name.
	 */
	public UseCase findUseCaseByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws NoSuchEntityException;

	/**
	 * @param projectOrDomain -
	 *            the project or domain that contains the story.
	 * @param name -
	 *            the name of the story.
	 * @return the story with the supplied name for the supplied project.
	 * @throws NoSuchEntityException -
	 *             if a story does not exist for the project or domain and name.
	 */
	public Story findStoryByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws NoSuchEntityException;

	/**
	 * @param projectOrDomain -
	 *            the project or domain that contains the scenario.
	 * @param name -
	 *            the name of the scenario.
	 * @return
	 * @throws NoSuchEntityException
	 */
	public Scenario findScenarioByProjectOrDomainAndName(ProjectOrDomain projectOrDomain,
			String name) throws NoSuchEntityException;

	/**
	 * @param projectOrDomain -
	 *            the project or domain that contains the step.
	 * @param name -
	 *            the name of the step or scenario.
	 * @return the step with the supplied name for the supplied project.
	 * @throws NoSuchEntityException -
	 *             if a step does not exist for the project or domain and name.
	 */
	public Step findStepByProjectOrDomainAndName(ProjectOrDomain projectOrDomain,
			String name) throws NoSuchEntityException;

	/**
	 * @param usecase
	 * @return THe scenarios used by the supplied usecase
	 */
	public Set<Scenario> findScenariosUsedByUseCase(UseCase usecase);

	/**
	 * Every step and scenario row that belongs to the project or domain, including ones no
	 * scenario reaches any more (issue #325), which walking the scenarios would miss.
	 *
	 * @param projectOrDomain
	 * @return the steps and scenarios whose projectOrDomain is the supplied one
	 */
	public Set<Step> findStepsByProjectOrDomain(ProjectOrDomain projectOrDomain);

	/**
	 * #649: lock the project's row, as {@link #lockForUpdate} does, without reading the project
	 * first. On MySQL the first plain read fixes what a transaction sees, so one that comes before
	 * the lock would hide what the lock's last holder committed.
	 *
	 * @return false if there is no such project any more
	 */
	boolean lockProject(Long projectId);

	/**
	 * #610: delete every plain step (not a scenario) of a project whose whole content is being
	 * deleted, with a few statements rather than one command each: every scenario's list of steps,
	 * the steps' references to glossary terms, and the steps. Their annotations go first. What was already
	 * loaded is stale afterwards, so the caller clears the session.
	 */
	void deletePlainSteps(ProjectOrDomain projectOrDomain);

	/**
	 * #610: set when rows were created, for a restore, whose rows are new and whose items aren't.
	 * The date is written once, when a row is inserted, so this is the only way to change it. Rows
	 * already loaded keep showing the old one.
	 *
	 * @param idsByDate the ids to set each date on, by entity class
	 */
	void restoreCreationDates(java.util.Map<Class<?>, java.util.Map<java.util.Date, List<Long>>> idsByDate);

	/**
	 * Whether any scenario other than {@code except} still has {@code step} in its step list
	 * (issue #325), so a step dropped from one scenario is only deleted when nothing else uses it.
	 *
	 * @param step
	 * @param except the scenario the step was just removed from
	 * @return true if another scenario uses the step
	 */
	public boolean isStepUsedByAnotherScenario(Step step, Scenario except);

	/**
	 * #701: the scenarios that have each of these steps or sub-scenarios in their step list. A query
	 * rather than {@code Step.getUsingScenarios()}, which would still list one that was deleted earlier
	 * in the same transaction.
	 *
	 * @param stepIds ids of steps and scenarios
	 * @return the ids of the scenarios that use it, by step id; a step nothing uses is left out
	 */
	public java.util.Map<Long, Set<Long>> findUsingScenarioIds(java.util.Collection<Long> stepIds);

	/**
	 * #701: the ones of these scenarios that a use case has, as its primary or as an additional
	 * scenario, or that a story has as an acceptance scenario.
	 *
	 * @param scenarioIds
	 * @return the ids of the scenarios in use
	 */
	public Set<Long> findScenarioIdsUsedByUseCasesOrStories(java.util.Collection<Long> scenarioIds);

	/**
	 * #468: the steps and scenarios whose actor role names {@code actor}.
	 */
	public java.util.List<Step> findStepsNamingActor(Actor actor);

	/**
	 * The use cases whose primary scenario is the given one (issue #341). A query rather than
	 * {@code Scenario.getUsingUseCases()}, so a use case deleted earlier in the same transaction
	 * (DeleteUseCase, DeleteProject) is not counted: the query flushes first, and a lazy collection
	 * loaded before the delete would still list it.
	 *
	 * @param scenario
	 * @return the use cases using it as their primary scenario, empty when none
	 */
	public java.util.List<UseCase> findUseCasesWithPrimaryScenario(Scenario scenario);

	/**
	 * Find a non-user stakeholder by name.
	 * 
	 * @param projectOrDomain -
	 *            the project or domain that contains the stakeholder.
	 * @param name -
	 *            the name of the stakeholder.
	 * @return
	 * @throws NoSuchEntityException
	 */
	public NonUserStakeholder findStakeholderByProjectOrDomainAndName(ProjectOrDomain projectOrDomain,
			String name) throws NoSuchEntityException;

	/**
	 * Find a user stakeholder by user.
	 * 
	 * @param projectOrDomain -
	 *            the project or domain that contains the stakeholder.
	 * @param user -
	 *            the user.
	 * @return
	 * @throws NoSuchEntityException
	 */
	public UserStakeholder findStakeholderByProjectOrDomainAndUser(ProjectOrDomain projectOrDomain,
			User user) throws NoSuchEntityException;

	/**
	 * @param entityType -
	 *            the type of project entity (a subclass of
	 *            ProjectOrDomainEntity) the permission is for
	 * @param permissionType -
	 *            the permission type (Edit, Grant, etc.)
	 * @return The StakeholderPermission for the supplied entity type and
	 *         permission type.
	 * @throws EntityException -
	 *             if a permission doesn't exist for the given project entity
	 *             type and permission type.
	 */
	public StakeholderPermission findStakeholderPermission(Class<?> entityType,
			StakeholderPermissionType permissionType) throws EntityException;

	/**
	 * @return All the permissions available to grant on project entities.
	 */
	public Set<StakeholderPermission> findAvailableStakeholderPermissions();

	/**
	 * The permissions the background assistant holds on every project, however that project
	 * was created - exactly {@code Annotation[Edit]} and {@code Annotation[Delete]} (issue
	 * #302).
	 *
	 * <p>
	 * Three callers must agree on this set or it drifts the way creation and import drifted
	 * from each other: {@code EditProjectCommandImpl.createProject()},
	 * {@code ImportProjectStreamingCommandImpl.addUserAsStakeholder()} and
	 * {@code RepairProjectStakeholdersCommand}. It is defined here so there is one answer.
	 *
	 * <p>
	 * Edit covers every annotation the assistants write - notes, issues, positions, arguments
	 * and the lexical subclasses that inherit the requirement. Delete is not optional: the
	 * assistant retracts its own stale findings on each re-run
	 * ({@code CommandBackedAssistantResultApplicator.reconcileStaleFindings}). Nothing the
	 * assistant runs requires {@code Annotation[Grant]}, so it is excluded.
	 *
	 * @return the assistant's permission set.
	 * @throws com.rreganjr.EntityException
	 *             if either permission row is missing, rather than silently returning a
	 *             shorter set - an under-grant here is issue #302 in a new shape.
	 */
	public Set<StakeholderPermission> findAssistantStakeholderPermissions();

	/**
	 * @param permission
	 *            a stakeholder permission definition.
	 * @return every {@link UserStakeholder} that has been granted the supplied
	 *         permission (used to backfill {@code Project[Delete]} to existing
	 *         project owners, issue #240). A list, because these are of all projects, and
	 *         one user's stakeholders in two projects are equal: a set kept only one of
	 *         them, so an upgrade gave a user new permissions in one project (#703).
	 */
	public List<UserStakeholder> findUserStakeholdersWithPermission(StakeholderPermission permission);

	/**
	 * #631: how many goals each of a project's stakeholders is linked to, in one query, so the list
	 * doesn't load every stakeholder's goals to count them.
	 *
	 * @param projectOrDomain
	 * @return the counts by stakeholder id; a stakeholder with no goals isn't in it.
	 */
	public java.util.Map<Long, Integer> countGoalsByStakeholder(ProjectOrDomain projectOrDomain);

	/**
	 * #630: the use cases and stories that actors take part in, read from what each use case and story
	 * says its primary and additional actors are. {@link Actor#getReferers()} can't answer that: it
	 * doesn't say which of the two an actor is, and it can lack an item or keep one it shouldn't.
	 *
	 * @param projectOrDomain
	 * @param actor one actor, or null for all of the project's
	 * @return one use for each actor and item: use cases, then stories, each by name
	 */
	public java.util.List<ActorUse> findActorUses(ProjectOrDomain projectOrDomain, Actor actor);

	/**
	 * TODO: is this needed because the project or domain already holds its
	 * terms. Get a glossary term for the given project or domain.
	 * 
	 * @param projectOrDomain -
	 *            the project or domain to search for the term.
	 * @param name -
	 *            the term name
	 * @return
	 */
	public GlossaryTerm findGlossaryTermForProjectOrDomain(ProjectOrDomain projectOrDomain,
			String name);

	/**
	 * @param projectOrDomainEntity -
	 *            a project or domain entity to find all the terms for.
	 * @return
	 */
	public Set<GlossaryTerm> findGlossaryTermsForProjectOrDomainEntity(
			ProjectOrDomainEntity projectOrDomainEntity);

	/**
	 * #386: remove {@code referer} from {@code term}'s referers, or from every term's when
	 * {@code term} is null. A term's referers are a {@code @ManyToAny} set, and Hibernate fails
	 * to remove an element from one ("Unable to locate parameter terms_referers.referer_id"), so
	 * never call {@code getReferers().remove(..)} or {@code clear()}: this deletes the
	 * {@code terms_referers} rows directly and refreshes the affected terms. The referer's own
	 * {@code getGlossaryTerms()} side is the caller's to update.
	 */
	public void removeGlossaryTermReferer(GlossaryTerm term, ProjectOrDomainEntity referer);

	/**
	 * #386: remove every referer of {@code term}; see
	 * {@link #removeGlossaryTermReferer(GlossaryTerm, ProjectOrDomainEntity)}.
	 */
	public void removeAllGlossaryTermReferers(GlossaryTerm term);

	/**
	 * @param projectOrDomain -
	 *            the project or domain to add the term to.
	 * @param term -
	 *            the term to add.
	 * @return
	 */
	public AddGlossaryTermPosition findAddGlossaryTermPosition(ProjectOrDomain projectOrDomain,
			String term);

	/**
	 * @param projectOrDomain
	 * @param name
	 * @return
	 * @throws EntityException
	 *             if an actor with the name doesn't exist for the project.
	 */
	public Actor findActorByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws EntityException;

	/**
	 * @param projectOrDomain -
	 *            the project or domain to add the actor to.
	 * @param actorName -
	 *            the actor name.
	 * @return
	 */
	public AddActorPosition findAddActorPosition(ProjectOrDomain projectOrDomain, String actorName);

	/**
	 * @param projectOrDomain -
	 *            the project or domain that contains the report generator.
	 * @param name -
	 *            the name of the report generator.
	 * @return
	 * @throws EntityException
	 */
	public ReportGenerator findReportGeneratorByProjectOrDomainAndName(
			ProjectOrDomain projectOrDomain, String name) throws EntityException;

	/**
	 * Remove a single row from the goals_goalcontainers join table using a
	 * native query. Required to work around a Hibernate 6.5 bug where
	 * {@code @ManyToAny} collection removal generates invalid parameterized SQL.
	 *
	 * @param goalId            the id of the goal
	 * @param goalContainerId   the id of the goal container to unlink
	 * @param goalContainerType its discriminator; the id column is shared across types (#386)
	 */
	void removeGoalContainerFromGoalJoinTable(Long goalId, Long goalContainerId,
			String goalContainerType);

	/**
	 * Insert a single row into the goals_goalcontainers join table using a
	 * native query. Required to work around a Hibernate 6.5 bug where
	 * {@code @ManyToAny} collection insertion generates invalid parameterized SQL.
	 *
	 * @param goalId              the id of the goal
	 * @param goalContainerId     the id of the goal container to link
	 * @param goalContainerType   the discriminator string for the container type
	 */
	void addGoalContainerToGoalJoinTable(Long goalId, Long goalContainerId, String goalContainerType);

	/**
	 * Remove a single row from the actor_actorcontainers join table using a native query.
	 * Workaround for the Hibernate 6.5 {@code @ManyToAny} bug.
	 */
	void removeActorContainerFromActorJoinTable(Long actorId, Long actorContainerId,
			String actorContainerType);

	/**
	 * Insert a single row into the actor_actorcontainers join table using a native query.
	 * Workaround for the Hibernate 6.5 {@code @ManyToAny} bug.
	 */
	void addActorContainerToActorJoinTable(Long actorId, Long actorContainerId, String actorContainerType);

	/**
	 * Remove a single row from the story_storycontainers join table using a native query.
	 * Workaround for the Hibernate 6.5 {@code @ManyToAny} bug.
	 */
	void removeStoryContainerFromStoryJoinTable(Long storyId, Long storyContainerId,
			String storyContainerType);

	/**
	 * Insert a single row into the story_storycontainers join table using a native query.
	 * Workaround for the Hibernate 6.5 {@code @ManyToAny} bug.
	 */
	void addStoryContainerToStoryJoinTable(Long storyId, Long storyContainerId, String storyContainerType);

	/**
	 * #505: how many plain steps the project has. Scenarios used as steps are not counted: they
	 * are scenarios.
	 */
	int countPlainSteps(Project project);
}
