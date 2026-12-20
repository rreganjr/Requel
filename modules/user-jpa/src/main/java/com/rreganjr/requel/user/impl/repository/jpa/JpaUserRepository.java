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
package com.rreganjr.requel.user.impl.repository.jpa;

import java.util.HashSet;
import java.util.Set;

import jakarta.persistence.NoResultException;
import jakarta.persistence.OptimisticLockException;
import jakarta.persistence.FlushModeType;
import jakarta.persistence.Query;

import org.hibernate.PropertyValueException;
import org.hibernate.StaleObjectStateException;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.LockAcquisitionException;
import com.rreganjr.validator.InvalidStateException;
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
import com.rreganjr.repository.jpa.UserPropertyValueExceptionAdapter;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.user.impl.AbstractUserRole;
import com.rreganjr.requel.user.impl.JpaUserRolePermission;
import com.rreganjr.requel.user.Organization;
import com.rreganjr.requel.user.impl.OrganizationImpl;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.UserRole;
import com.rreganjr.requel.user.UserRolePermission;
import com.rreganjr.requel.user.UserSet;
import com.rreganjr.requel.user.exception.NoSuchOrganizationException;
import com.rreganjr.requel.user.exception.NoSuchUserException;
import com.rreganjr.requel.user.impl.UserSetImpl;

/**
 * @author ron
 */
@Repository("userRepository")
@Scope("singleton")
@Transactional(propagation = Propagation.REQUIRED, noRollbackFor = { NoSuchUserException.class,
		NoSuchOrganizationException.class, EntityException.class })
public class JpaUserRepository extends AbstractJpaRepository implements UserRepository {

	/**
	 * 
	 */
	@Autowired
	public JpaUserRepository(ExceptionMapper exceptionMapper) {
		super(exceptionMapper);
		addExceptionAdapter(PropertyValueException.class, new UserPropertyValueExceptionAdapter(),
				User.class);
		addExceptionAdapter(PropertyValueException.class,
				new GenericPropertyValueExceptionAdapter(), Organization.class, UserRole.class,
				UserRolePermission.class);

		addExceptionAdapter(InvalidStateException.class, new InvalidStateExceptionAdapter(),
				User.class, Organization.class, UserRole.class, UserRolePermission.class);

		addExceptionAdapter(ConstraintViolationException.class,
				new ConstraintViolationExceptionAdapter("username"), User.class);

		addExceptionAdapter(OptimisticLockException.class, new OptimisticLockExceptionAdapter(),
				User.class, Organization.class, UserRole.class, UserRolePermission.class);

		addExceptionAdapter(StaleObjectStateException.class, new OptimisticLockExceptionAdapter(),
				User.class, Organization.class, UserRole.class, UserRolePermission.class);

		addExceptionAdapter(LockAcquisitionException.class, new OptimisticLockExceptionAdapter(),
				User.class, Organization.class, UserRole.class, UserRolePermission.class);

		addExceptionAdapter(CannotAcquireLockException.class, new OptimisticLockExceptionAdapter(),
				User.class, Organization.class, UserRole.class, UserRolePermission.class);

        addExceptionAdapter(ObjectOptimisticLockingFailureException.class,
                new OptimisticLockExceptionAdapter(), User.class, Organization.class,
                UserRole.class, UserRolePermission.class);

	}

	public User findUserByUsername(String username) throws NoSuchUserException {
		try {
			// #398: = not LIKE, so _ and % in a username aren't wildcards.
			// TODO: use named query so it can be configured externally
            Query query = getEntityManager().createQuery(
                    "select object(user) from UserImpl as user where user.username = :username");
            query.setParameter("username", username);
			return (User) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchUserException.forUsername(username);
		} catch (Exception e) {
			throw convertException(e, User.class, null, EntityExceptionActionType.Reading);
		}
	}

	@Override
	public User findUserById(Long id) {
		if (id == null) {
			return null;
		}
		// Returns null when absent (per the interface contract) — used by the PAT auth path (#73).
		return getEntityManager().find(com.rreganjr.requel.user.impl.UserImpl.class, id);
	}

	public UserSet findUsers() {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(user) from UserImpl as user");
			return new UserSetImpl(query.getResultList());
		} catch (NoResultException e) {
			return (UserSet) new HashSet<User>();
		} catch (Exception e) {
			throw convertException(e, UserSet.class, null, EntityExceptionActionType.Reading);
		}
	}

	public UserSet findUsersForRole(Class<? extends UserRole> roleType) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select user from UserImpl user join user.userRoles role where role.roleType = :roleType");
			query.setParameter("roleType", roleType.getName());
			return new UserSetImpl(query.getResultList());
		} catch (NoResultException e) {
			return (UserSet) new HashSet<User>();
		} catch (Exception e) {
			throw convertException(e, UserSet.class, null, EntityExceptionActionType.Reading);
		}
	}

	public Organization findOrganizationById(Long id) {
		OrganizationImpl org = getEntityManager().find(OrganizationImpl.class, id);
		if (org == null) {
			throw NoSuchOrganizationException.forName("id=" + id);
		}
		return org;
	}

	public Organization findOrganizationByName(String name) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(organization) from OrganizationImpl as organization where name = :name");
			query.setParameter("name", name);
			return (Organization) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchOrganizationException.forName(name);
		} catch (Exception e) {
			throw convertException(e, Organization.class, null, EntityExceptionActionType.Reading);
		}
	}

	public Set<Organization> findOrganizations() {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager().createQuery(
					"select object(organization) from OrganizationImpl as organization");
			return new HashSet<Organization>(query.getResultList());
		} catch (Exception e) {
			throw convertException(e, Organization.class, null, EntityExceptionActionType.Reading);
		}
	}

	public Set<String> getOrganizationNames() {
		Set<String> orgNames = new HashSet<String>();
		for (Organization org : findOrganizations()) {
			orgNames.add(org.getName());
		}
		return orgNames;
	}

	public UserRolePermission findUserRolePermission(Class<? extends UserRole> userRoleType,
			String name) {
		try {
			// TODO: use named query so it can be configured externally
			Query query = getEntityManager()
					.createQuery(
							"select object(permission) from UserRolePermission as permission where userRoleType like :userRoleType and name like :name");
			query.setParameter("userRoleType", userRoleType.getName());
			query.setParameter("name", name);
			return (UserRolePermission) query.getSingleResult();
		} catch (NoResultException e) {
			throw NoSuchEntityException.byQuery(UserRolePermission.class, "name", name);
		} catch (Exception e) {
			throw convertException(e, Organization.class, null, EntityExceptionActionType.Reading);
		}
	}

	public Set<UserRolePermission> findUserRolePermissions(Class<? extends UserRole> userRoleType) {
		// Look each permission up by name. The static catalog is shared by every Spring context in
		// the JVM and keeps the entities of whichever context initialized it last, ids included; a
		// merge of one of those into another database overwrote whatever row held that id there
		// (#500: a MySQL IT that ran first left every H2 context without createProjects).
		Set<UserRolePermission> permissions = new HashSet<UserRolePermission>();
		for (UserRolePermission permission : AbstractUserRole
				.getAvailableUserRolePermissions(userRoleType)) {
			try {
				permissions.add(findUserRolePermission(userRoleType, permission.getName()));
			} catch (NoSuchEntityException e) {
				permissions.add(persist(new JpaUserRolePermission(userRoleType, permission.getName())));
			}
		}
		return permissions;
	}

	public Set<Class<? extends UserRole>> findUserRoleTypes() {
		return AbstractUserRole.getAvailableUserRoles();
	}
}
