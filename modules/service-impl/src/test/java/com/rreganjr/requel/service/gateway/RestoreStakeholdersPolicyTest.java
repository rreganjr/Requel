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
package com.rreganjr.requel.service.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.gateway.DefaultCommandPolicy;
import com.rreganjr.requel.project.RestorePart;
import com.rreganjr.requel.service.api.dto.RestoreBaselineOverProjectInput;

/** #610: an external client can restore a project's content, not who has access to it. */
class RestoreStakeholdersPolicyTest {

	private static final String COMMAND = "RestoreBaselineOverProject";

	private final RestoreStakeholdersPolicy policy = new RestoreStakeholdersPolicy(
			new DefaultCommandPolicy(GatewayPolicyConfig.ALLOWED, GatewayPolicyConfig.DENIED));

	private static RestoreBaselineOverProjectInput input(Set<RestorePart> parts) {
		return new RestoreBaselineOverProjectInput("P", 1L, null, parts);
	}

	@Test
	void allowsEverythingButStakeholders() {
		assertThat(policy.evaluate(COMMAND, null).allowed()).isTrue();
		assertThat(policy.evaluate(COMMAND, Map.of()).allowed()).isTrue();
		assertThat(policy.evaluate(COMMAND, input(null)).allowed()).isTrue();
		assertThat(policy.evaluate(COMMAND, input(EnumSet.complementOf(
				EnumSet.of(RestorePart.STAKEHOLDERS)))).allowed()).isTrue();
	}

	@Test
	void deniesStakeholdersAndWhatTheBasePolicyDenies() {
		assertThat(policy.evaluate(COMMAND, input(EnumSet.allOf(RestorePart.class))).allowed()).isFalse();
		assertThat(policy.evaluate("EditUserStakeholder", null).allowed()).isFalse();
	}
}
