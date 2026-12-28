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
package com.rreganjr.requel.project.impl.repository.jpa;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import com.rreganjr.validator.InvalidStateException;
import jakarta.persistence.NoResultException;
import jakarta.persistence.OptimisticLockException;
import jakarta.persistence.Query;

import org.hibernate.PropertyValueException;
import org.hibernate.StaleObjectStateException;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.LockAcquisitionException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.repository.jpa.AbstractJpaRepository;
import com.rreganjr.repository.jpa.ConstraintViolationExceptionAdapter;
import com.rreganjr.repository.jpa.ExceptionMapper;
import com.rreganjr.repository.jpa.GenericPropertyValueExceptionAdapter;
import com.rreganjr.repository.jpa.InvalidStateExceptionAdapter;
import com.rreganjr.repository.jpa.OptimisticLockExceptionAdapter;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.NoSuchPositionException;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorUse;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.StakeholderPermission;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.exception.NoSuchActorException;
import com.rreganjr.requel.project.exception.NoSuchGlossaryTermException;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.project.impl.AddActorPosition;
import com.rreganjr.requel.project.impl.AddGlossaryTermPosition;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;
import com.rreganjr.requel.project.impl.ProjectImpl;
import com.rreganjr.platform.identity.User;

/**
 * EJB3/JPA based repository
 * 
 * @author ron
 */
@Repository("projectRepository")
@Scope("singleton")
@Transactional(propagation = Propagation.REQUIRED, noRollbackFor = { NoSuchPositionException.class,
		NoSuchProjectException.class, EntityException.class })
public class JpaProjectRepository extends AbstractJpaRepository implements ProjectRepository {

	/**
	 * @param exceptionMapper
	 */
	@Autowired
	public JpaProjectRepository(ExceptionMapper exceptionMapper) {
		super(exceptionMapper);
		addExceptionAdapter(PropertyValueException.class,
				new GenericPropertyValueExceptionAdapter(), Project.class,
				ProjectOrDomainEntity.class, AddGlossaryTermPosition.class, AddActorPosition.class);

		addExceptionAdapter(InvalidStateException.class, new InvalidStateExceptionAdapter(),
				Project.class, ProjectOrDomainEntity.class, AddGlossaryTermPosition.class,
				AddActorPosition.class);

		addExceptionAdapter(ConstraintViolationException.class,
				new ConstraintViolationExceptionAdapter(EditProjectCommand.FIELD_NAME),
				Project.class, ProjectOrDomainEntity.class, AddGlossaryTermPosition.class,
				AddActorPosition.class);

		addExceptionAdapter(OptimisticLockException.class, new OptimisticLockExceptionAdapter(),
				Project.class, ProjectOrDomainEntity.class, AddGlossaryTermPosition.class,
				AddActorPosition.class);

		addExceptionAdapter(StaleObjectStateException.class, new OptimisticLockExceptionAdapter(),
				Project.class, ProjectOrDomainEntity.class, AddGlossaryTermPosition.class,
				AddActorPosition.class);

		addExceptionAdapter(LockAcquisitionException.class, new OptimisticLockExceptionAdapter(),
				Project.class, ProjectOrDomainEntity.class, AddGlossaryTermPosition.class,
				AddActorPosition.class);

		addExceptionAdapter(CannotAcquireLockException.class, new OptimisticLockExceptionAdapter(),
				Project.class, ProjectOrDomainEntity.class, AddGlossaryTermPosition.class,
				AddActorPosition.class);

        addExceptionAdapter(ObjectOptimisticLockingFailureException.class,
                new OptimisticLockExceptionAdapter(), Project.class, ProjectOrDomainEntity.class,
                AddGlossaryTermPosition.class, AddActorPosition.class);
	}

