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

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * #542: V48 on a real MySQL. Each keyed table has a nullable entity_key and a unique key on
 * (project, key) named uk_&lt;table&gt;_entity_key, which refuses a repeated key in one project,
 * allows it in another, and allows any number of nulls (rows the startup backfill hasn't keyed
 * yet).
 */
@Testcontainers(disabledWithoutDocker = true)
public class EntityKeyMigrationMySqlIT {

	@Container
	static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	@Test
	void v48AddsAKeyUniquePerProjectToEachKeyedTable() throws Exception {
		Flyway.configure().dataSource(url(), MYSQL.getUsername(), MYSQL.getPassword())
				.locations("classpath:db/migration").load().migrate();

		try (Connection c = connect()) {
			for (String table : List.of("goals", "stories", "actors", "usecases", "scenarios", "terms")) {
				try (PreparedStatement ps = c.prepareStatement("SELECT is_nullable, character_maximum_length"
						+ " FROM information_schema.columns WHERE table_schema = DATABASE()"
						+ " AND table_name = ? AND column_name = 'entity_key'")) {
					ps.setString(1, table);
					try (ResultSet rs = ps.executeQuery()) {
						assertTrue(rs.next(), table + " has entity_key");
						assertEquals("YES", rs.getString(1), table);
						assertEquals(9, rs.getInt(2), table);
					}
				}
				try (PreparedStatement ps = c.prepareStatement("SELECT GROUP_CONCAT(column_name"
						+ " ORDER BY seq_in_index) FROM information_schema.statistics"
						+ " WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?"
						+ " AND non_unique = 0")) {
					ps.setString(1, table);
					ps.setString(2, "uk_" + table + "_entity_key");
					try (ResultSet rs = ps.executeQuery()) {
						assertTrue(rs.next());
						assertEquals("projectordomain_id,entity_key", rs.getString(1), table);
					}
				}
			}

			try (Statement s = c.createStatement()) {
				s.execute("SET FOREIGN_KEY_CHECKS = 0");
			}
			insertGoal(c, 1, "a", null);
			insertGoal(c, 1, "b", null);
			insertGoal(c, 1, "c", "GO-7Q2K9M");
			insertGoal(c, 2, "c", "GO-7Q2K9M");
			SQLException clash = assertThrows(SQLException.class, () -> insertGoal(c, 1, "d", "GO-7Q2K9M"));
			assertTrue(clash.getMessage().contains("uk_goals_entity_key"), clash.getMessage());
		}
	}

	private static void insertGoal(Connection c, long project, String name, String key) throws SQLException {
		try (PreparedStatement ps = c.prepareStatement("INSERT INTO goals (projectordomain_id, name,"
				+ " version, created_by_id, date_created, entity_key) VALUES (?, ?, 0, 1, NOW(6), ?)")) {
			ps.setLong(1, project);
			ps.setString(2, name);
			ps.setString(3, key);
			ps.executeUpdate();
		}
	}

	private static Connection connect() throws Exception {
		return DriverManager.getConnection(url(), MYSQL.getUsername(), MYSQL.getPassword());
	}

	private static String url() {
		return MYSQL.getJdbcUrl() + "?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC";
	}
}
