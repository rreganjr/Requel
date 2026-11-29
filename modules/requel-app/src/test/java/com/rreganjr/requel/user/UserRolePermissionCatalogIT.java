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
package com.rreganjr.requel.user;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.user.impl.AbstractUserRole;
import com.rreganjr.requel.user.impl.JpaUserRolePermission;

/**
 * #500: the role-permission catalog ({@link AbstractUserRole#userRoleTypePermissions}) is static,
 * so it is shared by every Spring context in the JVM and holds the entities of whichever context
 * initialized last, ids included. Resolving permissions merged those entities, and a merge of an
 * id that belongs to a different row in this database overwrote that row. On CI a MySQL IT that
 * started the first context did exactly that, and every H2 context after it lost createProjects.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
public class UserRolePermissionCatalogIT extends AbstractIntegrationTestCase {

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private PlatformTransactionManager transactionManager;

	@Test
	void aCatalogEntryCarryingAnotherDatabasesIdOverwritesNothing() throws Exception {
		initializeBaselineData();
		String sql = "select id, role_type, name from user_role_permissions order by id";
		List<Map<String, Object>> before = jdbc.queryForList(sql);
		Long createProjectsId = jdbc.queryForObject("select id from user_role_permissions"
				+ " where name = 'createProjects'", Long.class);
		Long otherId = jdbc.queryForObject("select min(id) from user_role_permissions"
				+ " where name <> 'createProjects'", Long.class);

		// What another context leaves behind: createProjects, under an id this database uses for
		// a different permission.
		JpaUserRolePermission foreign = new JpaUserRolePermission(ProjectUserRole.class,
				ProjectUserRole.createProjects.getName());
		ReflectionTestUtils.setField(foreign, "id", otherId);
		Set<UserRolePermission> saved = AbstractUserRole.userRoleTypePermissions
				.get(ProjectUserRole.class);
		Set<UserRolePermission> catalog = new HashSet<>();
		catalog.add(foreign);
		AbstractUserRole.userRoleTypePermissions.put(ProjectUserRole.class, catalog);
		try {
			Set<UserRolePermission> resolved = new TransactionTemplate(transactionManager)
					.execute(status -> getUserRepository().findUserRolePermissions(
							ProjectUserRole.class));

			assertThat(resolved).hasSize(1);
			UserRolePermission permission = resolved.iterator().next();
			assertThat(permission.getName()).isEqualTo("createProjects");
			assertThat((Object) ReflectionTestUtils.invokeMethod(permission, "getId")).isEqualTo(createProjectsId);
			assertThat(jdbc.queryForList(sql)).isEqualTo(before);
		} finally {
			AbstractUserRole.userRoleTypePermissions.put(ProjectUserRole.class, saved);
		}
	}
}
