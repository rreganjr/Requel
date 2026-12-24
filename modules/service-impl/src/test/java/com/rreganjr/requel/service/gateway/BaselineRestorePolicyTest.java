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
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Date;
import java.util.EnumSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import com.rreganjr.requel.gateway.DefaultCommandPolicy;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.RestorePart;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.api.dto.RestoreBaselineInput;
import com.rreganjr.requel.service.api.dto.RestoreBaselineOverProjectInput;
import org.junit.jupiter.api.Test;

/**
 * #610: an external client can restore a project's content, not who has access to it or (#649) what
 * its assistants are told.
 */
class BaselineRestorePolicyTest {

	private static final String COMMAND = "RestoreBaselineOverProject";

	private final ProjectRepository projects = mock(ProjectRepository.class);
	private final BaselineStore baselines = mock(BaselineStore.class);
	private final BaselineRestorePolicy policy = new BaselineRestorePolicy(
			new DefaultCommandPolicy(GatewayPolicyConfig.ALLOWED, GatewayPolicyConfig.DENIED), projects,
			baselines);

	private static RestoreBaselineOverProjectInput input(Set<RestorePart> parts) {
		return new RestoreBaselineOverProjectInput("P", 1L, null, parts);
	}

	@Test
	void allowsEverythingButStakeholdersAndAiDefinitions() {
		assertThat(policy.evaluate(COMMAND, null).allowed()).isTrue();
		assertThat(policy.evaluate(COMMAND, Map.of()).allowed()).isTrue();
		assertThat(policy.evaluate(COMMAND, input(null)).allowed()).isTrue();
		assertThat(policy.evaluate(COMMAND, input(EnumSet.complementOf(
				EnumSet.of(RestorePart.STAKEHOLDERS, RestorePart.AI_DEFINITIONS)))).allowed()).isTrue();
	}

	@Test
	void deniesThoseAndWhatTheBasePolicyDenies() {
		assertThat(policy.evaluate(COMMAND, input(EnumSet.allOf(RestorePart.class))).allowed()).isFalse();
		assertThat(policy.evaluate(COMMAND, input(EnumSet.of(RestorePart.AI_DEFINITIONS))).reason())
				.contains("AI_DEFINITIONS");
		assertThat(policy.evaluate(COMMAND, input(EnumSet.of(RestorePart.STAKEHOLDERS))).reason())
				.contains("STAKEHOLDERS");
		assertThat(policy.evaluate("EditUserStakeholder", null).allowed()).isFalse();
	}

	/** #649: restoring a file a client brought itself as a new project is importing a project. */
	@Test
	void aNewProjectOnlyFromABaselineTakenHere() {
		Project project = mock(Project.class);
		when(project.getId()).thenReturn(7L);
		when(projects.findProjectByName("P")).thenReturn(project);
		when(projects.findProjectByName("Gone")).thenThrow(NoSuchProjectException.forName("Gone"));
		Baseline imported = mock(Baseline.class);
		when(imported.getDateImported()).thenReturn(new Date());
		when(baselines.find(7L, 1L)).thenReturn(Optional.of(mock(Baseline.class)));
		when(baselines.find(7L, 2L)).thenReturn(Optional.of(imported));
		when(baselines.find(7L, 3L)).thenReturn(Optional.empty());

		assertThat(policy.evaluate("RestoreBaseline", null).allowed()).isTrue();
		assertThat(policy.evaluate("RestoreBaseline", new RestoreBaselineInput("P", 1L, null)).allowed())
				.isTrue();
		assertThat(policy.evaluate("RestoreBaseline", new RestoreBaselineInput("P", 2L, null)).allowed())
				.isFalse();
		// the command itself says these aren't found
		assertThat(policy.evaluate("RestoreBaseline", new RestoreBaselineInput("P", 3L, null)).allowed())
				.isTrue();
		assertThat(policy.evaluate("RestoreBaseline", new RestoreBaselineInput("Gone", 1L, null))
				.allowed()).isTrue();
	}
}
