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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Note;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.annotation.command.EditNoteCommand;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.AssistantProjectGate;
import com.rreganjr.requel.project.command.AddActorToActorContainerCommand;
import com.rreganjr.requel.project.command.AddGoalToGoalContainerCommand;
import com.rreganjr.requel.project.command.AddScenarioToUseCaseCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteStakeholderCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditNonUserStakeholderCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditStoryCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.project.impl.repository.init.StakeholderPermissionsInitializer;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * Integration coverage for {@link DeleteProjectCommand} (issue #240, epic #239).
 *
 * <p>
 * Each test builds its own uniquely-named project so the destructive deletes do
 * not interfere with one another. Projects are created by {@code admin}; the
 * project creator is auto-granted every available stakeholder permission - which,
 * with the {@code Project[Delete]} seed added in this ticket, includes the delete
 * permission - so the creator can delete their own project.
 *
 * <p>
 * Authorization is enforced by {@code AuthorizingCommandHandler} on the acting
 * user's ({@code editedBy}) stakeholder permissions; there is no system-role
 * bypass, so the negative auth test uses a stakeholder that lacks
 * {@code Project[Delete]}.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DeleteProjectIT extends AbstractIntegrationTestCase {

    @Autowired
    private StakeholderPermissionsInitializer stakeholderPermissionsInitializer;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private org.springframework.context.ApplicationContext applicationContext;

    @Autowired
    protected AssistantProjectGate projectGate;

    @Autowired
    protected PlatformTransactionManager transactionManager;

    private static final String PROJECT_DELETE_KEY =
            StakeholderPermissionImpl.generatePermissionKey(Project.class,
                    StakeholderPermissionType.Delete);
    private static final String PROJECT_EDIT_KEY =
            StakeholderPermissionImpl.generatePermissionKey(Project.class,
                    StakeholderPermissionType.Edit);

    @BeforeAll
    void setUp() throws Exception {
        initializeBaselineData();
    }

    // -------------------------------------------------------------------------
    // Cascade
    // -------------------------------------------------------------------------

    @Test
    void deleteProjectCascadesEveryChildAndPreservesUsers() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        String projectName = "del-cascade-" + ts;

        Project project = createProject(admin, projectName);

        // One of several child types.
        Long goalId = createGoal(admin, project, "goal-" + ts).getId();
        Long actorId = createActor(admin, project, "actor-" + ts).getId();
        Long storyId = createStory(admin, project, "story-" + ts).getId();
        Long termId = createGlossaryTerm(admin, project, "term-" + ts).getId();

        // A user-stakeholder for a second, real user - deleting the project must
        // sever the association but never delete the User.
        String memberUsername = "del-member-" + ts;
        createUser(memberUsername);
        addUserStakeholder(admin, project, memberUsername, Set.of(PROJECT_EDIT_KEY));
        User member = getUserRepository().findUserByUsername(memberUsername);
        Long memberUserId = member.getId();
        Long memberStakeholderId = getProjectRepository()
                .findStakeholderByProjectOrDomainAndUser(project, member).getId();

        // A non-user stakeholder.
        Long nonUserStakeholderId =
                createNonUserStakeholder(admin, project, "nonuser-" + ts).getId();

        // Every project is created with a built-in report generator, so report
        // generators are exercised without extra setup.

        // Act.
        deleteProject(admin, project, null);

        // The project itself is gone.
        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(projectName));

        // Every child row is gone (no orphans).
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Goal.class, goalId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Actor.class, actorId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Story.class, storyId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(GlossaryTerm.class, termId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(UserStakeholder.class, memberStakeholderId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(NonUserStakeholder.class, nonUserStakeholderId));

        // No User was deleted - the stakeholder's user survives, unchanged id.
        User memberAfter = getUserRepository().findUserByUsername(memberUsername);
        assertNotNull(memberAfter, "stakeholder's user must not be deleted");
        assertEquals(memberUserId, memberAfter.getId());
        assertNotNull(getUserRepository().findUserByUsername("admin"));
    }

    /**
     * #247: the graph the e2e suite builds and the original cascade could not delete on
     * MySQL - a use case with a primary scenario (with steps) and an additional scenario,
     * an annotated goal, an annotated use case, and a story with a primary actor. Every
     * row must go: use-case scenarios that are not reachable from
     * project.getScenarios(), their steps (same {@code scenarios} table, same pods FK),
     * the usecase_scenarios join rows, and the annotations with their join rows.
     * <p>
     * Against H2 (JPA create-drop) this checks the walk; the MySQL subclass
     * ({@code DeleteProjectMySqlIT}) checks it against the real foreign keys.
     */
    @Test
    void deleteProjectCascadesUseCaseScenariosStepsAndAnnotations() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        String projectName = "del-rich-" + ts;
        Project project = createProject(admin, projectName);

        Actor actor = createActor(admin, project, "rich-actor-" + ts);
        Goal goal = createGoal(admin, project, "rich-goal-" + ts);
        UseCase useCase = createUseCase(admin, project, "rich-usecase-" + ts, actor.getName(),
                "step one " + ts, "step two " + ts);
        Long useCaseId = useCase.getId();
        Long primaryScenarioId = useCase.getScenario().getId();
        List<Long> stepIds = new ArrayList<>();
        for (Step step : useCase.getScenario().getSteps()) {
            stepIds.add(step.getId());
        }
        assertEquals(2, stepIds.size(), "precondition: the primary scenario has two steps");

        // An additional (alternative) scenario, created at project level and attached to
        // the use case - it is in BOTH project.getScenarios() and usecase_scenarios.
        Scenario additional = createScenario(admin, project, "rich-alt-" + ts,
                ScenarioType.Alternative);
        addScenarioToUseCase(admin, useCase, additional);
        Long additionalScenarioId = additional.getId();

        // Stories with a PRIMARY actor and an additional actor, and a goal held by the actor
        // (the e2e stories/actors suites' shape). The primary-actor and actor-goal links are
        // @ManyToAny referer collections on the actor/goal that must not be left pointing at a
        // container already removed in this transaction (#247: Hibernate re-persisted the
        // removed container on merge and failed the commit with TransientObjectException).
        Story story = createStory(admin, project, "rich-story-" + ts, actor.getName());
        Long storyId = story.getId();
        Story secondStory = createStory(admin, project, "rich-story-2-" + ts, actor.getName());
        Long secondStoryId = secondStory.getId();
        Actor extraActor = createActor(admin, project, "rich-extra-actor-" + ts);
        addActorToContainer(admin, extraActor, story);
        addGoalToContainer(admin, goal, actor);
        addGoalToContainer(admin, goal, story);

        // Annotations on a goal (goals_annotations) and on the use case
        // (usecases_annotations), both also linked from annotation_annotatable.
        Long goalNoteId = addNote(admin, project, goal, "note on goal " + ts).getId();
        Long useCaseIssueId = addIssue(admin, project, useCase, "issue on use case " + ts).getId();
        // A note SHARED by two stories and the goal (EditNote reuses an existing note with the
        // same text) - the shape the lexical assistant produces for an unknown word that appears
        // in several entities. Its @ManyToAny collection gets loaded and must not go stale as
        // its annotatables are deleted one by one (#247: "references an unsaved transient
        // instance" at commit).
        Note shared = addNote(admin, project, story, "shared note " + ts);
        assertEquals(shared.getId(), addNote(admin, project, secondStory, "shared note " + ts).getId(),
                "precondition: the same note is reused across annotatables");
        assertEquals(shared.getId(), addNote(admin, project, goal, "shared note " + ts).getId());
        Long sharedNoteId = shared.getId();

        // Act.
        deleteProject(admin, project, null);

        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(projectName));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(UseCase.class, useCaseId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Scenario.class, primaryScenarioId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Scenario.class, additionalScenarioId));
        for (Long stepId : stepIds) {
            assertThrows(NoSuchEntityException.class,
                    () -> getProjectRepository().findById(Step.class, stepId), "step " + stepId);
        }
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Story.class, storyId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Story.class, secondStoryId));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Goal.class, goal.getId()));
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findById(Actor.class, actor.getId()));
        assertNull(getAnnotationRepository().findAnnotationById(goalNoteId),
                "the goal's note must be deleted with its last annotatable");
        assertNull(getAnnotationRepository().findAnnotationById(useCaseIssueId),
                "the use case's issue must be deleted with its last annotatable");
        assertNull(getAnnotationRepository().findAnnotationById(sharedNoteId),
                "the shared note must be deleted once its last annotatable is gone");
    }

    /**
     * #610: a sub-scenario among plain steps, in a scenario of its own and in a use case. The plain
     * steps go first and together; a list left with the sub-scenario at its old position loads with
     * gaps, and the delete failed on them.
     */
    @Test
    void deleteProjectWithSubScenariosAmongPlainSteps() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        String projectName = "del-sub-" + ts;
        Project project = createProject(admin, projectName);
        EditScenarioCommand scenario = getProjectCommandFactory().newEditScenarioCommand();
        scenario.setEditedBy(admin);
        scenario.setProjectOrDomain(project);
        scenario.setName("outer-" + ts);
        scenario.setText("scenario");
        scenario.setScenarioTypeName(ScenarioType.Primary.name());
        scenario.setStepCommands(stepsAroundASubScenario(admin, project, "a-" + ts));
        getCommandHandler().execute(scenario);

        Actor actor = createActor(admin, project, "sub-actor-" + ts);
        EditUseCaseCommand useCase = getProjectCommandFactory().newEditUseCaseCommand();
        useCase.setEditedBy(admin);
        useCase.setProjectOrDomain(project);
        useCase.setName("sub-usecase-" + ts);
        useCase.setText("use case");
        useCase.setPrimaryActorName(actor.getName());
        useCase.setStepCommands(stepsAroundASubScenario(admin, project, "b-" + ts));
        getCommandHandler().execute(useCase);
        assertEquals(9, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM scenarios WHERE projectordomain_id = ?", Integer.class,
                project.getId()), "precondition: two scenarios, two sub-scenarios and five steps");

        deleteProject(admin, project, null);

        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(projectName));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM scenarios WHERE projectordomain_id = ?", Integer.class,
                project.getId()));
    }

    /** A plain step, a sub-scenario with (in the use case's) a step of its own, and a plain step. */
    private List<EditScenarioStepCommand> stepsAroundASubScenario(User actor, Project project,
            String suffix) {
        EditScenarioCommand sub = getProjectCommandFactory().newEditScenarioCommand();
        sub.setEditedBy(actor);
        sub.setProjectOrDomain(project);
        sub.setName("sub-" + suffix);
        sub.setText("sub-scenario");
        sub.setScenarioTypeName(ScenarioType.Primary.name());
        sub.setStepCommands(suffix.startsWith("b")
                ? new ArrayList<>(List.of(plainStep(actor, project, "inner-" + suffix)))
                : new ArrayList<>());
        return new ArrayList<>(List.of(plainStep(actor, project, "before-" + suffix), sub,
                plainStep(actor, project, "after-" + suffix)));
    }

    private EditScenarioStepCommand plainStep(User actor, Project project, String name) {
        EditScenarioStepCommand step = getProjectCommandFactory().newEditScenarioStepCommand();
        step.setEditedBy(actor);
        step.setProjectOrDomain(project);
        step.setName(name);
        step.setText("step");
        step.setScenarioTypeName(ScenarioType.Primary.name());
        return step;
    }

    /**
     * #247: annotations still grouped under the project when the project row goes -
     * findings an assistant filed against an entity deleted before they were applied,
     * or links left dangling by the pre-#247 race - must be deleted with the project.
     * {@code annotations.grouping_object_id} is an {@code @Any} without a foreign key, so
     * a survivor is an orphan row, and one loaded during the cascade fails the commit
     * with "persistent instance references an unsaved transient instance of 'null'".
     * The e2e suite hit exactly that on the dev database; H2 never did because a fresh
     * schema has no such rows - so this test manufactures them.
     */
    @Test
    void deleteProjectDeletesOrphanedAnnotationsGroupedUnderIt() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-orphans-" + ts);
        Goal goal = createGoal(admin, project, "orphan-goal-" + ts);
        Long unlinkedNoteId = addNote(admin, project, goal, "unlinked note " + ts).getId();
        Long danglingIssueId = addIssue(admin, project, goal, "dangling issue " + ts).getId();

        // (a) a note grouped under the project that annotates nothing any more, and
        // (b) an issue whose only link points at an annotatable row that does not exist.
        jdbcTemplate.update("DELETE FROM goals_annotations WHERE annotations_id IN (?, ?)",
                unlinkedNoteId, danglingIssueId);
        jdbcTemplate.update("DELETE FROM annotation_annotatable WHERE annotation_id = ?",
                unlinkedNoteId);
        jdbcTemplate.update(
                "UPDATE annotation_annotatable SET annotatable_id = 999999999 WHERE annotation_id = ?",
                danglingIssueId);
        assertEquals(2, getAnnotationRepository().findAnnotationIdsByGroupingObject(project).size(),
                "precondition: both annotations are still grouped under the project");

        deleteProject(admin, project, project.getVersion());

        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(project.getName()));
        assertNull(getAnnotationRepository().findAnnotationById(unlinkedNoteId),
                "an unlinked note grouped under the project must go with the project");
        assertNull(getAnnotationRepository().findAnnotationById(danglingIssueId),
                "an issue with a dangling link grouped under the project must go with the project");
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM annotation_annotatable WHERE annotation_id IN (?, ?)",
                Integer.class, unlinkedNoteId, danglingIssueId),
                "no link rows may survive the annotations");
    }

    /**
     * #386: the sample project imports and deletes. Its two use cases share one primary
     * scenario, and some notes sit on a use case, a story and that scenario's step at once;
     * deleting it failed on {@code scenarios_annotations} when those ids collided across
     * types (see the next test for the cause).
     */
    @Test
    void importedSampleProjectDeletes() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        String projectName = "del-sample-" + System.currentTimeMillis();
        byte[] sampleXml;
        try (java.io.InputStream sample = getClass().getClassLoader()
                .getResourceAsStream("doc/samples/Requel.xml")) {
            sampleXml = java.util.Objects.requireNonNull(sample,
                    "doc/samples/Requel.xml not on the test classpath").readAllBytes();
        }
        com.rreganjr.requel.project.command.ImportProjectCommand importCommand = applicationContext
                .getBean("importProjectCommand",
                        com.rreganjr.requel.project.command.ImportProjectCommand.class);
        importCommand.setAnalysisEnabled(false);
        importCommand.setEditedBy(admin);
        importCommand.setName(projectName);
        importCommand.setInputStream(new java.io.ByteArrayInputStream(sampleXml));
        getCommandHandler().execute(importCommand);
        Project imported = getProjectRepository().findProjectByName(projectName);

        deleteProject(admin, imported, imported.getVersion());

        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(projectName));
    }

    /**
     * #386: {@code annotation_annotatable.annotatable_id} is shared across entity types, so
     * unlinking an annotation from one entity must leave another type's row with the same id
     * alone. It didn't: deleting the imported sample project unlinked a note from use case 2
     * and, with it, from step 2, then deleted the note while {@code scenarios_annotations}
     * still referenced it. Here the other row is a Story link carrying the goal's id.
     */
    @Test
    void unlinkingAnAnnotationKeepsAnotherTypesLinkWithTheSameId() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-registry-" + ts);
        Goal goal = createGoal(admin, project, "registry-goal-" + ts);
        Long noteId = addNote(admin, project, goal, "shared note " + ts).getId();
        jdbcTemplate.update("INSERT INTO annotation_annotatable (annotation_id, annotatable_type,"
                + " annotatable_id) VALUES (?, 'Story', ?)", noteId, goal.getId());

        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.executeWithoutResult(status -> getAnnotationRepository()
                .removeAnnotatableFromAnnotationJoinTable(noteId, goal));

        assertEquals(List.of("Story"), jdbcTemplate.queryForList(
                "SELECT annotatable_type FROM annotation_annotatable WHERE annotation_id = ?",
                String.class, noteId),
                "only the goal's link goes; the Story row with the same id stays");
        jdbcTemplate.update("DELETE FROM annotation_annotatable WHERE annotation_id = ?", noteId);
    }

    /**
     * #386: a glossary term's referers are a {@code @ManyToAny} set, and Hibernate fails to
     * remove an element from one ("Unable to locate parameter terms_referers.referer_id").
     * So deleting a goal, story or actor a term refers to, deleting the term, re-pointing its
     * referers, or deleting the project all failed once analysis had linked a term. They now
     * delete the {@code terms_referers} rows directly.
     */
    @Test
    void itemsAndTermsLinkedByGlossaryRefererDelete() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-referers-" + ts);
        Goal goal = createGoal(admin, project, "referer-goal-" + ts);
        Story story = createStory(admin, project, "referer-story-" + ts);
        Actor actor = createActor(admin, project, "referer-actor-" + ts);
        Goal kept = createGoal(admin, project, "kept-goal-" + ts);
        GlossaryTerm term = createGlossaryTerm(admin, project, "referer-term-" + ts);
        GlossaryTerm second = createGlossaryTerm(admin, project, "second-term-" + ts);
        for (ProjectOrDomainEntity referer : List.of(goal, story, actor, kept)) {
            addReferer(admin, term, referer);
        }
        addReferer(admin, second, kept);
        assertEquals(5, referers(project));

        com.rreganjr.requel.project.command.DeleteGoalCommand deleteGoal =
                getProjectCommandFactory().newDeleteGoalCommand();
        deleteGoal.setEditedBy(admin);
        deleteGoal.setGoal(goal);
        getCommandHandler().execute(deleteGoal);
        com.rreganjr.requel.project.command.DeleteStoryCommand deleteStory =
                getProjectCommandFactory().newDeleteStoryCommand();
        deleteStory.setEditedBy(admin);
        deleteStory.setStory(story);
        getCommandHandler().execute(deleteStory);
        assertEquals(3, referers(project), "the goal's and story's referer rows go with them");

        // Re-point the term's referers: the kept goal only.
        EditGlossaryTermCommand edit = getProjectCommandFactory().newEditGlossaryTermCommand();
        edit.setEditedBy(admin);
        edit.setProjectOrDomain(project);
        edit.setGlossaryTerm(getProjectRepository().get(term));
        edit.setName(term.getName());
        edit.setText("glossary term");
        edit.setReferers(Set.of(kept));
        getCommandHandler().execute(edit);
        assertEquals(2, referers(project), "the term now refers to the kept goal only");

        com.rreganjr.requel.project.command.DeleteGlossaryTermCommand deleteTerm =
                getProjectCommandFactory().newDeleteGlossaryTermCommand();
        deleteTerm.setEditedBy(admin);
        deleteTerm.setGlossaryTerm(getProjectRepository().get(term));
        getCommandHandler().execute(deleteTerm);
        assertEquals(1, referers(project), "the deleted term's referer rows go with it");

        Project current = getProjectRepository().findProjectByName(project.getName());
        deleteProject(admin, current, current.getVersion());
        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(project.getName()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM terms_referers WHERE term_id = ?", Integer.class,
                second.getId()));
    }

    /**
     * #386: the other {@code @ManyToAny} referer sets an edit or delete changes: a use case's
     * old primary actor, and a stakeholder's goals.
     */
    @Test
    void changingPrimaryActorAndDeletingAStakeholderWithGoals() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-any-" + ts);
        createActor(admin, project, "first-actor-" + ts);
        createActor(admin, project, "second-actor-" + ts);
        UseCase useCase = createUseCase(admin, project, "any-usecase-" + ts, "first-actor-" + ts,
                "step-" + ts);
        EditUseCaseCommand edit = getProjectCommandFactory().newEditUseCaseCommand();
        edit.setEditedBy(admin);
        edit.setProjectOrDomain(project);
        edit.setUseCase(getProjectRepository().get(useCase));
        edit.setName(useCase.getName());
        edit.setText("use case");
        edit.setPrimaryActorName("second-actor-" + ts);
        getCommandHandler().execute(edit);

        NonUserStakeholder stakeholder = createNonUserStakeholder(admin, project, "sh-" + ts);
        Goal goal = createGoal(admin, project, "sh-goal-" + ts);
        addGoalToContainer(admin, goal, stakeholder);
        DeleteStakeholderCommand delete = getProjectCommandFactory().newDeleteStakeholderCommand();
        delete.setEditedBy(admin);
        delete.setStakeholder(getProjectRepository().get(stakeholder));
        getCommandHandler().execute(delete);
        assertEquals(List.of("com.rreganjr.requel.project.Project"), jdbcTemplate.queryForList(
                "SELECT goalcontainer_type FROM goals_goalcontainers WHERE goal_id = ?",
                String.class, goal.getId()),
                "the goal is still in the project but no longer lists the deleted stakeholder");
    }

    private void addReferer(User actor, GlossaryTerm term, ProjectOrDomainEntity referer)
            throws Exception {
        com.rreganjr.requel.project.command.AddGlossaryTermRefererCommand cmd =
                getProjectCommandFactory().newAddGlossaryTermRefererCommand();
        cmd.setEditedBy(actor);
        cmd.setGlossaryTerm(term);
        cmd.setReferer(referer);
        getCommandHandler().execute(cmd);
    }

    private int referers(Project project) {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM terms_referers tr"
                + " JOIN terms t ON t.id = tr.term_id WHERE t.projectordomain_id = ?",
                Integer.class, project.getId());
    }

    /**
     * #279: the gate an assistant's apply phase takes before writing anything. It locks the
     * project row and answers whether it still exists in a single statement, so a run whose
     * project was deleted while it was analyzing cancels instead of inserting annotations
     * that no cascade could ever reach ({@code annotations.grouping_object_id} is an
     * {@code @Any} soft reference with no foreign key).
     *
     * <p>
     * This asserts the outcome deterministically. The genuinely concurrent version - two
     * threads racing for the same row - lives in {@code DeleteProjectMySqlIT}, because H2's
     * row locking is too weak to reproduce it.
     */
    @Test
    void assistantProjectGateOpensWhileTheProjectExistsAndReportsGoneOnceDeleted()
            throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-gate-" + ts);
        EntityRef projectRef = EntityRef.of("Project", project.getId());

        assertEquals(AssistantProjectGate.State.OPEN, acquireGate(projectRef),
                "the gate must open while the project row exists");

        deleteProject(admin, project, project.getVersion());

        assertEquals(AssistantProjectGate.State.GONE, acquireGate(projectRef),
                "once the project row is gone the gate must report GONE so the apply cancels "
                        + "instead of filing orphan annotations");
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM annotations WHERE grouping_object_id = ?", Integer.class,
                project.getId()),
                "no annotation may remain grouped under a deleted project");
    }

    /**
     * The gate is {@code MANDATORY}: a row lock only lives as long as the transaction that
     * took it, so it must join the caller's. Run it in one here.
     */
    private AssistantProjectGate.State acquireGate(EntityRef projectRef) {
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        return template.execute(status -> projectGate.acquire(projectRef));
    }

    // -------------------------------------------------------------------------
    // Permission seed + backfill
    // -------------------------------------------------------------------------

    @Test
    void projectDeletePermissionIsSeededAndCreatorHoldsIt() throws Exception {
        boolean seeded = getProjectRepository().findAvailableStakeholderPermissions().stream()
                .anyMatch(p -> PROJECT_DELETE_KEY.equals(p.getPermissionKey()));
        assertTrue(seeded, "Project[Delete] must be a seeded available permission");

        User admin = getUserRepository().findUserByUsername("admin");
        Project project = createProject(admin, "del-perm-" + System.currentTimeMillis());
        UserStakeholder creator = getProjectRepository()
                .findStakeholderByProjectOrDomainAndUser(project, admin);
        assertTrue(hasPermission(creator, PROJECT_DELETE_KEY),
                "the project creator must automatically hold Project[Delete]");
    }

    @Test
    void backfillGrantsProjectDeleteToExistingEditHolders() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-backfill-" + ts);

        // A stakeholder that holds Project[Edit] but NOT Project[Delete], as an
        // owner of a project created before the permission existed would.
        String ownerUsername = "del-owner-" + ts;
        createUser(ownerUsername);
        addUserStakeholder(admin, project, ownerUsername, Set.of(PROJECT_EDIT_KEY));
        User owner = getUserRepository().findUserByUsername(ownerUsername);
        UserStakeholder before = getProjectRepository()
                .findStakeholderByProjectOrDomainAndUser(project, owner);
        assertFalse(hasPermission(before, PROJECT_DELETE_KEY),
                "precondition: the stakeholder must not yet hold Project[Delete]");

        // Re-running the initializer backfills the permission.
        stakeholderPermissionsInitializer.initialize();

        UserStakeholder after = getProjectRepository()
                .findStakeholderByProjectOrDomainAndUser(project, owner);
        assertTrue(hasPermission(after, PROJECT_DELETE_KEY),
                "backfill must grant Project[Delete] to an existing Project[Edit] holder");
    }

    // -------------------------------------------------------------------------
    // Optimistic lock
    // -------------------------------------------------------------------------

    @Test
    void staleVersionIsRejectedAndNothingDeleted() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        String projectName = "del-stale-" + System.currentTimeMillis();
        Project project = createProject(admin, projectName);

        int staleVersion = project.getVersion() + 99;
        assertThrows(EntityLockException.class,
                () -> deleteProject(admin, project, staleVersion));

        // The project is still present.
        assertNotNull(getProjectRepository().findProjectByName(projectName));
    }

    // -------------------------------------------------------------------------
    // Not found
    // -------------------------------------------------------------------------

    @Test
    void deletingANonExistentProjectResolvesToCleanNotFound() {
        // The gateway resolves the project by name before building the command
        // (see ProjectCommandRegistrar's DeleteProject binder). A missing project
        // surfaces there as a clean, mapped not-found (NoSuchProjectException ->
        // 404), never a raw 500.
        String missing = "del-missing-" + System.currentTimeMillis();
        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(missing));
    }

    // -------------------------------------------------------------------------
    // Authorization
    // -------------------------------------------------------------------------

    @Test
    void adminCanDeleteAProjectTheyHoldNoStakeholderRowOn() throws Exception {
        // #256. The 377 undeletable projects on the dev instance were exactly this shape:
        // created through a path that left the admin off the stakeholder list, so nobody
        // held Project[Delete] on them.
        User admin = getUserRepository().findUserByUsername("admin");
        String projectName = "del-admin-nonmember-" + System.currentTimeMillis();
        Project project = createProject(admin, projectName);

        removeStakeholder(admin, project, admin);
        // The finder throws rather than returning null when the row is gone, which is the
        // state under test.
        assertThrows(NoSuchEntityException.class,
                () -> getProjectRepository().findStakeholderByProjectOrDomainAndUser(
                        getProjectRepository().get(project), admin),
                "precondition: admin must hold no stakeholder row on the project");

        deleteProject(admin, getProjectRepository().get(project), null);

        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(projectName));
    }

    @Test
    void adminWithoutAStakeholderRowStillCannotEditWithinTheProject() throws Exception {
        // The other half of #256: the administrator capability is deleting a whole project,
        // not general editing rights inside one. If this ever starts passing a goal edit,
        // the requirement has been widened beyond what was agreed.
        User admin = getUserRepository().findUserByUsername("admin");
        String projectName = "del-admin-narrow-" + System.currentTimeMillis();
        Project project = createProject(admin, projectName);

        removeStakeholder(admin, project, admin);

        Project reloaded = getProjectRepository().get(project);
        assertThrows(AuthorizationException.class,
                () -> createGoal(admin, reloaded, "admin-goal-attempt-" + System.currentTimeMillis()));

        // And the project is still there to be deleted the proper way.
        assertNotNull(getProjectRepository().findProjectByName(projectName));
    }

    @Test
    void stakeholderWithoutProjectDeleteCannotDelete() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        String projectName = "del-auth-" + ts;
        Project project = createProject(admin, projectName);

        // A stakeholder with Project[Edit] but not Project[Delete].
        String editorUsername = "del-editor-" + ts;
        createUser(editorUsername);
        addUserStakeholder(admin, project, editorUsername, Set.of(PROJECT_EDIT_KEY));
        User editor = getUserRepository().findUserByUsername(editorUsername);

        assertThrows(AuthorizationException.class,
                () -> deleteProject(editor, project, null));

        // Nothing was deleted.
        assertNotNull(getProjectRepository().findProjectByName(projectName));
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    /**
     * Issue #313: a project's own dictionary words go with it, and only its own.
     * <p>
     * project_dictionary_words is not part of the project's object graph — the words are
     * written through DictionaryRepository and the project's XML carrier is transient — so
     * nothing deletes them implicitly. DeleteProjectCommandImpl has an explicit step, and on
     * MySQL the row's foreign key to pods(id) makes the ordering load-bearing: without the
     * step the project row delete fails outright rather than leaving an orphan. The H2 profile
     * has no such constraint, so the subclass is what proves that half.
     */
    @Test
    void deleteProjectRemovesItsDictionaryWordsAndNoOthers() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();

        Project doomed = createProject(admin, "del-dict-" + ts);
        Project survivor = createProject(admin, "keep-dict-" + ts);
        Long doomedId = doomed.getId();
        Long survivorId = survivor.getId();

        getDictionaryRepository().addToDictionary(doomedId, "requelspeak");
        getDictionaryRepository().addToDictionary(survivorId, "requelspeak");
        assertEquals(1, getDictionaryRepository().findProjectWords(doomedId).size());

        deleteProject(admin, doomed, null);

        assertTrue(getDictionaryRepository().findProjectWords(doomedId).isEmpty(),
                "the deleted project's dictionary words must be gone");
        assertEquals(0, countDictionaryWordRows(doomedId),
                "no project_dictionary_words row may survive the project it belonged to");
        assertEquals(1, getDictionaryRepository().findProjectWords(survivorId).size(),
                "another project's dictionary must be untouched");
        assertTrue(getDictionaryRepository().isKnownWord(survivorId, "requelspeak"),
                "the surviving project's word is still known there");
    }

    /**
     * Straight to the table, so the assertion does not depend on the repository or on
     * anything Hibernate has cached.
     */
    private int countDictionaryWordRows(Long projectId) {
        Integer count = jdbcTemplate.queryForObject(
                "select count(*) from project_dictionary_words where project_id = ?",
                Integer.class, projectId);
        return count == null ? 0 : count;
    }

    protected Project createProject(User owner, String name) throws Exception {
        EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
        cmd.setEditedBy(owner);
        cmd.setName(name);
        cmd.setText("delete-project integration test");
        cmd.setOrganizationName("DelTestOrg-" + name);
        cmd = getCommandHandler().execute(cmd);
        return cmd.getProject();
    }

    /**
     * Sever a user's stakeholder association with a project, leaving the project in the
     * state #256 is about: real, populated, and with nobody holding Project[Delete].
     */
    private void removeStakeholder(User actor, Project project, User member) throws Exception {
        UserStakeholder stakeholder = getProjectRepository()
                .findStakeholderByProjectOrDomainAndUser(getProjectRepository().get(project), member);
        DeleteStakeholderCommand cmd = getProjectCommandFactory().newDeleteStakeholderCommand();
        cmd.setEditedBy(actor);
        cmd.setStakeholder(stakeholder);
        getCommandHandler().execute(cmd);
    }

    protected void deleteProject(User actor, Project project, Integer expectedVersion)
            throws Exception {
        DeleteProjectCommand cmd = getProjectCommandFactory().newDeleteProjectCommand();
        cmd.setEditedBy(actor);
        cmd.setProject(project);
        cmd.setExpectedVersion(expectedVersion);
        getCommandHandler().execute(cmd);
    }

    private Goal createGoal(User actor, Project project, String name) throws Exception {
        EditGoalCommand cmd = getProjectCommandFactory().newEditGoalCommand();
        cmd.setEditedBy(actor);
        cmd.setGoalContainer(project);
        cmd.setName(name);
        cmd.setText("goal");
        cmd = getCommandHandler().execute(cmd);
        return cmd.getGoal();
    }

    private Actor createActor(User actor, Project project, String name) throws Exception {
        EditActorCommand cmd = getProjectCommandFactory().newEditActorCommand();
        cmd.setEditedBy(actor);
        cmd.setActorContainer(project);
        cmd.setName(name);
        cmd.setText("actor");
        cmd = getCommandHandler().execute(cmd);
        return cmd.getActor();
    }

    private Story createStory(User actor, Project project, String name) throws Exception {
        return createStory(actor, project, name, null);
    }

    private Story createStory(User actor, Project project, String name, String primaryActorName)
            throws Exception {
        EditStoryCommand cmd = getProjectCommandFactory().newEditStoryCommand();
        cmd.setEditedBy(actor);
        cmd.setStoryContainer(project);
        cmd.setName(name);
        cmd.setText("story");
        cmd.setStoryTypeName(StoryType.Success.name());
        if (primaryActorName != null) {
            cmd.setPrimaryActorName(primaryActorName);
        }
        cmd = getCommandHandler().execute(cmd);
        return cmd.getStory();
    }

    private void addActorToContainer(User actor, Actor added, ActorContainer container)
            throws Exception {
        AddActorToActorContainerCommand cmd = getProjectCommandFactory()
                .newAddActorToActorContainerCommand();
        cmd.setEditedBy(actor);
        cmd.setActor(added);
        cmd.setActorContainer(container);
        getCommandHandler().execute(cmd);
    }

    private void addGoalToContainer(User actor, Goal added, GoalContainer container)
            throws Exception {
        AddGoalToGoalContainerCommand cmd = getProjectCommandFactory()
                .newAddGoalToGoalContainerCommand();
        cmd.setEditedBy(actor);
        cmd.setGoal(added);
        cmd.setGoalContainer(container);
        getCommandHandler().execute(cmd);
    }

    private GlossaryTerm createGlossaryTerm(User actor, Project project, String name)
            throws Exception {
        EditGlossaryTermCommand cmd = getProjectCommandFactory().newEditGlossaryTermCommand();
        cmd.setEditedBy(actor);
        cmd.setProjectOrDomain(project);
        cmd.setName(name);
        cmd.setText("glossary term");
        cmd = getCommandHandler().execute(cmd);
        return cmd.getGlossaryTerm();
    }

    private NonUserStakeholder createNonUserStakeholder(User actor, Project project, String name)
            throws Exception {
        EditNonUserStakeholderCommand cmd =
                getProjectCommandFactory().newEditNonUserStakeholderCommand();
        cmd.setEditedBy(actor);
        cmd.setProjectOrDomain(project);
        cmd.setName(name);
        cmd.setText("non-user stakeholder");
        cmd = getCommandHandler().execute(cmd);
        return cmd.getStakeholder();
    }

    private void createUser(String username) throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
        cmd.setEditedBy(admin);
        cmd.setUsername(username);
        cmd.setPassword("test-pass");
        cmd.setRepassword("test-pass");
        cmd.setName(username);
        cmd.setEmailAddress(username + "@example.com");
        cmd.setPhoneNumber("");
        cmd.setOrganizationName("DelTestOrg");
        cmd.addUserRoleName("ProjectUserRole");
        getCommandHandler().execute(cmd);
    }

    private void addUserStakeholder(User actor, Project project, String username,
            Set<String> permissionKeys) throws Exception {
        EditUserStakeholderCommand cmd =
                getProjectCommandFactory().newEditUserStakeholderCommand();
        cmd.setEditedBy(actor);
        cmd.setProjectOrDomain(project);
        cmd.setUsername(username);
        cmd.setStakeholderPermissions(permissionKeys);
        getCommandHandler().execute(cmd);
    }

    private static boolean hasPermission(UserStakeholder stakeholder, String permissionKey) {
        return stakeholder.getStakeholderPermissions().stream()
                .anyMatch(p -> permissionKey.equals(p.getPermissionKey()));
    }
    private UseCase createUseCase(User actor, Project project, String name,
            String primaryActorName, String... stepNames) throws Exception {
        List<EditScenarioStepCommand> stepCommands = new ArrayList<>();
        for (String stepName : stepNames) {
            EditScenarioStepCommand stepCmd = getProjectCommandFactory()
                    .newEditScenarioStepCommand();
            stepCmd.setEditedBy(actor);
            stepCmd.setProjectOrDomain(project);
            stepCmd.setName(stepName);
            stepCmd.setText("Text for " + stepName);
            stepCmd.setScenarioTypeName(ScenarioType.Primary.name());
            stepCommands.add(stepCmd);
        }
        EditUseCaseCommand cmd = getProjectCommandFactory().newEditUseCaseCommand();
        cmd.setEditedBy(actor);
        cmd.setProjectOrDomain(project);
        cmd.setName(name);
        cmd.setText("use case");
        cmd.setPrimaryActorName(primaryActorName);
        cmd.setStepCommands(stepCommands);
        cmd = getCommandHandler().execute(cmd);
        return cmd.getUseCase();
    }

    private Scenario createScenario(User actor, Project project, String name, ScenarioType type)
            throws Exception {
        EditScenarioCommand cmd = getProjectCommandFactory().newEditScenarioCommand();
        cmd.setEditedBy(actor);
        cmd.setProjectOrDomain(project);
        cmd.setName(name);
        cmd.setText("scenario");
        cmd.setScenarioTypeName(type.name());
        cmd = getCommandHandler().execute(cmd);
        return cmd.getScenario();
    }

    private void addScenarioToUseCase(User actor, UseCase useCase, Scenario scenario)
            throws Exception {
        AddScenarioToUseCaseCommand cmd = getProjectCommandFactory()
                .newAddScenarioToUseCaseCommand();
        cmd.setEditedBy(actor);
        cmd.setUseCase(useCase);
        cmd.setScenario(scenario);
        getCommandHandler().execute(cmd);
    }

    private Note addNote(User actor, Project project, Annotatable annotatable, String text)
            throws Exception {
        EditNoteCommand cmd = getAnnotationCommandFactory().newEditNoteCommand();
        cmd.setEditedBy(actor);
        cmd.setGroupingObject(project);
        cmd.setAnnotatable(annotatable);
        cmd.setText(text);
        cmd = getCommandHandler().execute(cmd);
        return cmd.getNote();
    }

    private Issue addIssue(User actor, Project project, Annotatable annotatable, String text)
            throws Exception {
        EditIssueCommand cmd = getAnnotationCommandFactory().newEditIssueCommand();
        cmd.setEditedBy(actor);
        cmd.setGroupingObject(project);
        cmd.setAnnotatable(annotatable);
        cmd.setText(text);
        cmd.setMustBeResolved(false);
        cmd = getCommandHandler().execute(cmd);
        return cmd.getIssue();
    }

    // -------------------------------------------------------------------------
    // Orphan steps (issue #325)
    // -------------------------------------------------------------------------

    /**
     * Before #325, a step dropped from a scenario's list stayed in {@code scenarios} with no
     * {@code scenario_steps} row. Walking the scenarios never reaches it, so on MySQL its
     * projectordomain_id FK refused the final delete. The orphan is manufactured natively, which
     * is the state old databases (and every pre-#325 e2e run) are in.
     */
    @Test
    void deleteProjectDeletesAStepNoScenarioReaches() throws Exception {
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        Project project = createProject(admin, "del-orphan-step-" + ts);
        Actor actor = createActor(admin, project, "orphan-actor-" + ts);
        UseCase useCase = createUseCase(admin, project, "orphan-usecase-" + ts, actor.getName(),
                "orphan step " + ts);
        Long stepId = useCase.getScenario().getSteps().get(0).getId();
        jdbcTemplate.update("DELETE FROM scenario_steps WHERE step_id = ?", stepId);

        deleteProject(admin, project, null);

        assertThrows(NoSuchProjectException.class,
                () -> getProjectRepository().findProjectByName(project.getName()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM scenarios WHERE id = ?", Integer.class, stepId),
                "the orphan step row should be deleted with the project");
    }
}
