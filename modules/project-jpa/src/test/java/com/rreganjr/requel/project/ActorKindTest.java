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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

/** #611: an actor's kind by name, as an import or a command gives it. */
class ActorKindTest {

	@Test
	void aNameIsReadInAnyCase() {
		assertThat(ActorKind.parse("PERSON")).isEqualTo(ActorKind.PERSON);
		assertThat(ActorKind.parse(" system ")).isEqualTo(ActorKind.SYSTEM);
	}

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = { "", "  ", "Robot" })
	void anythingElseIsRefusedWithTheNamesItExpects(String text) {
		assertThatIllegalArgumentException().isThrownBy(() -> ActorKind.parse(text))
				.withMessage("Unknown actor kind " + text + ": expected PERSON or SYSTEM");
	}
}
