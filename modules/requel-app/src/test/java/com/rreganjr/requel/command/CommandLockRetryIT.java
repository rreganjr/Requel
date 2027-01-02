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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.jpa.EntityManagerHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.command.Command;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.platform.exception.StaleVersionException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.annotation.command.EditNoteCommand;
import com.rreganjr.requel.annotation.command.EditPositionCommand;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.CreateBaselineCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteUseCaseCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.RestoreBaselineCommand;
import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;

/**
 * Issue #659: a command that loses a race with another transaction is run again, and one sent with
 * an old version is not. Through the application's own handler chain, with the other transaction run
 * at a fixed point inside the command's first attempt ({@link Racing}).
 * <p>
 * {@link CommandLockRetryMySqlIT} runs these on MySQL and adds the races that need InnoDB.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class CommandLockRetryIT extends AbstractIntegrationTestCase {

	@Autowired
	protected JdbcTemplate jdbc;
	@Autowired
	protected PlatformTransactionManager transactionManager;
	@Autowired
	private EntityManagerFactory entityManagerFactory;
	@Autowired
	private EntityManager entityManager;

	/** Another connection, for acting while the command's transaction is open. */
	protected final ExecutorService otherConnection = Executors.newCachedThreadPool();

	private User admin;

	@BeforeAll
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
	}

	@AfterAll
	void stopThreads() {
		otherConnection.shutdownNow();
	}

	/**
	 * Annotations are saved on the use case and on its primary scenario, and the scenario's row
	 * changes, while the use case is being renamed. The rename also renames the scenario, so its
	 * first attempt meets a newer row. The version the user sent is still current.
	 */
	@Test
	void aRenameSucceedsAfterItsPrimaryScenarioIsSavedMeanwhile() throws Exception {
		Project project = createProject("rename");
		UseCase useCase = createUseCase(project, "rename");
		String newName = useCase.getName() + " renamed";
		Racing racing = new Racing(rename(project, useCase, newName, useCase.getVersion()), () -> {
			UseCase loaded = getProjectRepository().findById(UseCase.class, useCase.getId());
			loaded.getScenario().getName();
			onAnotherConnection(() -> {
				addNote(project, useCase, "on the use case");
				addNote(project, useCase.getScenario(), "on its scenario");
				bumpVersion("scenarios", useCase.getScenario().getId());
			});
		});

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get(), "the first attempt meets the newer scenario");
		assertEquals(newName, nameOf("usecases", useCase.getId()));
		assertEquals(newName, nameOf("scenarios", useCase.getScenario().getId()));
		assertEquals(2, notesIn(project), "the other transaction's notes are kept");
	}

	/**
	 * The same for a delete, which deletes the scenario too. The use case's issue offers a position
	 * that another issue shares, as the assistants' issues do: it leaves this issue and stays.
	 */
	@Test
	void aDeleteSucceedsAfterItsPrimaryScenarioIsSavedMeanwhile() throws Exception {
		Project project = createProject("delete");
		UseCase useCase = createUseCase(project, "delete");
		Long positionId = addIssueWithPosition(project, useCase, "an issue", "Do nothing (#659).");
		assertEquals(positionId, addIssueWithPosition(project, createUseCase(project, "kept"),
				"another issue", "Do nothing (#659)."), "the two issues share the position");
		Racing racing = new Racing(delete(useCase, useCase.getVersion()), () -> {
			getProjectRepository().findById(UseCase.class, useCase.getId()).getScenario().getName();
			onAnotherConnection(() -> {
				addNote(project, useCase, "on the use case");
				bumpVersion("scenarios", useCase.getScenario().getId());
			});
		});

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get(), "the first attempt meets the newer scenario");
		assertGone(useCase);
		assertEquals(0, notesIn(project), "the note saved meanwhile goes with the use case");
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM position_issue WHERE position_id = ?",
				Integer.class, positionId), "the other issue keeps the shared position");
	}

	/**
	 * A create stores the steps it makes in its step commands. The first attempt is rolled back after
	 * that, so the second must make them again rather than edit rows that are gone.
	 */
	@Test
	void aCreateWithStepsSucceedsOnTheSecondAttempt() throws Exception {
		Project project = createProject("create");
		String name = unique("scenario");
		EditScenarioCommand create = getProjectCommandFactory().newEditScenarioCommand();
		create.setEditedBy(admin);
		create.setProjectOrDomain(project);
		create.setName(name);
		create.setScenarioTypeName(ScenarioType.Primary.name());
		create.setStepCommands(new ArrayList<>(List.of(step(project, name + " one"),
				step(project, name + " two"))));
		create.setAnalysisEnabled(false);
		Racing racing = new Racing(create, () -> {
		});
		racing.failFirstAttemptAtTheEnd = true;

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get());
		Long scenarioId = create.getScenario().getId();
		assertEquals(List.of(name + " one", name + " two"), jdbc.queryForList(
				"SELECT s.name FROM scenario_steps ss JOIN scenarios s ON s.id = ss.step_id"
						+ " WHERE ss.scenario_id = ? ORDER BY ss.step_index",
				String.class, scenarioId));
		assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM scenarios WHERE name LIKE ?",
				Integer.class, name + "%"), "nothing is left of the first attempt");
	}

	/**
	 * An assistant run is always saving in this project: it takes the project's lock, changes a row the
	 * rename needs, and commits, again for every attempt. The second attempt takes the lock first, so
	 * the run waits for it.
	 */
	@Test
	void aRetryKeepsTheAssistantsOutUntilItIsDone() throws Exception {
		Project project = createProject("lock");
		UseCase useCase = createUseCase(project, "lock");
		String newName = useCase.getName() + " renamed";
		List<Future<?>> saves = new ArrayList<>();
		Racing racing = new Racing(rename(project, useCase, newName, useCase.getVersion()), () -> {
		});
		racing.beforeEveryAttempt = () -> {
			getProjectRepository().findById(UseCase.class, useCase.getId()).getScenario().getName();
			Future<?> save = otherConnection.submit(() -> new TransactionTemplate(transactionManager)
					.executeWithoutResult(status -> {
						jdbc.queryForObject("SELECT id FROM pods WHERE id = ? FOR UPDATE", Long.class,
								project.getId());
						bumpVersion("scenarios", useCase.getScenario().getId());
					}));
			saves.add(save);
			if (saves.size() == 1) {
				save.get(30, TimeUnit.SECONDS); // nothing holds the lock yet
				return;
			}
			try {
				save.get(500, TimeUnit.MILLISECONDS);
			} catch (TimeoutException e) {
				// It is waiting for this command.
			}
		};

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get());
		assertEquals(newName, nameOf("usecases", useCase.getId()));
		saves.get(0).get(30, TimeUnit.SECONDS);
	}

	/**
	 * A web request keeps one session for all its attempts, and the project is read into it before the
	 * second attempt has the lock. Someone else's save changes the project in between. The delete
	 * writes the project too, so it must not use the copy it read before.
	 */
	@Test
	void aRetryInAWebRequestDoesNotUseWhatItReadBeforeTheLock() throws Exception {
		Project project = createProject("web request");
		UseCase useCase = createUseCase(project, "web request");
		Racing racing = new Racing(delete(useCase, useCase.getVersion()), () -> {
			getProjectRepository().findById(UseCase.class, useCase.getId()).getScenario().getName();
			onAnotherConnection(() -> bumpVersion("scenarios", useCase.getScenario().getId()));
		});
		racing.whenAskedForItsProject = () -> {
			getProjectRepository().findProjectByName(project.getName()).getVersion();
			onAnotherConnection(() -> bumpVersion("pods", project.getId()));
		};

		asAWebRequest(() -> getCommandHandler().execute(racing));

		assertEquals(2, racing.attempts.get());
		assertGone(useCase);
	}

	/**
	 * EditGlossaryTerm changes the term it is given. If the retry got the same object back it would
	 * already have the new name, so nothing would look renamed and the old name wouldn't be kept as a
	 * synonym (#348).
	 */
	@Test
	void aRetriedGlossaryRenameStillKeepsTheOldNameAsASynonym() throws Exception {
		Project project = createProject("glossary");
		String oldName = unique("widget");
		String newName = unique("gadget");
		Long termId = getCommandHandler().execute(editTerm(project, null, oldName)).getGlossaryTerm().getId();
		GlossaryTerm term = getProjectRepository().findById(GlossaryTerm.class, termId);
		Racing racing = new Racing(editTerm(project, term, newName), () -> {
		});
		racing.failFirstAttemptAtTheEnd = true;

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get());
		assertEquals(newName, nameOf("terms", termId));
		assertEquals(List.of(oldName), jdbc.queryForList(
				"SELECT name FROM terms WHERE canonical_term_id = ?", String.class, termId));
	}

	/**
	 * EditPosition merges the position it is given. A shared position is changed by an assistant
	 * meanwhile, so the retry has to start from the current one or it can never succeed.
	 */
	@Test
	void anEditOfAPositionSucceedsAfterItIsSavedMeanwhile() throws Exception {
		Project project = createProject("position");
		UseCase useCase = createUseCase(project, "position");
		Long positionId = addIssueWithPosition(project, useCase, "an issue", unique("Do this"));
		String text = unique("Do that");
		AtomicInteger attempts = new AtomicInteger();

		asAWebRequest(() -> {
			EditPositionCommand edit = getAnnotationCommandFactory().newEditPositionCommand();
			edit.setEditedBy(admin);
			// raw, as the annotation commands get it from their registrar
			edit.setPosition(entityManager.find(PositionImpl.class, positionId));
			edit.setText(text);
			Racing racing = new Racing(edit,
					() -> onAnotherConnection(() -> bumpVersion("positions", positionId)));
			getCommandHandler().execute(racing);
			attempts.set(racing.attempts.get());
		});

		assertEquals(2, attempts.get());
		assertEquals(text, jdbc.queryForObject("SELECT text FROM positions WHERE id = ?", String.class, positionId));
	}

	/**
	 * DeleteProject removes the stakeholders from the project it is given. The retry is authorized
	 * again, and has to find the owner among them.
	 */
	@Test
	void aRetriedDeleteOfAProjectIsStillAllowedForItsOwner() throws Exception {
		User owner = getUserRepository().findUserByUsername("project");
		EditProjectCommand create = getProjectCommandFactory().newEditProjectCommand();
		create.setEditedBy(owner);
		create.setName(unique("lock-retry owned"));
		create.setOrganizationName(unique("Org"));
		String name = getCommandHandler().execute(create).getProject().getName();
		Project project = getProjectRepository().findProjectByName(name);
		DeleteProjectCommand delete = getProjectCommandFactory().newDeleteProjectCommand();
		delete.setEditedBy(owner);
		delete.setProject(project);
		Racing racing = new Racing(delete, () -> {
		});
		racing.failFirstAttemptAtTheEnd = true;

		getCommandHandler().execute(racing);

		assertEquals(2, racing.attempts.get());
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM pods WHERE id = ?", Integer.class, project.getId()));
	}

	/** #345: an old version stays old, so it is refused on the first attempt. */
	@Test
	void anOldVersionIsRefusedAndNotRetried() throws Exception {
		Project project = createProject("old");
		UseCase useCase = createUseCase(project, "old");
		int old = useCase.getVersion();
		getCommandHandler().execute(rename(project, useCase, unique("newer"), old));
		String saved = nameOf("usecases", useCase.getId());

		Racing edit = new Racing(rename(project, useCase, unique("late"), old), () -> {
		});
		assertThrows(StaleVersionException.class, () -> getCommandHandler().execute(edit));
		Racing delete = new Racing(delete(useCase, old), () -> {
		});
		assertThrows(StaleVersionException.class, () -> getCommandHandler().execute(delete));

		assertEquals(1, edit.attempts.get());
		assertEquals(1, delete.attempts.get());
		assertEquals(saved, nameOf("usecases", useCase.getId()));
	}

	/**
	 * Someone else saves the use case itself during the first attempt. The second attempt finds the
	 * user's version old and refuses, so the other person's change isn't overwritten.
	 */
	@Test
	void aVersionThatWentOldDuringTheCommandIsRefusedOnTheSecondAttempt() throws Exception {
		Project project = createProject("overtaken");
		UseCase useCase = createUseCase(project, "overtaken");
		Racing racing = new Racing(
				rename(project, useCase, unique("late"), useCase.getVersion()), () -> {
					getProjectRepository().findById(UseCase.class, useCase.getId()).getName();
					onAnotherConnection(() -> bumpVersion("usecases", useCase.getId()));
				});

		assertThrows(StaleVersionException.class, () -> getCommandHandler().execute(racing));

		assertEquals(2, racing.attempts.get());
		assertEquals(useCase.getName(), nameOf("usecases", useCase.getId()));
	}

	/** When every attempt loses, the message is for the user. */
	@Test
	void whenEveryAttemptLosesTheMessageSaysToTryAgain() throws Exception {
		Project project = createProject("busy");
		UseCase useCase = createUseCase(project, "busy");
		Racing racing = new Racing(
				rename(project, useCase, unique("never"), useCase.getVersion()), () -> {
				});
		racing.beforeEveryAttempt = () -> {
			getProjectRepository().findById(UseCase.class, useCase.getId()).getScenario().getName();
			onAnotherConnection(() -> bumpVersion("scenarios", useCase.getScenario().getId()));
		};

		EntityLockException refused = assertThrows(EntityLockException.class,
				() -> getCommandHandler().execute(racing));

		assertEquals(3, racing.attempts.get());
		assertFalse(refused instanceof StaleVersionException);
		assertEquals("This item is being updated. Try again in a moment.", refused.getMessage());
	}

	/**
	 * #708: the checks of another project add it to the assistant's role while an import adds its own
	 * project to the same role. The first attempt reads the file to its end before it fails, and the
	 * second has to read all of it again. An import adds the bundled reports that the file hasn't got,
	 * each with a command of its own, and then one of those is the first to meet the newer role.
	 */
	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	@ExtendWith(OutputCaptureExtension.class)
	void anImportSucceedsAfterTheAssistantsRoleIsSavedMeanwhile(boolean withReports, CapturedOutput output)
			throws Exception {
		Project source = createToolLibrary();
		String organization = unique("Borrowers");
		String name = unique("imported tool library");
		ImportProjectCommand importing = importOf(fileOf(source, organization, withReports), name);
		Racing racing = new Racing(importing, this::saveTheAssistantsRoleMeanwhile);

		asAWebRequest(() -> getCommandHandler().execute(racing));

		assertEquals(2, racing.attempts.get());
		assertLostTheRaceForTheAssistantsRole(output);
		assertEquals(List.of(name), projectsNamedLike(name),
				"one project, and the first attempt didn't take its name");
		Long importedId = importing.getProject().getId();
		assertEquals(contentOf(source.getId()), contentOf(importedId), "everything in the file is there");
		assertEquals(1, count("organizations", "name", organization));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM user_roles_active_projects"
				+ " WHERE project_user_role_id = ? AND active_projects_id = ?", Integer.class,
				assistantsRoleId(), importedId), "the assistant is in the project");
	}

	/** #708: when an import loses every attempt, the message is the same as before, and nothing is saved. */
	@ParameterizedTest
	@ValueSource(booleans = { true, false })
	void anImportThatLosesEveryAttemptSavesNothing(boolean withReports) throws Exception {
		Project source = createToolLibrary();
		Map<String, List<String>> inTheFile = contentOf(source.getId());
		String organization = unique("Borrowers");
		String name = unique("imported tool library");
		Racing racing = new Racing(importOf(fileOf(source, organization, withReports), name), () -> {
		});
		racing.beforeEveryAttempt = this::saveTheAssistantsRoleMeanwhile;

		EntityLockException refused = assertThrows(EntityLockException.class,
				() -> asAWebRequest(() -> getCommandHandler().execute(racing)));

		assertEquals(3, racing.attempts.get());
		assertEquals("This item is being updated. Try again in a moment.", refused.getMessage());
		assertEquals(List.of(), projectsNamedLike(name));
		assertEquals(0, count("organizations", "name", organization));
		assertEquals(1, count("usecases", "name", inTheFile.get("usecases").get(0)), "the source's own");
		assertEquals(1, count("terms", "name", inTheFile.get("terms").get(0)), "the source's own");
		assertEquals(1, count("annotations", "text", inTheFile.get("annotations").get(0)), "the source's own");
	}

	/** A restore is an import too, as a step of its own command. Each attempt opens the baseline again. */
	@Test
	void aRestoreOfABaselineSucceedsAfterTheAssistantsRoleIsSavedMeanwhile() throws Exception {
		Project source = createToolLibrary();
		CreateBaselineCommand take = getProjectCommandFactory().newCreateBaselineCommand();
		take.setEditedBy(admin);
		take.setProject(source);
		take.setName("before the sale");
		String name = unique("restored tool library");
		RestoreBaselineCommand restore = getProjectCommandFactory().newRestoreBaselineCommand();
		restore.setEditedBy(admin);
		restore.setProject(source);
		restore.setBaselineId(getCommandHandler().execute(take).getBaseline().getId());
		restore.setNewName(name);
		Racing racing = new Racing(restore, this::saveTheAssistantsRoleMeanwhile);

		asAWebRequest(() -> getCommandHandler().execute(racing));

		assertEquals(2, racing.attempts.get());
		assertEquals(List.of(name), projectsNamedLike(name));
		assertEquals(contentOf(source.getId()), contentOf(restore.getRestoredProject().getId()));
	}

	/** #708: a new project is added to the assistant's role too, and then gets the bundled reports. */
	@Test
	void aNewProjectIsCreatedAfterTheAssistantsRoleIsSavedMeanwhile() throws Exception {
		String name = unique("lock-retry new");
		EditProjectCommand create = getProjectCommandFactory().newEditProjectCommand();
		create.setEditedBy(admin);
		create.setName(name);
		Racing racing = new Racing(create, this::saveTheAssistantsRoleMeanwhile);

		asAWebRequest(() -> getCommandHandler().execute(racing));

		assertEquals(2, racing.attempts.get());
		assertEquals(List.of(name), projectsNamedLike(name));
		assertEquals(BuiltinReportGenerators.ALL.size(),
				contentOf(create.getProject().getId()).get("reports").size());
	}

	// -------------------------------------------------------------------------

	/** A project with something in the first, the last and the middle parts of its file. */
	private Project createToolLibrary() throws Exception {
		Project project = createProject("tool library");
		UseCase useCase = createUseCase(project, "Borrow a drill");
		getCommandHandler().execute(editTerm(project, null, unique("deposit")));
		addIssueWithPosition(project, useCase, unique("How long is a loan?"), unique("Two weeks"));
		contentOf(project.getId()).forEach((table, names) -> assertFalse(names.isEmpty(), "nothing in " + table));
		return getProjectRepository().findProjectByName(project.getName());
	}

	/** The project's export, with an organization that doesn't exist yet. */
	private String fileOf(Project project, String organization, boolean withReports) throws Exception {
		ByteArrayOutputStream file = new ByteArrayOutputStream();
		ExportProjectCommand export = getProjectCommandFactory().newExportProjectCommand();
		export.setProject(project);
		export.setOutputStream(file);
		getCommandHandler().execute(export);
		String xml = file.toString(StandardCharsets.UTF_8)
				.replace(project.getOrganization().getName(), organization);
		return withReports ? xml : xml.replaceAll("(?s)<reports>.*</reports>", "");
	}

	private ImportProjectCommand importOf(String file, String name) {
		ImportProjectCommand command = getProjectCommandFactory().newImportProjectCommand();
		command.setEditedBy(admin);
		command.setName(name);
		command.setAnalysisEnabled(false);
		command.setInputStream(new ByteArrayInputStream(file.getBytes(StandardCharsets.UTF_8)));
		return command;
	}

	/** The command's transaction has read the role when another one changes it and commits. */
	private void saveTheAssistantsRoleMeanwhile() throws Exception {
		getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME).getRoleForType(ProjectUserRole.class);
		onAnotherConnection(() -> bumpVersion("user_roles", assistantsRoleId()));
	}

	private Long assistantsRoleId() {
		return jdbc.queryForObject("SELECT r.id FROM user_roles r JOIN users u ON u.id = r.user_id"
				+ " WHERE u.username = ? AND r.role_type = ?", Long.class, User.ASSISTANT_USERNAME,
				ProjectUserRole.class.getName());
	}

	private static void assertLostTheRaceForTheAssistantsRole(CapturedOutput output) {
		assertTrue(output.getOut().lines().anyMatch(line -> line.contains("lost a race with another transaction")
				&& line.contains("StaleObjectStateException") && line.contains(ProjectUserRole.class.getName())
				&& line.contains("retrying attempt: 1")), "the first attempt failed on the role's version");
	}

	/** What a project holds, by table. */
	private Map<String, List<String>> contentOf(Long projectId) {
		Map<String, List<String>> content = new LinkedHashMap<>();
		for (String table : List.of("actors", "scenarios", "terms", "reports", "usecases")) {
			content.put(table, jdbc.queryForList("SELECT name FROM " + table
					+ " WHERE projectordomain_id = ? ORDER BY name", String.class, projectId));
		}
		content.put("annotations", jdbc.queryForList(
				"SELECT text FROM annotations WHERE grouping_object_id = ? ORDER BY text", String.class,
				projectId));
		content.put("positions", jdbc.queryForList("SELECT p.text FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id JOIN annotations a ON a.id = pi.issue_id"
				+ " WHERE a.grouping_object_id = ? ORDER BY p.text", String.class, projectId));
		return content;
	}

	private List<String> projectsNamedLike(String name) {
		return jdbc.queryForList("SELECT name FROM pods WHERE name LIKE ?", String.class, name + "%");
	}

	private int count(String table, String column, String value) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + column + " = ?",
				Integer.class, value);
	}

	/**
	 * Runs a command in the handler chain's transaction, with something else happening between the
	 * start of its first attempt and the command itself. Counts the attempts.
	 */
	protected final class Racing implements Command, ProjectScopedCommand {
		final AtomicInteger attempts = new AtomicInteger();
		private final Command command;
		private final Work duringTheFirstAttempt;
		Work beforeEveryAttempt = () -> {
		};
		Work whenAskedForItsProject = () -> {
		};
		boolean failFirstAttemptAtTheEnd;

		Racing(Command command, Work duringTheFirstAttempt) {
			this.command = command;
			this.duringTheFirstAttempt = duringTheFirstAttempt;
		}

		/** The project the retry locks. Asked for before the retry's transaction starts. */
		@Override
		public Project getProject() {
			try {
				whenAskedForItsProject.run();
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
			return command instanceof ProjectScopedCommand scoped ? scoped.getProject() : null;
		}

		@Override
		public void execute() throws Exception {
			boolean first = attempts.incrementAndGet() == 1;
			beforeEveryAttempt.run();
			if (first) {
				duringTheFirstAttempt.run();
			}
			// Through the chain, as a nested command: it joins this transaction and is authorized.
			getCommandHandler().execute(command);
			if (first && failFirstAttemptAtTheEnd) {
				throw new CannotAcquireLockException("the first attempt loses its race");
			}
		}
	}

	protected interface Work {
		void run() throws Exception;
	}

	/** Runs {@code work} on a connection of its own and waits for it to commit. */
	/** With one session from start to end, as open-in-view gives a web request. */
	private void asAWebRequest(Work work) throws Exception {
		EntityManager session = entityManagerFactory.createEntityManager();
		TransactionSynchronizationManager.bindResource(entityManagerFactory, new EntityManagerHolder(session));
		try {
			work.run();
		} finally {
			TransactionSynchronizationManager.unbindResource(entityManagerFactory);
			session.close();
		}
	}

	protected void onAnotherConnection(Work work) throws Exception {
		otherConnection.submit(() -> {
			work.run();
			return null;
		}).get(30, TimeUnit.SECONDS);
	}

	private void bumpVersion(String table, Long id) {
		assertEquals(1, jdbc.update("UPDATE " + table + " SET version = version + 1 WHERE id = ?", id));
	}

	protected String nameOf(String table, Long id) {
		return jdbc.queryForObject("SELECT name FROM " + table + " WHERE id = ?", String.class, id);
	}

	private int notesIn(Project project) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM annotations WHERE grouping_object_id = ?"
				+ " AND text LIKE '#659 note%'", Integer.class, project.getId());
	}

	protected void assertGone(UseCase useCase) {
		assertThrows(NoSuchEntityException.class,
				() -> getProjectRepository().findById(UseCase.class, useCase.getId()));
		assertTrue(jdbc.queryForList("SELECT id FROM scenarios WHERE id = ?",
				useCase.getScenario().getId()).isEmpty(), "its primary scenario goes with it");
	}

	protected String unique(String name) {
		return name + " " + System.nanoTime();
	}

	protected EditUseCaseCommand rename(Project project, UseCase useCase, String name, int version) {
		EditUseCaseCommand command = getProjectCommandFactory().newEditUseCaseCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setUseCase(useCase);
		command.setName(name);
		command.setExpectedVersion(version);
		command.setAnalysisEnabled(false);
		return command;
	}

	protected DeleteUseCaseCommand delete(UseCase useCase, int version) {
		DeleteUseCaseCommand command = getProjectCommandFactory().newDeleteUseCaseCommand();
		command.setEditedBy(admin);
		command.setUseCase(useCase);
		command.setExpectedVersion(version);
		return command;
	}

	protected Project createProject(String name) throws Exception {
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(unique("lock-retry " + name));
		command.setOrganizationName(unique("Org"));
		return getCommandHandler().execute(command).getProject();
	}

	protected UseCase createUseCase(Project project, String name) throws Exception {
		EditUseCaseCommand command = getProjectCommandFactory().newEditUseCaseCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setName(unique(name));
		command.setPrimaryActorName("Someone");
		command.setStepCommands(new ArrayList<>());
		command.setAnalysisEnabled(false);
		Long id = getCommandHandler().execute(command).getUseCase().getId();
		return getProjectRepository().findById(UseCase.class, id);
	}

	private EditGlossaryTermCommand editTerm(Project project, GlossaryTerm term, String name) {
		EditGlossaryTermCommand command = getProjectCommandFactory().newEditGlossaryTermCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setGlossaryTerm(term);
		command.setName(name);
		command.setAnalysisEnabled(false);
		return command;
	}

	private EditScenarioStepCommand step(Project project, String name) {
		EditScenarioStepCommand command = getProjectCommandFactory().newEditScenarioStepCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setScenarioTypeName(ScenarioType.Primary.name());
		return command;
	}

	protected void addNote(Project project, Annotatable annotatable, String text) throws Exception {
		EditNoteCommand command = getAnnotationCommandFactory().newEditNoteCommand();
		command.setEditedBy(admin);
		command.setGroupingObject(project);
		command.setAnnotatable(annotatable);
		command.setText("#659 note " + text);
		getCommandHandler().execute(command);
	}

	private Long addIssueWithPosition(Project project, Annotatable annotatable, String text,
			String positionText) throws Exception {
		EditIssueCommand issue = getAnnotationCommandFactory().newEditIssueCommand();
		issue.setEditedBy(admin);
		issue.setGroupingObject(project);
		issue.setAnnotatable(annotatable);
		issue.setText(text);
		EditPositionCommand position = getAnnotationCommandFactory().newEditPositionCommand();
		position.setEditedBy(admin);
		position.setIssue(getCommandHandler().execute(issue).getIssue());
		position.setText(positionText);
		return getCommandHandler().execute(position).getPosition().getId();
	}

	/** The scenario of a use case, read in the transaction it is called in. */
	protected Scenario primaryScenario(UseCase useCase) {
		return getProjectRepository().findById(UseCase.class, useCase.getId()).getScenario();
	}
}
