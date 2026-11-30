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
package com.rreganjr.requel.service.baseline;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.AopTestUtils;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.CreateBaselineCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;

/**
 * #500: the daily job, called directly (the schedule itself is off in tests). It baselines a
 * changed project once and skips it while it stays unchanged; with {@code auto.keep} at 2, a third
 * automatic baseline prunes the oldest automatic one and leaves a named one. In this package so it
 * can set {@code auto.keep} on the service: a property would need a Spring context of its own.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
public class BaselineDailyIT extends AbstractIntegrationTestCase {

	@Autowired
	private BaselineService baselineService;

	@Autowired
	private BaselineStore baselineStore;

	private User admin;
	private String ts;
	private Project project;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		ts = Long.toString(System.nanoTime());
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName("daily-" + ts);
		cmd.setText("daily baseline test project");
		cmd.setOrganizationName("DailyOrg-" + ts);
		project = getCommandHandler().execute(cmd).getProject();
	}

	@Test
	void aChangedProjectIsBaselinedOnceAndAnUnchangedOneIsSkipped() throws Exception {
		goal("First goal");
		assertThat(baselineService.runDaily()).contains(project.getName());
		assertThat(baselineService.runDaily()).doesNotContain(project.getName());

		goal("Second goal");
		assertThat(baselineService.runDaily()).contains(project.getName());

		List<Baseline> baselines = baselineStore.list(project.getId());
		assertThat(baselines).extracting(Baseline::getTrigger)
				.containsExactly(BaselineTrigger.DAILY, BaselineTrigger.DAILY);
		assertThat(baselines).allSatisfy(b -> {
			assertThat(b.getName()).isNull();
			assertThat(b.getCreatedBy()).isNull();
			assertThat(b.getContentFingerprint()).hasSize(12);
		});
	}

	@Test
	void automaticBaselinesArePrunedToAutoKeepAndNamedOnesAreKept() throws Exception {
		// The service is a transactional proxy; the setting lives on the target.
		BaselineService target = AopTestUtils.getTargetObject(baselineService);
		int keep = target.getAutoKeep();
		target.setAutoKeep(2);
		try {
			pruneToTwo();
		} finally {
			target.setAutoKeep(keep);
		}
	}

	private void pruneToTwo() throws Exception {
		CreateBaselineCommand manual = getProjectCommandFactory().newCreateBaselineCommand();
		manual.setEditedBy(admin);
		manual.setProject(project);
		manual.setName("Keep me");
		Long named = getCommandHandler().execute(manual).getBaseline().getId();

		goal("One");
		baselineService.runDaily();
		Long oldestAutomatic = baselineStore.latest(project.getId()).orElseThrow().getId();
		goal("Two");
		baselineService.runDaily();
		goal("Three");
		baselineService.runDaily();

		List<Baseline> baselines = baselineStore.list(project.getId());
		assertThat(baselines).filteredOn(Baseline::isAutomatic).hasSize(2)
				.extracting(Baseline::getId).doesNotContain(oldestAutomatic);
		assertThat(baselines).extracting(Baseline::getId).contains(named);
	}

	private void goal(String name) throws Exception {
		EditGoalCommand cmd = getProjectCommandFactory().newEditGoalCommand();
		cmd.setEditedBy(admin);
		Project current = getProjectRepository().findProjectByName(project.getName());
		cmd.setProjectOrDomain(current);
		cmd.setGoalContainer(current);
		cmd.setName(name + " " + ts);
		cmd.setText("");
		getCommandHandler().execute(cmd);
	}
}
