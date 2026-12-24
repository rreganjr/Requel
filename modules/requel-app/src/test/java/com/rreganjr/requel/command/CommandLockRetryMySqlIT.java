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
package com.rreganjr.requel.command;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.UseCase;

/**
 * {@link CommandLockRetryIT} on MySQL, plus the two races that need InnoDB: a deadlock over the
 * shared locks a foreign key takes, and a row that a transaction's snapshot can't see.
 * <p>
 * Skipped (not failed) when Docker is not available on the build machine.
 */
@Testcontainers(disabledWithoutDocker = true)
public class CommandLockRetryMySqlIT extends CommandLockRetryIT {

	@Container
	static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4")
			.withDatabaseName("requel")
			.withUsername("requel")
			.withPassword("requel")
			.withCommand("--character-set-server=utf8mb4",
					"--collation-server=utf8mb4_0900_ai_ci");

	@DynamicPropertySource
	static void mysql(DynamicPropertyRegistry registry) {
		// PER_CLASS: Spring builds the context before the Testcontainers extension starts the
		// @Container, so start it here (see DeleteProjectMySqlIT).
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
	 * An assistant's transaction has linked a finding to the use case, which locks the use case's
	 * row, and goes on to its scenario. The rename has the scenario's row and wants the use case's.
	 * MySQL ends the one that has written less, which is the rename.
	 */
	@Test
	void aRenameSucceedsAfterADeadlock() throws Exception {
		Project project = createProject("deadlock");
		UseCase useCase = createUseCase(project, "deadlock");
		Long scenarioId = useCase.getScenario().getId();
		addNote(project, project, "to link");
		Long noteId = jdbc.queryForObject("SELECT id FROM annotations WHERE grouping_object_id = ?",
				Long.class, project.getId());
		String newName = useCase.getName() + " renamed";
		Future<?>[] assistant = new Future<?>[1];

		Racing racing = new Racing(rename(project, useCase, newName, useCase.getVersion()), () -> {
			jdbc.queryForObject("SELECT id FROM scenarios WHERE id = ? FOR UPDATE", Long.class,
					scenarioId);
			CountDownLatch linked = new CountDownLatch(1);
			assistant[0] = otherConnection.submit(() -> new TransactionTemplate(transactionManager)
					.executeWithoutResult(status -> {
						jdbc.update("INSERT INTO usecases_annotations (use_case_impl_id,"
								+ " annotations_id) VALUES (?, ?)", useCase.getId(), noteId);
						linked.countDown();
						jdbc.update("INSERT INTO scenarios_annotations (step_impl_id,"
								+ " annotations_id) VALUES (?, ?)", scenarioId, noteId);
					}));
			linked.await(30, TimeUnit.SECONDS);
		});

		getCommandHandler().execute(racing);
		assistant[0].get(30, TimeUnit.SECONDS);

		assertEquals(2, racing.attempts.get(), "the first attempt is the deadlock's victim");
		assertEquals(newName, nameOf("usecases", useCase.getId()));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM usecases_annotations"
				+ " WHERE use_case_impl_id = ?", Integer.class, useCase.getId()));
	}

	/**
	 * An annotation is saved on the primary scenario after the delete's transaction has started. The
	 * delete can't see it, so deleting the scenario breaks the annotation's foreign key. The second
	 * attempt sees it and removes it too.
	 */
	@Test
	void aDeleteSucceedsAfterAnAnnotationIsSavedOnItsPrimaryScenarioMeanwhile() throws Exception {
		Project project = createProject("late note");
		UseCase useCase = createUseCase(project, "late note");
		Racing racing = new Racing(delete(useCase, useCase.getVersion()), () -> {
			primaryScenario(useCase).getAnnotations().size();
			onAnotherConnection(() -> addNote(project, useCase.getScenario(), "late"));
		});

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get(), "the first attempt breaks the foreign key");
		assertGone(useCase);
	}

	/**
	 * Something else keeps the project's row for longer than the database waits. The retry can't have the
	 * lock, so it stops with the message to try again rather than failing at its commit.
	 */
	@Test
	void aRetryThatCannotHaveTheLockSaysToTryAgain() throws Exception {
		Project project = createProject("held");
		UseCase useCase = createUseCase(project, "held");
		CountDownLatch done = new CountDownLatch(1);
		Racing racing = new Racing(
				rename(project, useCase, unique("late"), useCase.getVersion()), () -> {
				});
		racing.failFirstAttemptAtTheEnd = true;
		CountDownLatch held = new CountDownLatch(1);
		racing.whenAskedForItsProject = () -> {
			otherConnection.submit(() -> new TransactionTemplate(transactionManager)
					.executeWithoutResult(status -> {
						jdbc.queryForObject("SELECT id FROM pods WHERE id = ? FOR UPDATE", Long.class,
								project.getId());
						held.countDown();
						try {
							done.await(60, TimeUnit.SECONDS);
						} catch (InterruptedException e) {
							Thread.currentThread().interrupt();
						}
					}));
			held.await(30, TimeUnit.SECONDS);
		};

		try {
			EntityLockException refused = assertThrows(EntityLockException.class,
					() -> getCommandHandler().execute(racing));
			assertEquals("This item is being updated. Try again in a moment.", refused.getMessage());
		} finally {
			done.countDown();
		}

		assertEquals(1, racing.attempts.get(), "the second attempt stops at the lock");
		assertEquals(useCase.getName(), nameOf("usecases", useCase.getId()));
	}
}
