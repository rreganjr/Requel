/*
 * $Id$
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 * This file is part of Requel - the Collaborative Requirments
 * Elicitation System.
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
package com.rreganjr.requel.mcp;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** #609: a read's failure reaches the MCP caller as a sentence, never "404 NOT_FOUND". */
class RequelMcpToolCallbackMessageTest {

	@Test
	void theReasonIsTheMessage() {
		assertThat(RequelMcpToolCallback.toolMessage(new ResponseStatusException(HttpStatus.NOT_FOUND,
				"The goal 9 isn't in the project 'p'."))).isEqualTo("The goal 9 isn't in the project 'p'.");
	}

	@Test
	void noReasonGetsASentenceForTheStatus() {
		assertThat(RequelMcpToolCallback.toolMessage(new ResponseStatusException(HttpStatus.NOT_FOUND)))
				.startsWith("Not found:").doesNotContain("NOT_FOUND");
		assertThat(RequelMcpToolCallback.toolMessage(new ResponseStatusException(HttpStatus.FORBIDDEN)))
				.contains("access");
	}
}
