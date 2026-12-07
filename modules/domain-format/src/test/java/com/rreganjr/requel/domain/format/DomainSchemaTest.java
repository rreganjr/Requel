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
package com.rreganjr.requel.domain.format;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

/**
 * #514: domain.xsd and the project.xsd it includes are read from the classpath, with every URL
 * access refused. Inside the app's jar they have jar:nested: URLs, and an include fetched by URL
 * was refused there (a 500 on LoadDomain); validating here proves nothing is fetched by URL.
 */
class DomainSchemaTest {

	private static final String VALID = """
			<?xml version="1.0" encoding="UTF-8"?>
			<domain xmlns="http://www.rreganjr.com/requel" key="schema-test" version="1">
			    <name>Schema Test</name>
			    <goals>
			        <goal id="G1" revision="1">
			            <text>A goal.</text>
			            <name>A goal</name>
			        </goal>
			    </goals>
			    <questions>
			        <question severity="HIGH">
			            <text>Which?</text>
			            <option>
			                <text>This one</text>
			                <adds><ref id="G1"/></adds>
			            </option>
			        </question>
			    </questions>
			</domain>
			""";

	@Test
	void aValidFileHasNoProblems() {
		assertThat(DomainSchema.validate(VALID.getBytes(StandardCharsets.UTF_8))).isEmpty();
	}

	@Test
	void everyProblemIsReportedWithItsLine() {
		String invalid = VALID.replace("severity=\"HIGH\"", "severity=\"URGENT\"")
				.replace("key=\"schema-test\"", "key=\"Not A Key\"");
		assertThat(DomainSchema.validate(invalid.getBytes(StandardCharsets.UTF_8)))
				.hasSizeGreaterThanOrEqualTo(2)
				.allMatch(problem -> problem.line() > 0)
				.anyMatch(problem -> problem.message().contains("URGENT"))
				.anyMatch(problem -> problem.message().contains("Not A Key"));
	}

	@Test
	void aRefToNothingInTheFileIsAProblem() {
		String invalid = VALID.replace("<ref id=\"G1\"/>", "<ref id=\"G9\"/>");
		assertThat(DomainSchema.validate(invalid.getBytes(StandardCharsets.UTF_8)))
				.anyMatch(problem -> problem.message().contains("G9"));
	}

	@Test
	void malformedXmlIsAProblemNotAnException() {
		assertThat(DomainSchema.validate("<domain".getBytes(StandardCharsets.UTF_8))).isNotEmpty();
	}
}
