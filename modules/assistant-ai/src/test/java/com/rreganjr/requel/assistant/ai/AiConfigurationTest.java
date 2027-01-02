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

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** #705: a variable that lost its effect with Spring AI 2 is named once at startup. */
@ExtendWith(OutputCaptureExtension.class)
class AiConfigurationTest {

	private final ApplicationContextRunner runner = new ApplicationContextRunner()
			.withUserConfiguration(AiConfiguration.class);

	@Test
	void warnsOnceWhenTheCompletionsPathIsSet(CapturedOutput output) {
		runner.withPropertyValues("REQUEL_AI_COMPLETIONS_PATH=/v2/chat/completions")
				.run(context -> assertThat(context).hasNotFailed());

		assertThat(output).containsOnlyOnce("REQUEL_AI_COMPLETIONS_PATH is set but no longer");
	}

	@Test
	void saysNothingWhenItIsNotSet(CapturedOutput output) {
		runner.run(context -> assertThat(context).hasNotFailed());

		assertThat(output).doesNotContain("REQUEL_AI_COMPLETIONS_PATH");
	}
}
