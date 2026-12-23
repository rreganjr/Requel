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
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.rreganjr.requel.project.impl.ActorImpl;

/**
 * #611: an actor from before the kind column has no kind after V60, which reads as a person nobody
 * chose. Plain Flyway and JDBC, no Spring context. Skipped (not failed) when Docker is not available.
 */
@Testcontainers(disabledWithoutDocker = true)
public class ActorKindMigrationMySqlIT {

	@Container
	static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	@Test
	void v60LeavesExistingActorsWithNoKind() throws Exception {
		migrateTo("59");
		try (Connection c = connect(); Statement s = c.createStatement()) {
			s.execute("SET FOREIGN_KEY_CHECKS = 0");
			s.execute("INSERT INTO actors (id, version, name, text, created_by_id, projectordomain_id)"
					+ " VALUES (1, 0, 'Payment Provider', 'Takes the payments.', 1, 1)");
		}

		migrateTo(null);

		try (Connection c = connect(); Statement s = c.createStatement()) {
			try (ResultSet rs = s.executeQuery("SELECT name, kind FROM actors WHERE id = 1")) {
				rs.next();
				assertEquals("Payment Provider", rs.getString(1));
				assertNull(rs.getString(2));
			}
			s.execute("UPDATE actors SET kind = 'SYSTEM' WHERE id = 1");
		}
		ActorImpl actor = new ActorImpl(null, null, "Payment Provider", "");
		assertNull(actor.getChosenKind());
		assertEquals(ActorKind.PERSON, actor.getKind(), "no kind reads as a person");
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
}
