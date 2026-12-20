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
package com.rreganjr.requel.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * The V46 migration (#501) on a database that already has stakeholder permissions: migrate to
 * V45, where {@code permission_type} is still V1's {@code enum('Delete','Edit','Grant')} and
 * refuses {@code Approve}, write the rows an install holds, then migrate to the latest version.
 * The existing rows survive unchanged, {@code Approve} can be stored, and each reviewable table
 * has its review columns with Draft as the default.
 */
@Testcontainers(disabledWithoutDocker = true)
public class ReviewApprovalMigrationMySqlIT {

	@Container
	static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	private static final List<String> REVIEWABLE_TABLES =
			List.of("goals", "stories", "usecases", "scenarios", "actors", "terms");

	@Test
	void v46KeepsPermissionRowsAndAddsApproveAndTheReviewColumns() throws Exception {
		migrateTo("45");
		Set<String> before;
		try (Connection c = connect()) {
			insertPermission(c, "com.rreganjr.requel.project.Goal", "Edit");
			insertPermission(c, "com.rreganjr.requel.project.Goal", "Delete");
			insertPermission(c, "com.rreganjr.requel.project.Goal", "Grant");
			insertPermission(c, "com.rreganjr.requel.project.Project", "Grant");
			// The reason for V46: the V1 enum column refuses the new value (strict mode).
			assertThrows(SQLException.class,
					() -> insertPermission(c, "com.rreganjr.requel.project.Goal", "Approve"));
			before = permissions(c);
		}

		migrateTo(null);

		try (Connection c = connect()) {
			assertEquals(before, permissions(c), "existing permission rows are unchanged");
			insertPermission(c, "com.rreganjr.requel.project.Goal", "Approve");
			assertTrue(permissions(c).contains("com.rreganjr.requel.project.Goal:Approve"));
			// the unique key on (entity_type, permission_type) survives the column change
			assertThrows(SQLException.class,
					() -> insertPermission(c, "com.rreganjr.requel.project.Goal", "Approve"));

			for (String table : REVIEWABLE_TABLES) {
				assertEquals("'Draft'", columnDefault(c, table, "review_status"),
						table + ".review_status defaults to Draft");
				assertEquals("NO", nullable(c, table, "review_status"), table);
				assertEquals("YES", nullable(c, table, "approved_by_id"), table);
				assertEquals("YES", nullable(c, table, "approved_at"), table);
				assertEquals("YES", nullable(c, table, "approval_fingerprint"), table);
			}
		}
	}

	private static void migrateTo(String version) {
		var config = Flyway.configure()
				.dataSource(url(), MYSQL.getUsername(), MYSQL.getPassword())
				.locations("classpath:db/migration");
		if (version != null) {
			config = config.target(version);
		}
		config.load().migrate();
	}

	private static Connection connect() throws Exception {
		return DriverManager.getConnection(url(), MYSQL.getUsername(), MYSQL.getPassword());
	}

	private static String url() {
		return MYSQL.getJdbcUrl() + "?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC";
	}

	private static void insertPermission(Connection c, String entityType, String permissionType)
			throws SQLException {
		try (PreparedStatement ps = c.prepareStatement(
				"INSERT INTO stakeholder_permissions (entity_type, permission_type) VALUES (?, ?)")) {
			ps.setString(1, entityType);
			ps.setString(2, permissionType);
			ps.executeUpdate();
		}
	}

	private static Set<String> permissions(Connection c) throws SQLException {
		Set<String> rows = new TreeSet<>();
		try (Statement s = c.createStatement();
				ResultSet rs = s.executeQuery(
						"SELECT entity_type, permission_type FROM stakeholder_permissions")) {
			while (rs.next()) {
				rows.add(rs.getString(1) + ":" + rs.getString(2));
			}
		}
		return rows;
	}

	private static String columnDefault(Connection c, String table, String column) throws SQLException {
		String value = column(c, table, column, "COLUMN_DEFAULT");
		// MySQL reports a string default without quotes; normalise for the assertion
		return value == null ? null : "'" + value.replace("'", "") + "'";
	}

	private static String nullable(Connection c, String table, String column) throws SQLException {
		return column(c, table, column, "IS_NULLABLE");
	}

	private static String column(Connection c, String table, String column, String what)
			throws SQLException {
		try (PreparedStatement ps = c.prepareStatement("SELECT " + what
				+ " FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()"
				+ " AND TABLE_NAME = ? AND COLUMN_NAME = ?")) {
			ps.setString(1, table);
			ps.setString(2, column);
			try (ResultSet rs = ps.executeQuery()) {
				assertTrue(rs.next(), table + "." + column + " exists");
				return rs.getString(1);
			}
		}
	}
}
