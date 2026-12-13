/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.project.command.AddScenarioToStoryCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteScenarioCommand;
import com.rreganjr.requel.project.command.DeleteStoryCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditStoryCommand;
import com.rreganjr.requel.project.command.RemoveScenarioFromStoryCommand;
import com.rreganjr.requel.user.User;

/**
 * Issue #578: the scenarios that realize a story, its acceptance criteria. A story keeps them in
 * order in {@code story_scenarios}; deleting the scenario, the story or the project leaves no row
 * behind and deletes nothing else.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class StoryScenariosIT extends AbstractIntegrationTestCase {

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private User admin;

	@BeforeAll
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
	}

	@Test
	void aStoryKeepsItsScenariosInOrderOnceEach() throws Exception {
		Project project = createProject("story-scn-order");
		Story story = createStory(project, "Check out");
		Scenario pay = createScenario(project, "Pay", ScenarioType.Primary);
		Scenario declined = createScenario(project, "Declined", ScenarioType.Exception);

		add(story, declined);
		add(story, pay);
		add(story, declined); // already there: no second row

		assertEquals(List.of(declined.getId(), pay.getId()), scenarioIds(story));

		remove(story, declined);
		assertEquals(List.of(pay.getId()), scenarioIds(story));
		assertEquals(List.of(0), jdbcTemplate.queryForList(
				"SELECT scenario_index FROM story_scenarios WHERE story_id = ?", Integer.class,
				story.getId()), "the order column closes up");
	}

	@Test
	void aScenarioFromAnotherProjectIsRefused() throws Exception {
		Project project = createProject("story-scn-mine");
		Project other = createProject("story-scn-theirs");
		Story story = createStory(project, "Check out");
		Scenario theirs = createScenario(other, "Pay", ScenarioType.Primary);

		Exception refused = assertThrows(Exception.class, () -> add(story, theirs));
		assertTrue(String.valueOf(refused.getMessage()).contains("another project"), refused.getMessage());
		assertEquals(List.of(), scenarioIds(story));
	}

	/** #565: removing names the other project's scenario, and changes nothing. */
	@Test
	void removingAScenarioFromAnotherProjectIsRefused() throws Exception {
		Project project = createProject("story-scn-rm-mine");
		Project other = createProject("story-scn-rm-theirs");
		Story story = createStory(project, "Check out");
		Scenario mine = createScenario(project, "Pay", ScenarioType.Primary);
		Scenario theirs = createScenario(other, "Pay", ScenarioType.Primary);
		add(story, mine);

		Exception refused = assertThrows(Exception.class, () -> remove(story, theirs));
		assertTrue(String.valueOf(refused.getMessage()).contains("another project"), refused.getMessage());
		assertEquals(List.of(mine.getId()), scenarioIds(story));
	}

	@Test
	void deletingAScenarioUnlinksItFromItsStories() throws Exception {
		Project project = createProject("story-scn-del-scn");
		Story first = createStory(project, "First");
		Story second = createStory(project, "Second");
		Scenario shared = createScenario(project, "Shared", ScenarioType.Primary);
		Scenario kept = createScenario(project, "Kept", ScenarioType.Primary);
		add(first, shared);
		add(first, kept);
		add(second, shared);

		DeleteScenarioCommand delete = getProjectCommandFactory().newDeleteScenarioCommand();
		delete.setEditedBy(admin);
		delete.setScenario(shared);
		getCommandHandler().execute(delete);

		assertThrows(NoSuchEntityException.class,
				() -> getProjectRepository().findById(Scenario.class, shared.getId()));
		assertEquals(List.of(kept.getId()), scenarioIds(first));
		assertEquals(List.of(), scenarioIds(second));
	}

	@Test
	void deletingAStoryKeepsItsScenarios() throws Exception {
		Project project = createProject("story-scn-del-story");
		Story story = createStory(project, "Check out");
		Scenario pay = createScenario(project, "Pay", ScenarioType.Primary);
		add(story, pay);

		DeleteStoryCommand delete = getProjectCommandFactory().newDeleteStoryCommand();
		delete.setEditedBy(admin);
		delete.setStory(story);
		getCommandHandler().execute(delete);

		assertEquals(0, countRows(story.getId()));
		assertEquals(pay.getId(), getProjectRepository().findById(Scenario.class, pay.getId()).getId());
	}

	@Test
	void deletingTheProjectDeletesTheLinks() throws Exception {
		Project project = createProject("story-scn-del-project");
		Story story = createStory(project, "Check out");
		add(story, createScenario(project, "Pay", ScenarioType.Primary));
		add(story, createScenario(project, "Declined", ScenarioType.Exception));

		Project current = getProjectRepository().findProjectByName(project.getName());
		DeleteProjectCommand delete = getProjectCommandFactory().newDeleteProjectCommand();
		delete.setEditedBy(admin);
		delete.setProject(current);
		delete.setExpectedVersion(current.getVersion());
		getCommandHandler().execute(delete);

		assertEquals(0, countRows(story.getId()));
	}

	private List<Long> scenarioIds(Story story) {
		return jdbcTemplate.queryForList("SELECT scenario_id FROM story_scenarios WHERE story_id = ?"
				+ " ORDER BY scenario_index", Long.class, story.getId());
	}

	private int countRows(Long storyId) {
		return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM story_scenarios WHERE story_id = ?",
				Integer.class, storyId);
	}

	private void add(Story story, Scenario scenario) throws Exception {
		AddScenarioToStoryCommand command = getProjectCommandFactory().newAddScenarioToStoryCommand();
		command.setEditedBy(admin);
		command.setStory(story);
		command.setScenario(scenario);
		getCommandHandler().execute(command);
	}

	private void remove(Story story, Scenario scenario) throws Exception {
		RemoveScenarioFromStoryCommand command = getProjectCommandFactory()
				.newRemoveScenarioFromStoryCommand();
		command.setEditedBy(admin);
		command.setStory(story);
		command.setScenario(scenario);
		getCommandHandler().execute(command);
	}

	private Project createProject(String label) throws Exception {
		long ts = System.nanoTime();
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(label + "-" + ts);
		command.setText("test project for " + label);
		command.setOrganizationName("StoryScenariosOrg-" + ts);
		return getCommandHandler().execute(command).getProject();
	}

	private Story createStory(Project project, String name) throws Exception {
		EditStoryCommand command = getProjectCommandFactory().newEditStoryCommand();
		command.setEditedBy(admin);
		command.setStoryContainer(project);
		command.setName(name);
		command.setText(name);
		command.setStoryTypeName(StoryType.Success.name());
		return getCommandHandler().execute(command).getStory();
	}

	private Scenario createScenario(Project project, String name, ScenarioType type)
			throws Exception {
		EditScenarioCommand command = getProjectCommandFactory().newEditScenarioCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText("scenario");
		command.setScenarioTypeName(type.name());
		return getCommandHandler().execute(command).getScenario();
	}
}