	@Override
	public <T> T findById(Class<T> entityType, Long id) throws NoSuchEntityException {
		// Entity names follow the "<Interface>Impl" convention (e.g. GoalImpl,
		// StoryImpl, ProjectImpl), so the impl class need not be imported here.
		String entityName = entityType.getSimpleName() + "Impl";
		try {
			Query query = getEntityManager()
					.createQuery("select e from " + entityName + " as e where e.id = :id");
			query.setParameter("id", id);
			Object entity = query.getSingleResult();
			// #514: an entity a domain owns is not part of any project; to a project read it isn't there.
			if (entity instanceof com.rreganjr.requel.project.ProjectOrDomainEntity owned
					&& org.hibernate.Hibernate.unproxy(owned.getProjectOrDomain()) instanceof com.rreganjr.requel.project.Domain) {
				throw new NoResultException();
			}
			if (entity instanceof com.rreganjr.requel.project.Domain) {
				throw new NoResultException();
			}
			return entityType.cast(entity);
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(entityType, new String[] { "id" },
					new Object[] { id });
		} catch (EntityException e) {
			throw e;
		} catch (Exception e) {
			throw convertException(e, entityType, null, EntityExceptionActionType.Reading);
		}
	}

	public Project findProjectByName(String name) throws NoSuchProjectException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(project) from ProjectImpl as project where project.name = :name");
			return (Project) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchProjectException.forName(name);
		} catch (Exception e) {
			throw convertException(e, Project.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Goal findGoalByProjectOrDomainAndName(ProjectOrDomain pod, String name)
			throws EntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(goal) from GoalImpl as goal where goal.projectOrDomain = :projectOrDomain and goal.name = :name");
			query.setParameter("projectOrDomain", pod);
			return (Goal) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Goal.class, new String[] { "project", "name" },
					new Object[] { pod, name });
		} catch (Exception e) {
			throw convertException(e, Goal.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Scenario findScenarioByProjectOrDomainAndName(ProjectOrDomain pod, String name)
			throws NoSuchEntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(scenario) from ScenarioImpl as scenario where scenario.projectOrDomain = :projectOrDomain and scenario.name = :name");
			query.setParameter("projectOrDomain", pod);
			return (Scenario) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Scenario.class, new String[] { "project", "name" },
					new Object[] { pod, name });
		} catch (Exception e) {
			throw convertException(e, Scenario.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Step findStepByProjectOrDomainAndName(ProjectOrDomain pod, String name)
			throws NoSuchEntityException {
		try {
			Query query = getEntityManager()
					.createQuery(
							// Issue #254: equality, not "like". With no wildcards in the value the two
							// behave the same, but a name containing % or _ matched OTHER entities
							// — and this finder now backs a uniqueness guard, so a false match
							// refuses a legitimate name. Same defect and same fix as #284's
							// findPosition.
							"select object(step) from StepImpl as step where step.projectOrDomain = :projectOrDomain and step.name = :name");
			query.setParameter("projectOrDomain", pod);
			return (Step) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Step.class, new String[] { "project", "name" },
					new Object[] { pod, name });
		} catch (Exception e) {
			throw convertException(e, Step.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Set<UserStakeholder> findUserStakeholdersWithPermission(StakeholderPermission permission) {
		Query query = getEntityManager().createQuery(
				"select s from UserStakeholderImpl s where :permission member of s.stakeholderPermissions");
		query.setParameter("permission", permission);
		return new HashSet<UserStakeholder>(query.getResultList());
	}

	@Override
	public java.util.Map<Long, Integer> countGoalsByStakeholder(ProjectOrDomain projectOrDomain) {
		java.util.Map<Long, Integer> counts = new java.util.HashMap<>();
		getEntityManager().createQuery("select s.id, count(distinct g.id) from AbstractStakeholder s"
				+ " join s.goals g where s.projectOrDomain = :projectOrDomain group by s.id", Object[].class)
				.setParameter("projectOrDomain", projectOrDomain).getResultList()
				.forEach(row -> counts.put((Long) row[0], ((Long) row[1]).intValue()));
		return counts;
	}

	@Override
	public List<ActorUse> findActorUses(ProjectOrDomain projectOrDomain, Actor actor) {
		List<ActorUse> uses = new java.util.ArrayList<>();
		uses.addAll(findActorUses(projectOrDomain, actor, "UseCaseImpl", ActorUse.USE_CASE));
		uses.addAll(findActorUses(projectOrDomain, actor, "StoryImpl", ActorUse.STORY));
		return uses;
	}

	private java.util.Collection<ActorUse> findActorUses(ProjectOrDomain projectOrDomain, Actor actor,
			String entity, String entityType) {
		record Use(Long actorId, Long itemId) {
		}
		java.util.Map<Use, ActorUse> uses = new java.util.LinkedHashMap<>();
		for (String association : List.of("primaryActor", "actors")) {
			boolean primary = association.equals("primaryActor");
			jakarta.persistence.TypedQuery<Object[]> query = getEntityManager().createQuery(
					"select a.id, i.id, i.name, i.entityKey from " + entity + " i join i." + association
							+ " a where i.projectOrDomain = :projectOrDomain"
							+ (actor == null ? "" : " and a.id = :actorId"), Object[].class)
					.setParameter("projectOrDomain", projectOrDomain);
			if (actor != null) {
				query.setParameter("actorId", actor.getId());
			}
			for (Object[] row : query.getResultList()) {
				ActorUse use = new ActorUse((Long) row[0], entityType, (Long) row[1], (String) row[2],
						(String) row[3], primary, !primary);
				uses.merge(new Use(use.actorId(), use.id()), use, (one, other) -> new ActorUse(
						one.actorId(), entityType, one.id(), one.name(), one.entityKey(), true, true));
			}
		}
		return uses.values().stream().sorted(java.util.Comparator.comparing(ActorUse::name,
				String.CASE_INSENSITIVE_ORDER).thenComparing(ActorUse::id)).toList();
	}

	@Override
	public Set<Step> findStepsByProjectOrDomain(ProjectOrDomain projectOrDomain) {
		try {
			Query query = getEntityManager().createQuery(
					"select step from StepImpl step where step.projectOrDomain = :projectOrDomain");
			query.setParameter("projectOrDomain", projectOrDomain);
			return new HashSet<Step>(query.getResultList());
		} catch (Exception e) {
			throw convertException(e, Step.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public boolean lockProject(Long projectId) {
		return !getEntityManager().createNativeQuery("SELECT id FROM pods WHERE id = :id FOR UPDATE")
				.setParameter("id", projectId).getResultList().isEmpty();
	}

	/** How many ids go in one statement. */
	private static final int ID_BATCH = 500;

	@Override
	@SuppressWarnings("unchecked")
	public void deletePlainSteps(ProjectOrDomain projectOrDomain) {
		try {
			// The whole of every list, not just the plain steps' places: a list that keeps a
			// sub-scenario at its old position would load with gaps where the steps were.
			getEntityManager().flush();
			getEntityManager().createNativeQuery("DELETE FROM scenario_steps WHERE scenario_id IN"
					+ " (SELECT id FROM scenarios WHERE projectordomain_id = :projectId)")
					.setParameter("projectId", projectOrDomain.getId()).executeUpdate();
			List<Long> all = getEntityManager().createQuery("select step.id from StepImpl step"
					+ " where step.projectOrDomain = :projectOrDomain and type(step) = StepImpl")
					.setParameter("projectOrDomain", projectOrDomain).getResultList();
			for (int from = 0; from < all.size(); from += ID_BATCH) {
				List<Long> ids = all.subList(from, Math.min(from + ID_BATCH, all.size()));
				getEntityManager().createNativeQuery("DELETE FROM scenario_steps WHERE step_id IN (:ids)")
						.setParameter("ids", ids).executeUpdate();
				getEntityManager().createNativeQuery("DELETE FROM terms_referers"
						+ " WHERE referer_type = :type AND referer_id IN (:ids)")
						.setParameter("type", Step.class.getName()).setParameter("ids", ids)
						.executeUpdate();
				// HQL, which also clears the steps' own join tables.
				getEntityManager().createQuery("delete from StepImpl step where step.id in (:ids)")
						.setParameter("ids", ids).executeUpdate();
			}
		} catch (Exception e) {
			throw convertException(e, Step.class, null, EntityExceptionActionType.Deleting);
		}
	}

	@Override
	public void restoreCreationDates(
			java.util.Map<Class<?>, java.util.Map<java.util.Date, List<Long>>> idsByDate) {
		try {
			getEntityManager().flush();
			idsByDate.forEach((type, dates) -> dates.forEach((date, all) -> {
				for (int from = 0; from < all.size(); from += ID_BATCH) {
					getEntityManager().createQuery("update " + type.getName()
							+ " e set e.dateCreated = :date where e.id in (:ids)")
							.setFlushMode(jakarta.persistence.FlushModeType.COMMIT)
							.setParameter("date", date, jakarta.persistence.TemporalType.TIMESTAMP)
							.setParameter("ids", all.subList(from, Math.min(from + ID_BATCH, all.size())))
							.executeUpdate();
				}
			}));
		} catch (Exception e) {
			throw convertException(e, null, null, EntityExceptionActionType.Updating);
		}
	}

	@Override
	public boolean isStepUsedByAnotherScenario(Step step, Scenario except) {
		try {
			Query query = getEntityManager().createQuery(
					"select count(s) from ScenarioImpl s where :step member of s.steps and s <> :except");
			query.setParameter("step", step);
			query.setParameter("except", except);
			return ((Number) query.getSingleResult()).longValue() > 0;
		} catch (Exception e) {
			throw convertException(e, Step.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public java.util.Map<Long, Set<Long>> findUsingScenarioIds(java.util.Collection<Long> stepIds) {
		java.util.Map<Long, Set<Long>> users = new java.util.HashMap<>();
		if (stepIds.isEmpty()) {
			return users;
		}
		try {
			for (Object[] row : getEntityManager().createQuery("select step.id, scenario.id"
					+ " from ScenarioImpl scenario join scenario.steps step where step.id in (:ids)", Object[].class)
					.setParameter("ids", stepIds).getResultList()) {
				users.computeIfAbsent((Long) row[0], id -> new HashSet<>()).add((Long) row[1]);
			}
			return users;
		} catch (Exception e) {
			throw convertException(e, Step.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Set<Long> findScenarioIdsUsedByUseCasesOrStories(java.util.Collection<Long> scenarioIds) {
		Set<Long> used = new HashSet<>();
		if (scenarioIds.isEmpty()) {
			return used;
		}
		try {
			for (String query : List.of(
					"select usecase.scenario.id from UseCaseImpl usecase where usecase.scenario.id in (:ids)",
					"select scenario.id from UseCaseImpl usecase join usecase.additionalScenarios scenario"
							+ " where scenario.id in (:ids)",
					"select scenario.id from StoryImpl story join story.scenarios scenario"
							+ " where scenario.id in (:ids)")) {
				used.addAll(getEntityManager().createQuery(query, Long.class).setParameter("ids", scenarioIds)
						.getResultList());
			}
			return used;
		} catch (Exception e) {
			throw convertException(e, Scenario.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	@SuppressWarnings("unchecked")
	public java.util.List<Step> findStepsNamingActor(Actor actor) {
		try {
			Query query = getEntityManager().createQuery(
					"select step from StepImpl step where step.actor = :actor order by step.id");
			query.setParameter("actor", actor);
			return query.getResultList();
		} catch (Exception e) {
			throw convertException(e, Step.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	@SuppressWarnings("unchecked")
	public java.util.List<UseCase> findUseCasesWithPrimaryScenario(Scenario scenario) {
		try {
			Query query = getEntityManager().createQuery(
					"select uc from UseCaseImpl uc where uc.scenario = :scenario order by uc.id");
			query.setParameter("scenario", scenario);
			return query.getResultList();
		} catch (Exception e) {
			throw convertException(e, UseCase.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Set<Scenario> findScenariosUsedByUseCase(UseCase usecase) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select s from ScenarioImpl s where :usecase member of s.usingUseCases");
			query.setParameter("usecase", usecase);
			return new HashSet<Scenario>(query.getResultList());
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Scenario.class, "usecase", usecase);
		} catch (Exception e) {
			throw convertException(e, Scenario.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public NonUserStakeholder findStakeholderByProjectOrDomainAndName(
			ProjectOrDomain projectOrDomain, String name) throws NoSuchEntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(stakeholder) from NonUserStakeholderImpl as stakeholder where stakeholder.projectOrDomain = :projectOrDomain and stakeholder.name = :name and stakeholder.user is null");
			query.setParameter("projectOrDomain", projectOrDomain);
			return (NonUserStakeholder) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Scenario.class, new String[] { "project", "name" },
					new Object[] { projectOrDomain, name });
		} catch (Exception e) {
			throw convertException(e, Scenario.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public UserStakeholder findStakeholderByProjectOrDomainAndUser(ProjectOrDomain projectOrDomain,
			User user) throws NoSuchEntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(stakeholder) from UserStakeholderImpl as stakeholder where stakeholder.projectOrDomain = :projectOrDomain and stakeholder.user = :user");
			query.setParameter("projectOrDomain", projectOrDomain);
			query.setParameter("user", user);
			return (UserStakeholder) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Scenario.class, new String[] { "project", "user" },
					new Object[] { projectOrDomain, user });
		} catch (Exception e) {
			throw convertException(e, Scenario.class, null, EntityExceptionActionType.Reading);
		}
	}

	public StakeholderPermission findStakeholderPermission(Class<?> entityType,
			StakeholderPermissionType permissionType) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(permission) from StakeholderPermissionImpl as permission where permission.entityType = :entityType and permission.permissionType = :permissionType");
			query.setParameter("entityType", entityType);
			query.setParameter("permissionType", permissionType);
			return (StakeholderPermission) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(StakeholderPermission.class, new String[] {
					"entityType", "permissionType" }, new Object[] { entityType, permissionType });
		} catch (Exception e) {
			throw convertException(e, StakeholderPermission.class, null,
					EntityExceptionActionType.Reading);
		}
	}

	@SuppressWarnings("unchecked")
	public java.util.List<Project> findAllProjects() {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(project) from ProjectImpl as project order by project.name");
			return query.getResultList();
		} catch (Exception e) {
			throw convertException(e, Project.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Set<Project> findActiveProjects(User user) {
		try {
			// #323: a query rather than role.getActiveProjects(), so the caller neither needs the
			// user to be managed nor pays to initialize the collection on it.
			Query query = getEntityManager().createQuery(
					"select p from ProjectUserRole r join r.activeProjects p where r.user = :user");
			query.setParameter("user", user);
			return new TreeSet<Project>(query.getResultList());
		} catch (Exception e) {
			throw convertException(e, Project.class, null, EntityExceptionActionType.Reading);
		}
	}

	public Set<StakeholderPermission> findAvailableStakeholderPermissions() {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(permission) from StakeholderPermissionImpl as permission");
			return new TreeSet<StakeholderPermission>(query.getResultList());
		} catch (Exception e) {
			throw convertException(e, StakeholderPermission.class, null,
					EntityExceptionActionType.Reading);
		}
	}

	/**
	 * @see com.rreganjr.requel.project.ProjectRepository#findAssistantStakeholderPermissions()
	 */
	@Override
	public Set<StakeholderPermission> findAssistantStakeholderPermissions() {
		// findStakeholderPermission throws when a row is absent, which is the behaviour this
		// needs: returning a short set would hand the assistant fewer permissions than it
		// needs and reproduce #302 somewhere new.
		Set<StakeholderPermission> permissions = new TreeSet<StakeholderPermission>();
		permissions.add(findStakeholderPermission(Annotation.class,
				StakeholderPermissionType.Edit));
		permissions.add(findStakeholderPermission(Annotation.class,
				StakeholderPermissionType.Delete));
		return permissions;
	}

	@Override
	public GlossaryTerm findGlossaryTermForProjectOrDomain(ProjectOrDomain projectOrDomain,
			String name) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(term) from GlossaryTermImpl as term "
							+ "where term.name = :name and "
							+ "term.projectOrDomain = :projectOrDomain");
			query.setParameter("projectOrDomain", projectOrDomain);
			return (GlossaryTerm) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchGlossaryTermException.forProjectOrDomainWithName(projectOrDomain, name);
		} catch (Exception e) {
			throw convertException(e, GlossaryTerm.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Set<GlossaryTerm> findGlossaryTermsForProjectOrDomainEntity(
			ProjectOrDomainEntity projectOrDomainEntity) {
		try {
			String entityType = projectOrDomainEntity.getProjectOrDomainEntityInterface().getName();
			Object entityId = getId(projectOrDomainEntity);

			// NOTE: there isn't a way to create an HQL query that crosses an
			// ANY relationship
			// boundary, so a native query is the only way
			Query query = getEntityManager()
					.createNativeQuery(
							"select term.* from terms term left outer join terms_referers referers on term.id=referers.term_id where referers.referer_type = :entityType and referers.referer_id = :entityId",
							GlossaryTermImpl.class);
			query.setParameter("entityType", entityType);
			query.setParameter("entityId", entityId);
			return new HashSet<GlossaryTerm>(query.getResultList());
		} catch (Exception e) {
			throw convertException(e, GlossaryTerm.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public void removeGlossaryTermReferer(GlossaryTerm term, ProjectOrDomainEntity referer) {
		try {
			Set<GlossaryTerm> affected = term != null ? Set.of(term)
					: findGlossaryTermsForProjectOrDomainEntity(referer);
			getEntityManager().flush();
			Query delete = getEntityManager().createNativeQuery("DELETE FROM terms_referers"
					+ " WHERE referer_type = :entityType AND referer_id = :entityId"
					+ (term != null ? " AND term_id = :termId" : ""));
			delete.setParameter("entityType",
					referer.getProjectOrDomainEntityInterface().getName());
			delete.setParameter("entityId", getId(referer));
			if (term != null) {
				delete.setParameter("termId", getId(term));
			}
			delete.executeUpdate();
			refreshTerms(affected);
		} catch (Exception e) {
			throw convertException(e, GlossaryTerm.class, null, EntityExceptionActionType.Updating);
		}
	}

	@Override
	public void removeAllGlossaryTermReferers(GlossaryTerm term) {
		try {
			getEntityManager().flush();
			getEntityManager().createNativeQuery("DELETE FROM terms_referers WHERE term_id = :termId")
					.setParameter("termId", getId(term))
					.executeUpdate();
			refreshTerms(Set.of(term));
		} catch (Exception e) {
			throw convertException(e, GlossaryTerm.class, null, EntityExceptionActionType.Updating);
		}
	}

	/** Reload managed terms so their referers match the rows just deleted. */
	private void refreshTerms(Set<GlossaryTerm> terms) {
		for (GlossaryTerm term : terms) {
			Object managed = getEntityManager().contains(term) ? term
					: getEntityManager().find(GlossaryTermImpl.class, getId(term));
			if (managed != null) {
				getEntityManager().refresh(managed);
			}
		}
	}

	public AddGlossaryTermPosition findAddGlossaryTermPosition(ProjectOrDomain projectOrDomain,
			String term) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(position) from AddGlossaryTermPosition as position "
							+ "left join position.issues as issue "
							+ "where issue.groupingObject = :projectOrDomain and "
							+ "issue.word like :term");
			query.setParameter("term", term.trim());
			query.setParameter("projectOrDomain", projectOrDomain);
			return (AddGlossaryTermPosition) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchPositionException.forAddingWordToGlossary(projectOrDomain, term);
		} catch (Exception e) {
			throw convertException(e, AddGlossaryTermPosition.class, null,
					EntityExceptionActionType.Reading);
		}
	}

	@Override
	public AddActorPosition findAddActorPosition(ProjectOrDomain projectOrDomain, String actorName) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(position) from AddActorPosition as position "
							+ "left join position.issues as issue "
							+ "where issue.groupingObject = :projectOrDomain and "
							+ "issue.word like :actorName");
			query.setParameter("actorName", actorName.trim());
			query.setParameter("projectOrDomain", projectOrDomain);
			return (AddActorPosition) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchPositionException.forAddingWordToGlossary(projectOrDomain, actorName);
		} catch (Exception e) {
			throw convertException(e, AddActorPosition.class, null,
					EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Actor findActorByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws EntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(actor) from ActorImpl as actor where actor.projectOrDomain = :projectOrDomain and actor.name = :name");
			query.setParameter("projectOrDomain", projectOrDomain);
			return (Actor) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchActorException.forProjectOrDomainWithName(projectOrDomain, name);
		} catch (Exception e) {
			throw convertException(e, Actor.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public Story findStoryByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws EntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(story) from StoryImpl as story where story.projectOrDomain = :projectOrDomain and story.name = :name");
			query.setParameter("projectOrDomain", projectOrDomain);
			return (Story) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchActorException.forProjectOrDomainWithName(projectOrDomain, name);
		} catch (Exception e) {
			throw convertException(e, Story.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public UseCase findUseCaseByProjectOrDomainAndName(ProjectOrDomain projectOrDomain, String name)
			throws EntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(usecase) from UseCaseImpl as usecase where usecase.projectOrDomain = :projectOrDomain and usecase.name = :name");
			query.setParameter("projectOrDomain", projectOrDomain);
			return (UseCase) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchActorException.forProjectOrDomainWithName(projectOrDomain, name);
		} catch (Exception e) {
			throw convertException(e, UseCase.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public ReportGenerator findReportGeneratorByProjectOrDomainAndName(
			ProjectOrDomain projectOrDomain, String name) throws EntityException {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(reportGenerator) from ReportGeneratorImpl as reportGenerator where reportGenerator.projectOrDomain = :projectOrDomain and reportGenerator.name = :name");
			query.setParameter("projectOrDomain", projectOrDomain);
			return (ReportGenerator) singleResultByName(query, name);
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(Scenario.class, new String[] { "project", "name" },
					new Object[] { projectOrDomain, name });
		} catch (Exception e) {
			throw convertException(e, Scenario.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public void removeGoalContainerFromGoalJoinTable(Long goalId, Long goalContainerId,
			String goalContainerType) {
		// #386: by type too; goalcontainer_id is shared across container types.
		getEntityManager()
				.createNativeQuery("DELETE FROM goals_goalcontainers WHERE goal_id = :goalId"
						+ " AND goalcontainer_id = :containerId AND goalcontainer_type = :containerType")
				.setParameter("goalId", goalId)
				.setParameter("containerId", goalContainerId)
				.setParameter("containerType", goalContainerType)
				.executeUpdate();
	}

	@Override
	public void addGoalContainerToGoalJoinTable(Long goalId, Long goalContainerId, String goalContainerType) {
		getEntityManager()
				.createNativeQuery(
						"INSERT IGNORE INTO goals_goalcontainers (goal_id, goalcontainer_id, goalcontainer_type) VALUES (:goalId, :containerId, :containerType)")
				.setParameter("goalId", goalId)
				.setParameter("containerId", goalContainerId)
				.setParameter("containerType", goalContainerType)
				.executeUpdate();
	}

	@Override
	public void removeActorContainerFromActorJoinTable(Long actorId, Long actorContainerId,
			String actorContainerType) {
		// #386: by type too; actorcontainer_id is shared across container types.
		getEntityManager()
				.createNativeQuery("DELETE FROM actor_actorcontainers WHERE actor_id = :actorId"
						+ " AND actorcontainer_id = :containerId AND actorcontainer_type = :containerType")
				.setParameter("actorId", actorId)
				.setParameter("containerId", actorContainerId)
				.setParameter("containerType", actorContainerType)
				.executeUpdate();
	}

	@Override
	public void addActorContainerToActorJoinTable(Long actorId, Long actorContainerId, String actorContainerType) {
		getEntityManager()
				.createNativeQuery(
						"INSERT IGNORE INTO actor_actorcontainers (actor_id, actorcontainer_id, actorcontainer_type) VALUES (:actorId, :containerId, :containerType)")
				.setParameter("actorId", actorId)
				.setParameter("containerId", actorContainerId)
				.setParameter("containerType", actorContainerType)
				.executeUpdate();
	}

	@Override
	public void removeStoryContainerFromStoryJoinTable(Long storyId, Long storyContainerId,
			String storyContainerType) {
		// #386: by type too; storycontainer_id is shared across container types.
		getEntityManager()
				.createNativeQuery("DELETE FROM story_storycontainers WHERE story_id = :storyId"
						+ " AND storycontainer_id = :containerId AND storycontainer_type = :containerType")
				.setParameter("storyId", storyId)
				.setParameter("containerId", storyContainerId)
				.setParameter("containerType", storyContainerType)
				.executeUpdate();
	}

	@Override
	public void addStoryContainerToStoryJoinTable(Long storyId, Long storyContainerId, String storyContainerType) {
		getEntityManager()
				.createNativeQuery(
						"INSERT IGNORE INTO story_storycontainers (story_id, storycontainer_id, storycontainer_type) VALUES (:storyId, :containerId, :containerType)")
				.setParameter("storyId", storyId)
				.setParameter("containerId", storyContainerId)
				.setParameter("containerType", storyContainerType)
				.executeUpdate();
	}


	/**
	 * Runs a lookup by name: the query's {@code :name} parameter is the name as given, and if
	 * nothing matches, the name trimmed.
	 *
	 * <p>#398: the lookups used to trim the name and match it with LIKE. A name saved with a
	 * trailing space ("Goal ") could then never be found, LIKE doesn't pad, so relating that goal
	 * failed with "no goal found"; and {@code _} and {@code %} in a name were wildcards. Names
	 * are now saved trimmed and matched with {@code =}; trying the name as given first still
	 * finds one saved with spaces before that.
	 */
	private Object singleResultByName(Query query, String name) {
		query.setParameter("name", name);
		try {
			return query.getSingleResult();
		} catch (NoResultException e) {
			String trimmed = name.trim();
			if (trimmed.equals(name)) {
				throw e;
			}
			query.setParameter("name", trimmed);
			return query.getSingleResult();
		}
	}

	@Override
	public int countPlainSteps(Project project) {
		// Bind the managed entity: a caller can hold a proxy Hibernate can't bind (#504).
		ProjectImpl managed = getEntityManager().find(ProjectImpl.class, project.getId());
		Long count = getEntityManager()
				.createQuery("select count(e) from StepImpl e where e.projectOrDomain = :project"
						+ " and type(e) = StepImpl", Long.class)
				.setParameter("project", managed)
				.getSingleResult();
		return count.intValue();
	}
}
