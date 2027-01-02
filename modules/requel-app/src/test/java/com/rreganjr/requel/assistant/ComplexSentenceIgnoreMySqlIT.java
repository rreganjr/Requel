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
package com.rreganjr.requel.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.mysql.MySQLContainer;

import com.rreganjr.requel.assistant.core.persistence.AssistantRunEntity;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.EditGoalCommand;

/**
 * Every {@link ComplexSentenceIgnoreIT} case against MySQL 8.4 with the Flyway schema (#706), where
 * taking a shared position off an issue, or deleting it, meets real foreign keys and versions.
 * Skipped, not failed, without Docker.
 */
@Testcontainers(disabledWithoutDocker = true)
public class ComplexSentenceIgnoreMySqlIT extends ComplexSentenceIgnoreIT {

	@Container
	static final MySQLContainer MYSQL = new MySQLContainer("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	@DynamicPropertySource
	static void mysql(DynamicPropertyRegistry registry) {
		if (!MYSQL.isRunning()) {
			MYSQL.start();
		}
		registry.add("spring.datasource.url", () -> MYSQL.getJdbcUrl()
				+ "?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC");
		registry.add("spring.datasource.username", MYSQL::getUsername);
		registry.add("spring.datasource.password", MYSQL::getPassword);
		registry.add("spring.datasource.driver-class-name", () -> "com.mysql.cj.jdbc.Driver");
		registry.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.MySQLDialect");
		registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
		registry.add("spring.flyway.enabled", () -> "true");
		registry.add("spring.flyway.baseline-on-migrate", () -> "true");
		registry.add("spring.flyway.baseline-version", () -> "0");
		// A blocked statement fails in seconds rather than hanging the build.
		registry.add("spring.datasource.hikari.connection-init-sql",
				() -> "SET SESSION innodb_lock_wait_timeout = 10");
	}

	/**
	 * Four goals of one project are checked at once, and all their issues share the old position
	 * with a word issue. Each gets the new one, and the word issue still has the old one. The
	 * argument under it is copied once, whoever comes first.
	 */
	@Test
	void checksAtTheSameTimeLeaveTheOldPositionToTheWordIssue() throws Exception {
		Project project = newProject("AtOnce");
		Goal withWord = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		asBefore(project, sentenceIssue(withWord));
		Long old = ignoreOn(wordIssue(withWord)).getId();
		List<Goal> goals = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			Goal goal = newGoal(project, projectUser(), "Goal " + i + " " + stamp(), SENTENCE);
			assertThat(ignoreOn(asBefore(project, sentenceIssue(goal))).getId()).isEqualTo(old);
			goals.add(goal);
		}
		argue(ignoreOn(wordIssue(withWord)), "It is a trade name.");

		checkAtOnce(project, goals);

		for (Goal goal : goals) {
			assertThat(positionsOf(sentenceIssue(goal))).containsExactly("Ignore this sentence.");
			assertThat(argumentsUnder(ignoreOn(sentenceIssue(goal)).getId()))
					.containsExactly("It is a trade name.");
		}
		assertThat(argumentsUnder(old)).containsExactly("It is a trade name.");
		assertThat(ignoreOn(wordIssue(withWord)).getId()).isEqualTo(old);
		assertThat(positionsOf(wordIssue(withWord))).containsExactly("Ignore this word.");
	}

	/**
	 * The same with no word issue: the four share the old position with each other only, so the
	 * last one to leave it has to delete it.
	 */
	@Test
	void checksAtTheSameTimeDeleteTheOldPositionThatNobodyHasAnyMore() throws Exception {
		Project project = newProject("AllAtOnce");
		List<Goal> goals = new ArrayList<>();
		Long old = null;
		for (int i = 0; i < 4; i++) {
			Goal goal = newGoal(project, projectUser(), "Goal " + i + " " + stamp(), SENTENCE);
			old = ignoreOn(asBefore(project, sentenceIssue(goal))).getId();
			goals.add(goal);
		}
		for (Goal goal : goals) {
			assertThat(ignoreOn(sentenceIssue(goal)).getId()).isEqualTo(old);
		}

		checkAtOnce(project, goals);

		Long next = ignoreOn(sentenceIssue(goals.get(0))).getId();
		for (Goal goal : goals) {
			assertThat(positionsOf(sentenceIssue(goal))).containsExactly("Ignore this sentence.");
			assertThat(ignoreOn(sentenceIssue(goal)).getId()).as("one for all").isEqualTo(next);
		}
		assertThat(rowsIn("positions", old)).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM position_issue WHERE position_id = ?",
				Integer.class, old)).isZero();
	}

	/** Edits the goals without changing their text, and runs their checks at the same moment. */
	private void checkAtOnce(Project project, List<Goal> goals) throws Exception {
		for (Goal goal : goals) {
			EditGoalCommand edit = getProjectCommandFactory().newEditGoalCommand();
			edit.setEditedBy(projectUser());
			edit.setGoal(getProjectRepository().findById(Goal.class, goal.getId()));
			edit.setName(freshGoalName(goal.getId()));
			edit.setText(SENTENCE);
			getCommandHandler().execute(edit);
		}

		ExecutorService runners = Executors.newFixedThreadPool(goals.size());
		try {
			CountDownLatch start = new CountDownLatch(1);
			List<Future<?>> runs = new ArrayList<>();
			for (Goal goal : goals) {
				runs.add(runners.submit(() -> {
					start.await();
					runLatestQueuedRun(goal.getId());
					return null;
				}));
			}
			start.countDown();
			for (Future<?> run : runs) {
				run.get(120, TimeUnit.SECONDS);
			}
		} finally {
			runners.shutdownNow();
		}

		assertThat(assistantRunRepository.findAll())
				.filteredOn(run -> project.getId().equals(run.getProjectId()))
				.extracting(AssistantRunEntity::getStatus).containsOnly("SUCCEEDED");
	}
}
