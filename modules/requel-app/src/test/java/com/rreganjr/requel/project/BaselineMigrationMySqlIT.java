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

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.Random;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * #500: V47 on a real MySQL. The tables exist with the columns the entities map, a 256 KB export
 * round-trips through the LONGBLOB, and deleting a baseline row takes its content with it (the
 * H2 test schema has no such cascade; the store deletes both explicitly).
 */
@Testcontainers(disabledWithoutDocker = true)
public class BaselineMigrationMySqlIT {

	@Container
	static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	@Test
	void v47StoresALargeBaselineAndCascadesItsContent() throws Exception {
		Flyway.configure().dataSource(url(), MYSQL.getUsername(), MYSQL.getPassword())
				.locations("classpath:db/migration").load().migrate();

		// 256 KB: four times what a plain BLOB holds.
		// Not larger: the test server keeps max_allowed_packet at 1 MB, and the driver sends
		// bytes as hex, twice their size. A stock MySQL 8 server allows 64 MB.
		byte[] blob = new byte[256 * 1024];
		new Random(500).nextBytes(blob);
		try (Connection c = connect()) {
			long id;
			try (PreparedStatement ps = c.prepareStatement("INSERT INTO project_baselines"
					+ " (project_id, name, trigger_type, created_by_id, date_created,"
					+ " content_fingerprint, export_sha256, size_bytes)"
					+ " VALUES (42, NULL, 'DAILY', NULL, NOW(6), 'abc123abc123', ?, ?)",
					Statement.RETURN_GENERATED_KEYS)) {
				ps.setString(1, "0".repeat(64));
				ps.setLong(2, blob.length);
				ps.executeUpdate();
				try (ResultSet keys = ps.getGeneratedKeys()) {
					keys.next();
					id = keys.getLong(1);
				}
			}
			try (PreparedStatement ps = c.prepareStatement(
					"INSERT INTO project_baseline_contents (baseline_id, xml_gz) VALUES (?, ?)")) {
				ps.setLong(1, id);
				ps.setBytes(2, blob);
				ps.executeUpdate();
			}
			try (PreparedStatement ps = c.prepareStatement(
					"SELECT xml_gz FROM project_baseline_contents WHERE baseline_id = ?")) {
				ps.setLong(1, id);
				try (ResultSet rs = ps.executeQuery()) {
					rs.next();
					assertArrayEquals(blob, rs.getBytes(1));
				}
			}
			try (PreparedStatement ps = c.prepareStatement(
					"DELETE FROM project_baselines WHERE id = ?")) {
				ps.setLong(1, id);
				assertEquals(1, ps.executeUpdate());
			}
			try (PreparedStatement ps = c.prepareStatement(
					"SELECT 1 FROM project_baseline_contents WHERE baseline_id = ?")) {
				ps.setLong(1, id);
				try (ResultSet rs = ps.executeQuery()) {
					assertFalse(rs.next(), "the content goes with its baseline");
				}
			}
		}
	}

	/** #649: V63 gives the baselines already there their taker's username. */
	@Test
	void v63KeepsTheUsernamesOfExistingBaselines() throws Exception {
		Flyway.configure().dataSource(url(), MYSQL.getUsername(), MYSQL.getPassword())
				.locations("classpath:db/migration").cleanDisabled(false).load().clean();
		Flyway.configure().dataSource(url(), MYSQL.getUsername(), MYSQL.getPassword())
				.locations("classpath:db/migration").target("62").load().migrate();
		try (Connection c = connect(); Statement s = c.createStatement()) {
			s.execute("SET FOREIGN_KEY_CHECKS = 0"); // for the user's organization
			s.execute("INSERT INTO users (id, editable, email_address, hashed_password, username,"
					+ " version, organization_id) VALUES (900, 1, 'ana@example.com', 'x', 'ana', 0, 1)");
			for (String by : new String[] { "900", "NULL" }) {
				s.execute("INSERT INTO project_baselines (project_id, name, trigger_type,"
						+ " created_by_id, date_created, export_sha256, size_bytes) VALUES (42, NULL,"
						+ " 'DAILY', " + by + ", NOW(6), '" + "0".repeat(64) + "', 1)");
			}
		}
		Flyway.configure().dataSource(url(), MYSQL.getUsername(), MYSQL.getPassword())
				.locations("classpath:db/migration").load().migrate();
		try (Connection c = connect(); Statement s = c.createStatement();
				ResultSet rs = s.executeQuery("SELECT created_by_name, date_imported"
						+ " FROM project_baselines ORDER BY id")) {
			rs.next();
			assertEquals("ana", rs.getString(1));
			assertEquals(null, rs.getTimestamp(2));
			rs.next();
			assertEquals(null, rs.getString(1));
		}
	}

	private static Connection connect() throws Exception {
		return DriverManager.getConnection(url(), MYSQL.getUsername(), MYSQL.getPassword());
	}

	private static String url() {
		return MYSQL.getJdbcUrl() + "?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC";
	}
}
