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
package com.rreganjr.requel.assistant.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadConstraints;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/** #705: which output schema is read, and what the caller gets when it can't be. */
class OutputSchemasTest {

	@Test
	void aKnownSchemaIsRead() {
		assertThat(new OutputSchemas(new ObjectMapper()).schema("RequirementsReviewOutput", "1")
				.path("properties").has("findings")).isTrue();
	}

	@Test
	void anUnknownSchemaIsNamed() {
		assertThatThrownBy(() -> new OutputSchemas(new ObjectMapper()).schema("Nope", "1"))
				.isInstanceOf(IllegalStateException.class).hasMessage("unknown output schema Nope:1");
	}

	@Test
	void aSchemaTheParserRefusesIsNamed() {
		// The bundled files are good, so the parser is the one that refuses: no nesting allowed.
		ObjectMapper refusing = JsonMapper.builder(JsonFactory.builder()
				.streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(1).build())
				.build()).build();

		assertThatThrownBy(() -> new OutputSchemas(refusing).schema("RequirementsReviewOutput", "1"))
				.isInstanceOf(IllegalStateException.class)
				.hasMessageStartingWith("could not read output schema /")
				.hasCauseInstanceOf(JacksonException.class);
	}
}
