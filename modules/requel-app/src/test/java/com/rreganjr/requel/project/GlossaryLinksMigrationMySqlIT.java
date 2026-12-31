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

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * #653: V66 puts back the links of a glossary term that lost one of two model elements, or of two
 * relationships, with the same type and name, and leaves the ones that are there alone.
 */
@Testcontainers(disabledWithoutDocker = true)
public class GlossaryLinksMigrationMySqlIT {

	@Container
	static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	@Test
	void v66RestoresTheLinksThatAnItemHasAndItsTermLost() throws Exception {
		migrateTo("65");
		try (Connection c = connect()) {
			exec(c, "SET FOREIGN_KEY_CHECKS = 0");
			exec(c, "INSERT INTO terms (id, version, name, created_by_id, projectordomain_id) VALUES"
					+ " (1, 1, 'Web service', 1, 1), (2, 1, 'Ledger', 1, 1)");
			exec(c, "INSERT INTO solution_elements_glossary_terms (solution_element_impl_id,"
					+ " glossary_terms_id) VALUES (10, 1), (11, 1), (11, 2)");
			exec(c, "INSERT INTO model_relationships_glossary_terms (model_relationship_impl_id,"
					+ " glossary_terms_id) VALUES (10, 1), (12, 1)");
			exec(c, "INSERT INTO terms_referers (term_id, referer_type, referer_id) VALUES"
					+ " (1, 'com.rreganjr.requel.project.SolutionElement', 10),"
					+ " (1, 'com.rreganjr.requel.project.ModelRelationship', 12),"
					+ " (1, 'com.rreganjr.requel.project.Goal', 11)");
		}

		migrateTo(null);

		assertEquals(List.of("1:Goal:11", "1:ModelRelationship:10", "1:ModelRelationship:12",
				"1:SolutionElement:10", "1:SolutionElement:11", "2:SolutionElement:11"), rows(),
				"each item that lists a term is in the term's list once, and nothing else changes");
	}

	private static List<String> rows() throws Exception {
		List<String> rows = new ArrayList<>();
		try (Connection c = connect();
				Statement s = c.createStatement();
				ResultSet rs = s.executeQuery("SELECT term_id, SUBSTRING_INDEX(referer_type, '.', -1),"
						+ " referer_id FROM terms_referers ORDER BY 1, 2, 3")) {
			while (rs.next()) {
				rows.add(rs.getLong(1) + ":" + rs.getString(2) + ":" + rs.getLong(3));
			}
		}
		return rows;
	}

	private static void exec(Connection c, String sql) throws SQLException {
		try (Statement s = c.createStatement()) {
			s.execute(sql);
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
}
