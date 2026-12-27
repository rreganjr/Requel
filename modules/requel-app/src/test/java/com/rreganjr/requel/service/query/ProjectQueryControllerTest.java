/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.service.query;

import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Collections;
import java.util.SortedSet;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNull;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.impl.IssueImpl;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.StakeholderPermission;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.nlp.dictionary.DictionaryRepository;
import com.rreganjr.nlp.dictionary.ProjectDictionaryWord;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryType;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.GenerateReportCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.audit.CommandAuditLogRepository;
import com.rreganjr.requel.service.audit.ProjectActivity;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * Web-layer tests for {@link ProjectQueryController}.
 *
 * Scenarios covered:
 * - listProjects: project user sees their active projects sorted by name
 * - listProjects: user with no relevant role sees empty list
 * - getProject: found → 200 with ProjectDto fields populated
 * - getProject: not found → 404
 * - getProject: user is not a stakeholder → 403
 * - listGoals: 200 with goals sorted by name
 * - getGoal: found → 200 with detail DTO
 * - getGoal: id not in project's goals → 404
 * - listActors: 200 with actors sorted by name
 * - getActor: found → 200 with actor name in response
 * - listStories: 200 with stories sorted by name
 * - listUseCases: 200 with use cases sorted by name
 * - listScenarios: 200 with scenarios sorted by name
 * - listStakeholders: 200 with stakeholder list
 * - getProject / listDictionaryWords: the project dictionary count and list (issue #319)
 */
class ProjectQueryControllerTest {

    private MockMvc mockMvc;

    private ProjectRepository projectRepository;
    private ProjectCommandFactory projectCommandFactory;
    private CommandHandler commandHandler;
    private CurrentUserResolver currentUserResolver;
    private jakarta.persistence.EntityManager entityManager;
    private DictionaryRepository dictionaryRepository;
    private CommandAuditLogRepository auditLogRepository;

    private User user;
    private Project project;
    private UserStakeholder stakeholder;

    /**
     * Default setup: a project-user who is a stakeholder on "TestProject".
     * Individual tests override parts of this as needed.
     */
    @BeforeEach
    void setUp() {
        projectRepository = mock(ProjectRepository.class);
        projectCommandFactory = mock(ProjectCommandFactory.class);
        commandHandler = mock(CommandHandler.class);
        currentUserResolver = mock(CurrentUserResolver.class);
        entityManager = mock(jakarta.persistence.EntityManager.class);
        dictionaryRepository = mock(DictionaryRepository.class);
        auditLogRepository = mock(CommandAuditLogRepository.class);
        ProjectQueryController controller = new ProjectQueryController(
                projectRepository, projectCommandFactory, commandHandler, currentUserResolver,
                entityManager, dictionaryRepository);
        controller.setProjectActivity(new ProjectActivity(auditLogRepository));
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();

        user = mock(User.class);
        when(currentUserResolver.resolve()).thenReturn(user);
        when(user.hasRole(SystemAdminUserRole.class)).thenReturn(false);
        when(user.hasRole(ProjectUserRole.class)).thenReturn(true);

        project = stubProject("TestProject", 1L);

        stakeholder = mock(UserStakeholder.class);
        when(stakeholder.matchesUser(user)).thenReturn(true);
        when(project.getStakeholders()).thenReturn(Set.of(stakeholder));

        when(projectRepository.findProjectByName("TestProject")).thenReturn(project);
    }

    // -------------------------------------------------------------------------
    // listProjects
    // -------------------------------------------------------------------------

    @Test
    void listProjectsReturnsProjectUserActiveProjectsSortedByName() throws Exception {
        Project alpha = stubProject("Alpha", 10L);
        Project zeta  = stubProject("Zeta",  20L);
        Project beta  = stubProject("Beta",  30L);
        // #323: read through the repository, never the (lazy) role collection.
        when(projectRepository.findActiveProjects(user)).thenReturn(Set.of(zeta, alpha, beta));

        mockMvc.perform(get("/api/projects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].name").value("Alpha"))
                .andExpect(jsonPath("$[1].name").value("Beta"))
                .andExpect(jsonPath("$[2].name").value("Zeta"));
    }

    /** #678: the last command, or the date it was created, from one query for the whole list. */
    @Test
    void listProjectsSaysWhenEachProjectLastChanged() throws Exception {
        Project changed = stubProject("Changed", 10L);
        Project untouched = stubProject("Untouched", 20L);
        when(changed.getDateCreated()).thenReturn(Date.from(Instant.parse("2026-01-02T03:04:05Z")));
        when(untouched.getDateCreated()).thenReturn(Date.from(Instant.parse("2026-02-03T04:05:06Z")));
        when(projectRepository.findActiveProjects(user)).thenReturn(Set.of(changed, untouched));
        CommandAuditLogRepository.LastCommand last = mock(CommandAuditLogRepository.LastCommand.class);
        when(last.getProjectId()).thenReturn(10L);
        when(last.getExecutedAt()).thenReturn(Instant.parse("2026-05-06T07:08:09Z"));
        when(auditLogRepository.findLastCommands(any())).thenReturn(List.of(last));

        mockMvc.perform(get("/api/projects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].lastActivityAt").value("2026-05-06T07:08:09.000+00:00"))
                .andExpect(jsonPath("$[1].lastActivityAt").value("2026-02-03T04:05:06.000+00:00"));
        verify(auditLogRepository, times(1)).findLastCommands(any());
    }

    @Test
    void listProjectsReturnsEmptyListWhenUserHasNoRelevantRole() throws Exception {
        when(user.hasRole(ProjectUserRole.class)).thenReturn(false);

        mockMvc.perform(get("/api/projects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        verifyNoInteractions(auditLogRepository);
    }

    // -------------------------------------------------------------------------
    // getProject
    // -------------------------------------------------------------------------

    @Test
    void getProjectReturnsProjectDtoWhenFound() throws Exception {
        when(project.getName()).thenReturn("TestProject");
        when(project.getText()).thenReturn("A test project");
        when(project.getGoals()).thenReturn(Set.of(mock(Goal.class), mock(Goal.class)));
        when(project.getActors()).thenReturn(Set.of(mock(Actor.class)));

        mockMvc.perform(get("/api/projects/TestProject"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.name").value("TestProject"))
                .andExpect(jsonPath("$.description").value("A test project"))
                .andExpect(jsonPath("$.goalCount").value(2))
                .andExpect(jsonPath("$.actorCount").value(1));
    }

    /** Issue #319: the project's own word count, for the left nav and the overview card. */
    @Test
    void getProjectReportsTheProjectDictionaryWordCount() throws Exception {
        when(dictionaryRepository.countProjectWords(1L)).thenReturn(3);

        mockMvc.perform(get("/api/projects/TestProject"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dictionaryWordCount").value(3));
    }

    /** Issue #319: the Dictionary page's list, ordered by lemma regardless of case. */
    @Test
    void listDictionaryWordsReturnsTheProjectsWordsSortedByLemma() throws Exception {
        ProjectDictionaryWord zebra = stubDictionaryWord(7L, "zebrafy");
        ProjectDictionaryWord alpha = stubDictionaryWord(8L, "Alphaword");
        when(dictionaryRepository.findProjectWords(1L)).thenReturn(List.of(zebra, alpha));

        mockMvc.perform(get("/api/projects/TestProject/dictionary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(8))
                .andExpect(jsonPath("$[0].lemma").value("Alphaword"))
                .andExpect(jsonPath("$[1].lemma").value("zebrafy"));
    }

    @Test
    void listDictionaryWordsReturns403WhenUserIsNotStakeholder() throws Exception {
        when(stakeholder.matchesUser(user)).thenReturn(false);

        mockMvc.perform(get("/api/projects/TestProject/dictionary"))
                .andExpect(status().isForbidden());
    }

    @Test
    void listDictionaryWordsReturns404WhenProjectNotFound() throws Exception {
        when(projectRepository.findProjectByName("Missing"))
                .thenThrow(NoSuchProjectException.forName("Missing"));

        mockMvc.perform(get("/api/projects/Missing/dictionary"))
                .andExpect(status().isNotFound());
    }

    @Test
    void getProjectReturns404WhenNotFound() throws Exception {
        when(projectRepository.findProjectByName("Missing"))
                .thenThrow(NoSuchProjectException.forName("Missing"));

        mockMvc.perform(get("/api/projects/Missing"))
                .andExpect(status().isNotFound());
    }

    @Test
    void getProjectReturns403WhenUserIsNotStakeholder() throws Exception {
        when(stakeholder.matchesUser(user)).thenReturn(false);

        mockMvc.perform(get("/api/projects/TestProject"))
                .andExpect(status().isForbidden());
    }

    @Test
    void getProjectReportsCanDeleteWhenStakeholderHoldsProjectDelete() throws Exception {
        StakeholderPermission deletePerm =
                stubStakeholderPermission(Project.class, StakeholderPermissionType.Delete);
        when(stakeholder.getStakeholderPermissions()).thenReturn(Set.of(deletePerm));

        mockMvc.perform(get("/api/projects/TestProject"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canDelete").value(true));
    }

    @Test
    void getProjectReportsCanDeleteFalseWithoutProjectDelete() throws Exception {
        StakeholderPermission editPerm =
                stubStakeholderPermission(Project.class, StakeholderPermissionType.Edit);
        when(stakeholder.getStakeholderPermissions()).thenReturn(Set.of(editPerm));

        mockMvc.perform(get("/api/projects/TestProject"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canDelete").value(false));
    }

    // -------------------------------------------------------------------------
    // Administrator delete capability (#256)
    //
    // These three pin the two read-side mirrors of
    // RequiresStakeholderPermissionOrSystemAdminRole on DeleteProjectCommandImpl. If the
    // command's requirement changes, these should fail: an advertised Delete the backend
    // refuses, or a hidden Delete it would accept, is the bug #256 exists to fix.
    // -------------------------------------------------------------------------

    @Test
    void getProjectReportsCanDeleteForAnAdminHoldingNoStakeholderRow() throws Exception {
        when(user.hasRole(SystemAdminUserRole.class)).thenReturn(true);
        when(stakeholder.matchesUser(user)).thenReturn(false);

        mockMvc.perform(get("/api/projects/TestProject"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canDelete").value(true));
    }

    /**
     * my-permissions reads canCreateProjects off the ProjectUserRole before it looks at
     * stakeholder permissions at all; the shared fixture leaves getRoleForType unstubbed
     * because nothing exercised this endpoint before.
     */
    private void stubProjectUserRole() {
        ProjectUserRole role = mock(ProjectUserRole.class);
        when(user.getRoleForType(ProjectUserRole.class)).thenReturn(role);
        when(role.canCreateProjects()).thenReturn(true);
    }

    @Test
    void myPermissionsGivesANonStakeholderAdminProjectDeleteAndNothingElse() throws Exception {
        stubProjectUserRole();
        when(user.hasRole(SystemAdminUserRole.class)).thenReturn(true);
        when(stakeholder.matchesUser(user)).thenReturn(false);

        mockMvc.perform(get("/api/projects/TestProject/my-permissions"))
                .andExpect(status().isOk())
                // Not a member: the admin gains the one affordance, not membership.
                .andExpect(jsonPath("$.isStakeholder").value(false))
                .andExpect(jsonPath("$.permissions.Project.length()").value(1))
                .andExpect(jsonPath("$.permissions.Project[0]").value("Delete"))
                .andExpect(jsonPath("$.permissions.Goal").doesNotExist());
    }

    @Test
    void myPermissionsLeavesANonAdminStakeholderUntouched() throws Exception {
        stubProjectUserRole();
        StakeholderPermission editPerm =
                stubStakeholderPermission(Project.class, StakeholderPermissionType.Edit);
        when(stakeholder.getStakeholderPermissions()).thenReturn(Set.of(editPerm));

        mockMvc.perform(get("/api/projects/TestProject/my-permissions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isStakeholder").value(true))
                // Project[Delete] must NOT appear: only administrators get it for free.
                .andExpect(jsonPath("$.permissions.Project.length()").value(1))
                .andExpect(jsonPath("$.permissions.Project[0]").value("Edit"));
    }

    // -------------------------------------------------------------------------
    // Goals
    // -------------------------------------------------------------------------

    @Test
    void listGoalsReturnsSortedGoals() throws Exception {
        Goal g1 = stubGoal(10L, "Zebra goal");
        Goal g2 = stubGoal(20L, "Alpha goal");
        when(project.getGoals()).thenReturn(Set.of(g1, g2));

        mockMvc.perform(get("/api/projects/TestProject/goals"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Alpha goal"))
                .andExpect(jsonPath("$[1].name").value("Zebra goal"));
    }

    @Test
    void getGoalReturnsDetailDto() throws Exception {
        Goal goal = stubGoal(42L, "My Goal");
        when(goal.getRelationsFromThisGoal()).thenReturn(Collections.emptySet());
        when(goal.getRelationsToThisGoal()).thenReturn(Collections.emptySet());
        when(goal.getReferers()).thenReturn(Collections.emptySet());
        when(project.getGoals()).thenReturn(Set.of(goal));

        mockMvc.perform(get("/api/projects/TestProject/goals/42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.name").value("My Goal"));
    }

    @Test
    void getGoalReturns404WhenIdNotInProject() throws Exception {
        when(project.getGoals()).thenReturn(Collections.emptySet());

        mockMvc.perform(get("/api/projects/TestProject/goals/99"))
                .andExpect(status().isNotFound());
    }

    // -------------------------------------------------------------------------
    // Actors
    // -------------------------------------------------------------------------

    @Test
    void listActorsReturnsSortedActors() throws Exception {
        Actor a1 = stubActor(1L, "Zara");
        Actor a2 = stubActor(2L, "Alice");
        when(project.getActors()).thenReturn(Set.of(a1, a2));

        mockMvc.perform(get("/api/projects/TestProject/actors"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Alice"))
                .andExpect(jsonPath("$[1].name").value("Zara"));
    }

    @Test
    void getActorReturnsDetailDto() throws Exception {
        Actor actor = stubActor(7L, "Bob");
        when(actor.getGoals()).thenReturn(Collections.emptySet());
        when(actor.getReferers()).thenReturn(Collections.emptySet());
        when(project.getActors()).thenReturn(Set.of(actor));

        mockMvc.perform(get("/api/projects/TestProject/actors/7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.name").value("Bob"));
    }

    // -------------------------------------------------------------------------
    // toContainerDetailDto — polymorphic container → detail DTO (issue #178 §4.1)
    // Entity interfaces are mutually exclusive, so arm order can't misclassify; these pin the
    // mapping (and the project → null decision) so a future refactor can't silently change it.
    // -------------------------------------------------------------------------

    @Test
    void toContainerDetailDtoMapsUseCaseToUseCaseDetail() {
        UseCase useCase = stubUseCase(40L, "Delta use case");
        when(useCase.getGoals()).thenReturn(Collections.emptySet());
        when(useCase.getActors()).thenReturn(Collections.emptySet());
        when(useCase.getStories()).thenReturn(Collections.emptySet());
        when(useCase.getAdditionalScenarios()).thenReturn(Collections.emptySet());

        Object dto = ProjectQueryController.toContainerDetailDto(useCase, a -> List.of());

        assertInstanceOf(com.rreganjr.requel.service.api.dto.UseCaseDto.class, dto);
        assertEquals(40L, ((com.rreganjr.requel.service.api.dto.UseCaseDto) dto).id().longValue());
    }

    @Test
    void toContainerDetailDtoMapsStoryToStoryDetail() {
        Story story = stubStory(41L, "A story");
        when(story.getStoryType()).thenReturn(StoryType.Success);
        when(story.getGoals()).thenReturn(Collections.emptySet());
        when(story.getActors()).thenReturn(Collections.emptySet());

        Object dto = ProjectQueryController.toContainerDetailDto(story, a -> List.of());

        assertInstanceOf(com.rreganjr.requel.service.api.dto.StoryDto.class, dto);
        assertEquals(41L, ((com.rreganjr.requel.service.api.dto.StoryDto) dto).id().longValue());
    }

    @Test
    void toContainerDetailDtoMapsActorToActorDetail() {
        Actor actor = stubActor(42L, "Bob");
        when(actor.getGoals()).thenReturn(Collections.emptySet());
        when(actor.getReferers()).thenReturn(Collections.emptySet());

        Object dto = ProjectQueryController.toContainerDetailDto(actor, a -> List.of());

        assertInstanceOf(com.rreganjr.requel.service.api.dto.ActorDto.class, dto);
        assertEquals(42L, ((com.rreganjr.requel.service.api.dto.ActorDto) dto).id().longValue());
    }

    @Test
    void toContainerDetailDtoMapsStakeholderToStakeholderDetail() {
        UserStakeholder stakeholder = stubUserStakeholder(43L, "Alice");
        when(stakeholder.getGoals()).thenReturn(Collections.emptySet());

        Object dto = ProjectQueryController.toContainerDetailDto(stakeholder, a -> List.of());

        assertInstanceOf(com.rreganjr.requel.service.api.dto.StakeholderDto.class, dto);
        assertEquals(43L, ((com.rreganjr.requel.service.api.dto.StakeholderDto) dto).id().longValue());
    }

    @Test
    void toContainerDetailDtoReturnsNullForProjectContainer() {
        // The project itself is a GoalContainer/StoryContainer/ActorContainer, but no component
        // subscribes to a targeted Project:<id> channel — the sidebar uses the Project:0 broadcast.
        assertNull(ProjectQueryController.toContainerDetailDto(
                mock(com.rreganjr.requel.project.ProjectOrDomain.class), a -> List.of()));
    }

    @Test
    void toContainerDetailDtoReturnsNullForUnknownAndNullContainer() {
        assertNull(ProjectQueryController.toContainerDetailDto(new Object(), a -> List.of()));
        assertNull(ProjectQueryController.toContainerDetailDto(null, a -> List.of()));
    }

    // -------------------------------------------------------------------------
    // referencedBy mapping (issue #24) — reverse-association labels for the
    // "Referenced By" sections. These pin the referer → EntityReferenceDto mapping
    // for each container kind so the row always carries a resolvable name.
    // -------------------------------------------------------------------------

    @Test
    void toGoalDetailDtoResolvesUserStakeholderReferrerName() {
        // A UserStakeholder has no entered name; toEntityReference(GoalContainer) must use
        // getDisplayName() (falls back to the linked user), else the row shows a Type with no Name.
        Goal goal = stubGoal(50L, "Reduce churn");
        UserStakeholder ref = stubUserStakeholder(9L, "Dr. Smith");
        doReturn(UserStakeholder.class).when(ref).getProjectOrDomainEntityInterface();
        when(goal.getReferers()).thenReturn(Set.<com.rreganjr.requel.project.GoalContainer>of(ref));

        com.rreganjr.requel.service.api.dto.GoalDto dto = ProjectQueryController.toGoalDetailDto(goal);

        assertEquals(1, dto.referencedBy().size());
        assertEquals("UserStakeholder", dto.referencedBy().get(0).entityType());
        assertEquals("Dr. Smith", dto.referencedBy().get(0).name());
    }

    @Test
    void toStoryDetailDtoIncludesUseCaseReferrer() {
        Story story = stubStory(60L, "Login");
        when(story.getGoals()).thenReturn(Collections.emptySet());
        when(story.getActors()).thenReturn(Collections.emptySet());
        UseCase uc = stubUseCase(61L, "Checkout");
        when(story.getReferers()).thenReturn(Set.<com.rreganjr.requel.project.StoryContainer>of(uc));

        com.rreganjr.requel.service.api.dto.StoryDto dto = ProjectQueryController.toStoryDetailDto(story);

        assertEquals(1, dto.referencedBy().size());
        assertEquals("UseCase", dto.referencedBy().get(0).entityType());
        assertEquals("Checkout", dto.referencedBy().get(0).name());
    }

    @Test
    void toStoryDetailDtoMapsProjectReferrerToProjectType() {
        // The project itself is a StoryContainer (project-level stories), taking the
        // ProjectOrDomain arm of toEntityReference rather than the entity arm.
        Story story = stubStory(62L, "Signup");
        when(story.getGoals()).thenReturn(Collections.emptySet());
        when(story.getActors()).thenReturn(Collections.emptySet());
        Project owning = mock(Project.class);
        when(owning.getId()).thenReturn(1L);
        when(owning.getName()).thenReturn("TestProject");
        when(story.getReferers()).thenReturn(Set.<com.rreganjr.requel.project.StoryContainer>of(owning));

        com.rreganjr.requel.service.api.dto.StoryDto dto = ProjectQueryController.toStoryDetailDto(story);

        assertEquals(1, dto.referencedBy().size());
        assertEquals("Project", dto.referencedBy().get(0).entityType());
        assertEquals("TestProject", dto.referencedBy().get(0).name());
    }

    @Test
    void toScenarioDetailDtoIncludesUseCaseThatAddsIt() {
        // Scenario has no back-reference to its use cases; the referer list is found by scanning
        // the project's use cases for one whose additionalScenarios contains this scenario.
        Scenario scenario = stubScenario(70L, "Alt flow");
        Project owning = mock(Project.class);
        when(scenario.getProjectOrDomain()).thenReturn(owning);
        UseCase uc = stubUseCase(71L, "Checkout");
        when(uc.getAdditionalScenarios()).thenReturn(Set.of(scenario));
        when(owning.getUseCases()).thenReturn(Set.of(uc));

        com.rreganjr.requel.service.api.dto.ScenarioDto dto = ProjectQueryController.toScenarioDetailDto(scenario);

        assertEquals(1, dto.referencedBy().size());
        assertEquals("UseCase", dto.referencedBy().get(0).entityType());
        assertEquals("Checkout", dto.referencedBy().get(0).name());
    }

    /** #476: each step carries its open-issue count and the highest open severity. */
    @Test
    void toScenarioDetailDtoCountsEachStepsOpenIssues() {
        Scenario scenario = stubScenario(80L, "Borrow");
        when(scenario.getProjectOrDomain()).thenReturn(mock(Project.class));
        Step flagged = stubStep(81L, "Download the receipt");
        IssueImpl low = new IssueImpl(project, "low", false, user);
        low.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.LOW);
        IssueImpl medium = new IssueImpl(project, "medium", false, user);
        medium.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.MEDIUM);
        IssueImpl resolvedHigh = mock(IssueImpl.class);
        when(resolvedHigh.getResolvedByPosition()).thenReturn(mock(com.rreganjr.requel.annotation.Position.class));
        when(resolvedHigh.getSeverity()).thenReturn(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
        when(flagged.getAnnotations()).thenReturn(new java.util.LinkedHashSet<>(List.of(low, medium, resolvedHigh)));
        Step clean = stubStep(82L, "Member signs");
        when(clean.getAnnotations()).thenReturn(Collections.emptySet());
        when(scenario.getSteps()).thenReturn(List.of(flagged, clean));

        com.rreganjr.requel.service.api.dto.ScenarioDto dto = ProjectQueryController.toScenarioDetailDto(scenario);

        assertEquals(2, dto.steps().get(0).openIssues());
        assertEquals("MEDIUM", dto.steps().get(0).highestOpenSeverity());
        assertEquals(0, dto.steps().get(1).openIssues());
        assertNull(dto.steps().get(1).highestOpenSeverity());
    }

    /** #476: a plain step and the scenarios that use it. */
    @Test
    void getStepReturnsTheStepAndTheScenariosUsingIt() throws Exception {
        Scenario a = stubScenario(90L, "B scenario");
        Scenario b = stubScenario(91L, "A scenario");
        Step step = stubStep(92L, "Member signs");
        when(step.getUsingScenarios()).thenReturn(Set.of(a, b));
        when(a.getSteps()).thenReturn(List.of(step));
        when(b.getSteps()).thenReturn(List.of(step));
        when(project.getScenarios()).thenReturn(new java.util.LinkedHashSet<>(List.of(a, b)));

        mockMvc.perform(get("/api/projects/TestProject/steps/92"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Member signs"))
                .andExpect(jsonPath("$.scenarioType").value("Primary"))
                .andExpect(jsonPath("$.usedIn[0].name").value("A scenario"))
                .andExpect(jsonPath("$.usedIn[1].name").value("B scenario"));
    }

    /** #497: traceability is a project read: 404 for no such project, 403 without access. */
    @Test
    void traceabilityIs404ForAMissingProjectAnd403WithoutAccess() throws Exception {
        when(projectRepository.findProjectByName("Missing"))
                .thenThrow(NoSuchProjectException.forName("Missing"));
        mockMvc.perform(get("/api/projects/Missing/traceability"))
                .andExpect(status().isNotFound());

        when(stakeholder.matchesUser(user)).thenReturn(false);
        mockMvc.perform(get("/api/projects/TestProject/traceability"))
                .andExpect(status().isForbidden());
    }

    /** #504: search is a project read: 404 for no such project, 403 without access. */
    @Test
    void searchIs404ForAMissingProjectAnd403WithoutAccess() throws Exception {
        when(projectRepository.findProjectByName("Missing"))
                .thenThrow(NoSuchProjectException.forName("Missing"));
        mockMvc.perform(get("/api/projects/Missing/search").param("q", "login"))
                .andExpect(status().isNotFound());

        when(stakeholder.matchesUser(user)).thenReturn(false);
        mockMvc.perform(get("/api/projects/TestProject/search").param("q", "login"))
                .andExpect(status().isForbidden());
    }

    /** #476: a scenario id, an unknown id, and no access. */
    @Test
    void getStepIs404ForAScenarioOrAnUnknownIdAnd403WithoutAccess() throws Exception {
        Scenario parent = stubScenario(93L, "Parent");
        Scenario sub = stubScenario(94L, "Sub");
        when(parent.getSteps()).thenReturn(List.of(sub));
        when(sub.getSteps()).thenReturn(List.of());
        when(project.getScenarios()).thenReturn(new java.util.LinkedHashSet<>(List.of(parent, sub)));

        mockMvc.perform(get("/api/projects/TestProject/steps/94")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/projects/TestProject/steps/999")).andExpect(status().isNotFound());

        when(stakeholder.matchesUser(user)).thenReturn(false);
        mockMvc.perform(get("/api/projects/TestProject/steps/94")).andExpect(status().isForbidden());
    }

    /**
     * #483: the project's plain steps, once each though shared, by name, with how many scenarios
     * use them; a scenario used as a step isn't listed.
     */
    @Test
    void listStepsReturnsThePlainStepsOnceEachByNameWithTheirUse() throws Exception {
        Scenario a = stubScenario(95L, "First");
        Scenario b = stubScenario(96L, "Second");
        Step shared = stubStep(97L, "member signs in");
        Step own = stubStep(98L, "Download the receipt");
        when(shared.getUsingScenarios()).thenReturn(Set.of(a, b));
        when(own.getUsingScenarios()).thenReturn(Set.of(a));
        when(a.getSteps()).thenReturn(List.of(own, shared, b));
        when(b.getSteps()).thenReturn(List.of(shared));
        when(project.getScenarios()).thenReturn(new java.util.LinkedHashSet<>(List.of(a, b)));

        mockMvc.perform(get("/api/projects/TestProject/steps"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(98))
                .andExpect(jsonPath("$[0].name").value("Download the receipt"))
                .andExpect(jsonPath("$[0].scenarioType").value("Primary"))
                .andExpect(jsonPath("$[0].usedIn").value(1))
                .andExpect(jsonPath("$[1].name").value("member signs in"))
                .andExpect(jsonPath("$[1].usedIn").value(2));
    }

    /** #483: no access is 403. */
    @Test
    void listStepsIs403WithoutAccess() throws Exception {
        when(project.getScenarios()).thenReturn(new java.util.LinkedHashSet<>());
        when(stakeholder.matchesUser(user)).thenReturn(false);
        mockMvc.perform(get("/api/projects/TestProject/steps")).andExpect(status().isForbidden());
    }

    // -------------------------------------------------------------------------
    // Stories
    // -------------------------------------------------------------------------

    @Test
    void listStoriesReturnsSortedStories() throws Exception {
        Story s1 = stubStory(1L, "Z story");
        Story s2 = stubStory(2L, "A story");
        when(project.getStories()).thenReturn(Set.of(s1, s2));

        mockMvc.perform(get("/api/projects/TestProject/stories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("A story"))
                .andExpect(jsonPath("$[1].name").value("Z story"));
    }

    // -------------------------------------------------------------------------
    // Use Cases
    // -------------------------------------------------------------------------

    @Test
    void listUseCasesReturnsSortedUseCases() throws Exception {
        UseCase uc1 = stubUseCase(1L, "Z use case");
        UseCase uc2 = stubUseCase(2L, "A use case");
        when(project.getUseCases()).thenReturn(Set.of(uc1, uc2));

        mockMvc.perform(get("/api/projects/TestProject/use-cases"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("A use case"))
                .andExpect(jsonPath("$[1].name").value("Z use case"));
    }

    // -------------------------------------------------------------------------
    // Scenarios
    // -------------------------------------------------------------------------

    @Test
    void listScenariosReturnsSortedScenarios() throws Exception {
        Scenario sc1 = stubScenario(1L, "Z scenario");
        Scenario sc2 = stubScenario(2L, "A scenario");
        when(project.getScenarios()).thenReturn(Set.of(sc1, sc2));

        mockMvc.perform(get("/api/projects/TestProject/scenarios"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("A scenario"))
                .andExpect(jsonPath("$[1].name").value("Z scenario"));
    }

    // -------------------------------------------------------------------------
    // Stakeholders
    // -------------------------------------------------------------------------

    @Test
    void listStakeholdersReturnsStakeholderList() throws Exception {
        UserStakeholder s1 = stubUserStakeholder(1L, "Alice");

        when(project.getStakeholders()).thenReturn(Set.of(s1));

        mockMvc.perform(get("/api/projects/TestProject/stakeholders"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Alice"));
    }

    @Test
    void listAvailablePermissionsReturnsCatalog() throws Exception {
        StakeholderPermission permission = stubStakeholderPermission(Goal.class, StakeholderPermissionType.Edit);
        when(projectRepository.findAvailableStakeholderPermissions()).thenReturn(Set.of(permission));

        mockMvc.perform(get("/api/projects/stakeholder-permissions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].entityType").value("Goal"))
                .andExpect(jsonPath("$[0].permissionType").value("Edit"));
    }

    @Test
    void listGoalRelationTypesServesTheVocabularyInOrder() throws Exception {
        // Issue #257: the goal editor renders its picker and both relation lists from this.
        mockMvc.perform(get("/api/projects/goal-relation-types"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(7))
                .andExpect(jsonPath("$[0].value").value("Supports"))
                .andExpect(jsonPath("$[0].inverseLabel").value("Supported by"))
                .andExpect(jsonPath("$[0].symmetric").value(false))
                .andExpect(jsonPath("$[1].value").value("Conflicts"))
                .andExpect(jsonPath("$[1].symmetric").value(true))
                .andExpect(jsonPath("$[1].inverseLabel").value("Conflicts"))
                .andExpect(jsonPath("$[4].value").value("DependsOn"))
                .andExpect(jsonPath("$[4].label").value("Depends on"))
                .andExpect(jsonPath("$[4].inverseLabel").value("Required by"))
                .andExpect(jsonPath("$[6].value").value("Measures"))
                .andExpect(jsonPath("$[6].description").isNotEmpty());
    }

    @Test
    void getMyPermissionsReturnsStakeholderPermissions() throws Exception {
        ProjectUserRole role = mock(ProjectUserRole.class);
        StakeholderPermission permission = stubStakeholderPermission(Goal.class, StakeholderPermissionType.Edit);
        when(user.getRoleForType(ProjectUserRole.class)).thenReturn(role);
        when(role.canCreateProjects()).thenReturn(true);
        when(stakeholder.getStakeholderPermissions()).thenReturn(Set.of(permission));

        mockMvc.perform(get("/api/projects/TestProject/my-permissions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isStakeholder").value(true))
                .andExpect(jsonPath("$.canCreateProjects").value(true))
                .andExpect(jsonPath("$.permissions.Goal[0]").value("Edit"));
    }

    @Test
    void getProjectTreeReturnsGroupedNodes() throws Exception {
        UserStakeholder treeStakeholder = stubUserStakeholder(5L, "Zoe");
        Goal goal = stubGoal(10L, "Alpha goal");
        Story story = stubStory(20L, "Beta story");
        Actor actor = stubActor(30L, "Gamma actor");
        UseCase useCase = stubUseCase(40L, "Delta use case");
        GlossaryTerm term = stubGlossaryTerm(50L, "Epsilon term");
        ReportGenerator report = stubReportGenerator(60L, "Zeta report");

        when(project.getStakeholders()).thenReturn(Set.of(treeStakeholder));
        when(project.getGoals()).thenReturn(Set.of(goal));
        when(project.getStories()).thenReturn(Set.of(story));
        when(project.getActors()).thenReturn(Set.of(actor));
        when(project.getUseCases()).thenReturn(Set.of(useCase));
        when(project.getGlossaryTerms()).thenReturn(sortedSetOf(term));
        when(project.getReportGenerators()).thenReturn(Set.of(report));

        mockMvc.perform(get("/api/projects/TestProject/tree"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(7))
                .andExpect(jsonPath("$[0].name").value("Stakeholders"))
                .andExpect(jsonPath("$[0].children[0].name").value("Zoe"))
                .andExpect(jsonPath("$[5].name").value("Glossary"))
                .andExpect(jsonPath("$[5].children[0].name").value("Epsilon term"))
                .andExpect(jsonPath("$[6].children[0].name").value("Zeta report"));
    }

    @Test
    void exportProjectStreamsXmlAttachment() throws Exception {
        ExportProjectCommand command = mock(ExportProjectCommand.class);
        when(projectCommandFactory.newExportProjectCommand()).thenReturn(command);

        mockMvc.perform(get("/api/projects/TestProject/export"))
                .andExpect(status().isOk());

        verify(command).setProject(project);
        verify(command).setOutputStream(any());
        verify(commandHandler).execute(command);
    }

    @Test
    void getStakeholderReturnsDetailDto() throws Exception {
        UserStakeholder s1 = stubUserStakeholder(1L, "Alice");
        Goal goal = stubGoal(11L, "Tracked goal");
        when(s1.getGoals()).thenReturn(Set.of(goal));
        when(project.getStakeholders()).thenReturn(Set.of(s1));

        mockMvc.perform(get("/api/projects/TestProject/stakeholders/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Alice"))
                .andExpect(jsonPath("$.goals[0].name").value("Tracked goal"));
    }

    @Test
    void getStoryReturnsDetailDto() throws Exception {
        Story story = stubStory(7L, "My Story");
        Goal goal = stubGoal(70L, "Goal Ref");
        Actor actor = stubActor(71L, "Actor Ref");
        when(story.getGoals()).thenReturn(Set.of(goal));
        when(story.getActors()).thenReturn(Set.of(actor));
        when(project.getStories()).thenReturn(Set.of(story));

        mockMvc.perform(get("/api/projects/TestProject/stories/7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.goals[0].name").value("Goal Ref"))
                .andExpect(jsonPath("$.actors[0].name").value("Actor Ref"));
    }

    @Test
    void getScenarioReturnsDetailDto() throws Exception {
        Scenario scenario = stubScenario(8L, "Main Scenario");
        Step step = stubStep(80L, "First Step");
        Scenario nestedScenario = stubScenario(81L, "Nested Scenario");
        when(scenario.getType()).thenReturn(ScenarioType.Primary);
        when(scenario.getSteps()).thenReturn(List.of(step, nestedScenario));
        when(project.getScenarios()).thenReturn(Set.of(scenario));

        mockMvc.perform(get("/api/projects/TestProject/scenarios/8"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(8))
                .andExpect(jsonPath("$.steps.length()").value(2))
                .andExpect(jsonPath("$.steps[0].name").value("First Step"))
                .andExpect(jsonPath("$.steps[1].isScenario").value(true))
                .andExpect(jsonPath("$.steps[1].scenarioId").value(81));
    }

    @Test
    void getUseCaseReturnsDetailDto() throws Exception {
        UseCase useCase = stubUseCase(9L, "My Use Case");
        Goal goal = stubGoal(90L, "Goal A");
        Actor actor = stubActor(91L, "Actor A");
        Story story = stubStory(92L, "Story A");
        Scenario primaryScenario = stubScenario(93L, "Primary Scenario");
        Scenario alternateScenario = stubScenario(94L, "Alternate Scenario");
        Step step = stubStep(95L, "Primary Step");
        when(primaryScenario.getSteps()).thenReturn(List.of(step));
        when(useCase.getScenario()).thenReturn(primaryScenario);
        when(useCase.getGoals()).thenReturn(Set.of(goal));
        when(useCase.getActors()).thenReturn(Set.of(actor));
        when(useCase.getStories()).thenReturn(Set.of(story));
        when(useCase.getAdditionalScenarios()).thenReturn(Set.of(alternateScenario));
        when(project.getUseCases()).thenReturn(Set.of(useCase));

        mockMvc.perform(get("/api/projects/TestProject/use-cases/9"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(9))
                .andExpect(jsonPath("$.scenarioName").value("Primary Scenario"))
                .andExpect(jsonPath("$.scenarioStepCount").value(1))
                .andExpect(jsonPath("$.goals[0].name").value("Goal A"))
                .andExpect(jsonPath("$.additionalScenarios[0].name").value("Alternate Scenario"));
    }

    @Test
    void listTermsReturnsSortedTerms() throws Exception {
        GlossaryTerm term1 = stubGlossaryTerm(1L, "Zeta term");
        GlossaryTerm term2 = stubGlossaryTerm(2L, "Alpha term");
        when(project.getGlossaryTerms()).thenReturn(sortedSetOf(term1, term2));

        mockMvc.perform(get("/api/projects/TestProject/terms"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Alpha term"))
                .andExpect(jsonPath("$[1].name").value("Zeta term"));
    }

    @Test
    void getTermReturnsDetailDto() throws Exception {
        GlossaryTerm term = stubGlossaryTerm(12L, "Canonical");
        GlossaryTerm alternate = stubGlossaryTerm(13L, "Alternate");
        Story referer = stubStory(14L, "Referer Story");
        when(term.getAlternateTerms()).thenReturn(Set.of(alternate));
        when(term.getReferers()).thenReturn(Set.of(referer));
        when(project.getGlossaryTerms()).thenReturn(sortedSetOf(term));

        mockMvc.perform(get("/api/projects/TestProject/terms/12"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Canonical"))
                .andExpect(jsonPath("$.alternateTerms[0].name").value("Alternate"))
                .andExpect(jsonPath("$.referers[0].name").value("Referer Story"));
    }

    @Test
    void listReportsReturnsSortedSummaries() throws Exception {
        ReportGenerator report1 = stubReportGenerator(1L, "Zeta report");
        ReportGenerator report2 = stubReportGenerator(2L, "Alpha report");
        when(project.getReportGenerators()).thenReturn(Set.of(report1, report2));

        mockMvc.perform(get("/api/projects/TestProject/reports"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Alpha report"))
                .andExpect(jsonPath("$[1].name").value("Zeta report"));
    }

    @Test
    void getReportReturnsDetailDto() throws Exception {
        ReportGenerator report = stubReportGenerator(15L, "HTML Spec");
        when(report.getText()).thenReturn("<xsl:stylesheet/>");
        when(project.getReportGenerators()).thenReturn(Set.of(report));

        mockMvc.perform(get("/api/projects/TestProject/reports/15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("HTML Spec"))
                .andExpect(jsonPath("$.text").value("<xsl:stylesheet/>"));
    }

    @Test
    void runReportStreamsHtmlAttachment() throws Exception {
        ReportGenerator report = stubReportGenerator(16L, "HTML Spec");
        GenerateReportCommand command = mock(GenerateReportCommand.class);
        when(project.getReportGenerators()).thenReturn(Set.of(report));
        when(projectCommandFactory.newGenerateReportCommand()).thenReturn(command);

        mockMvc.perform(get("/api/projects/TestProject/reports/16/run"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/html;charset=UTF-8"))
                .andExpect(header().string("Content-Disposition",
                        "attachment; filename=\"HTML_Spec.html\""));

        verify(command).setReportGenerator(report);
        verify(command).setOutputStream(any());
        verify(commandHandler).execute(command);
    }

    /** #275: the generator's media type and extension name the download. */
    @Test
    void runReportUsesTheGeneratorsMediaType() throws Exception {
        ReportGenerator report = stubReportGenerator(17L, "Ticket (Markdown)");
        GenerateReportCommand command = mock(GenerateReportCommand.class);
        when(command.getMediaType()).thenReturn("text/markdown");
        when(command.getFileExtension()).thenReturn(".md");
        when(project.getReportGenerators()).thenReturn(Set.of(report));
        when(projectCommandFactory.newGenerateReportCommand()).thenReturn(command);

        mockMvc.perform(get("/api/projects/TestProject/reports/17/run"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/markdown;charset=UTF-8"))
                .andExpect(header().string("Content-Disposition",
                        "attachment; filename=\"Ticket__Markdown_.md\""));
    }

    /** #275: a failing generator is a 422 naming the cause, not an empty 200. */
    @Test
    void runReportFailureIsA422NamingTheCause() throws Exception {
        ReportGenerator report = stubReportGenerator(18L, "Broken");
        GenerateReportCommand command = mock(GenerateReportCommand.class);
        when(project.getReportGenerators()).thenReturn(Set.of(report));
        when(projectCommandFactory.newGenerateReportCommand()).thenReturn(command);
        when(commandHandler.execute(command)).thenThrow(
                new com.rreganjr.requel.project.exception.ReportGenerationException(
                        "Report \"Broken\" failed: no goal named 'Missing'"));

        mockMvc.perform(get("/api/projects/TestProject/reports/18/run"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error").value("REPORT_FAILED"))
                .andExpect(jsonPath("$.message").value(
                        "Report \"Broken\" failed: no goal named 'Missing'"));
    }

    @Test
    void getOpenIssuesReturnsUnresolvedIssues() throws Exception {
        Goal goal = stubGoal(21L, "Goal Entity");
        Story story = stubStory(22L, "Story Entity");
        doReturn(Goal.class).when(goal).getProjectOrDomainEntityInterface();
        doReturn(Story.class).when(story).getProjectOrDomainEntityInterface();
        Annotation goalIssue = new IssueImpl(project, "Goal issue", true, user);
        Annotation storyIssue = new IssueImpl(project, "Story issue", false, user);
        when(goal.getAnnotations()).thenReturn(Set.of(goalIssue));
        when(story.getAnnotations()).thenReturn(Set.of(storyIssue));
        when(project.getProjectEntities()).thenReturn(Set.of(goal, story));

        mockMvc.perform(get("/api/projects/TestProject/open-issues"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].entityType").value("Goal"))
                .andExpect(jsonPath("$[0].issueText").value("Goal issue"))
                .andExpect(jsonPath("$[1].entityType").value("Story"));
    }

    /** #270: stale and source on every open issue; severity first, then fresh before stale. */
    @Test
    void getOpenIssuesFlagsStaleIssuesAndListsThemAfterFreshOnesOfTheSameSeverity() throws Exception {
        Goal goal = stubGoal(21L, "Goal Entity");
        doReturn(Goal.class).when(goal).getProjectOrDomainEntityInterface();
        IssueImpl staleHigh = new IssueImpl(project, "Stale high", false, user);
        staleHigh.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
        staleHigh.setSource("ASSISTANT:requirements-review");
        IssueImpl freshHigh = new IssueImpl(project, "Z fresh high", false, user);
        freshHigh.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
        IssueImpl freshLow = new IssueImpl(project, "Fresh low", false, user);
        freshLow.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.LOW);
        when(goal.getAnnotations()).thenReturn(Set.of(staleHigh, freshHigh, freshLow));
        when(project.getProjectEntities()).thenReturn(Set.of(goal));
        ProjectQueryController controller = new ProjectQueryController(projectRepository,
                projectCommandFactory, commandHandler, currentUserResolver, entityManager,
                dictionaryRepository);
        controller.setAnnotationFreshness(annotatables ->
                (annotatable, annotation) -> annotation == staleHigh);
        MockMvc staleMvc = MockMvcBuilders.standaloneSetup(controller).build();

        staleMvc.perform(get("/api/projects/TestProject/open-issues"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].issueText").value("Z fresh high"))
                .andExpect(jsonPath("$[0].stale").value(false))
                .andExpect(jsonPath("$[0].source").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$[1].issueText").value("Stale high"))
                .andExpect(jsonPath("$[1].stale").value(true))
                .andExpect(jsonPath("$[1].source").value("ASSISTANT:requirements-review"))
                .andExpect(jsonPath("$[2].issueText").value("Fresh low"));
    }

    /** #338: a minimum severity lists that severity and above, still highest first. */
    @Test
    void getOpenIssuesWithAMinimumSeverityListsOnlyThatSeverityAndAbove() throws Exception {
        stubIssuesOfEverySeverity();

        mockMvc.perform(get("/api/projects/TestProject/open-issues").param("minSeverity", "medium"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].issueText").value("High issue"))
                .andExpect(jsonPath("$[1].issueText").value("Medium issue"));
        mockMvc.perform(get("/api/projects/TestProject/open-issues").param("minSeverity", "HIGH"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].issueText").value("High issue"));
    }

    /** #338: absent, blank and LOW all list every open issue. */
    @Test
    void getOpenIssuesWithoutAMinimumSeverityListsEveryIssue() throws Exception {
        stubIssuesOfEverySeverity();

        mockMvc.perform(get("/api/projects/TestProject/open-issues"))
                .andExpect(jsonPath("$.length()").value(3));
        mockMvc.perform(get("/api/projects/TestProject/open-issues").param("minSeverity", " "))
                .andExpect(jsonPath("$.length()").value(3));
        mockMvc.perform(get("/api/projects/TestProject/open-issues").param("minSeverity", "low"))
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[2].issueText").value("Low issue"));
    }

    /** #338: an unknown minimum severity is a 400 naming the parameter, not an empty list. */
    @Test
    void getOpenIssuesWithAnUnknownMinimumSeverityIsA400NamingIt() throws Exception {
        stubIssuesOfEverySeverity();
        MockMvc adviced = MockMvcBuilders.standaloneSetup(new ProjectQueryController(
                projectRepository, projectCommandFactory, commandHandler, currentUserResolver,
                entityManager, dictionaryRepository))
                .setControllerAdvice(new com.rreganjr.requel.service.config.ApiExceptionHandler())
                .build();

        adviced.perform(get("/api/projects/TestProject/open-issues").param("minSeverity", "urgent"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value(
                        "Unsupported minSeverity value: urgent; expected LOW, MEDIUM or HIGH"));
    }

    private void stubIssuesOfEverySeverity() {
        Goal goal = stubGoal(21L, "Goal Entity");
        doReturn(Goal.class).when(goal).getProjectOrDomainEntityInterface();
        IssueImpl low = new IssueImpl(project, "Low issue", false, user);
        low.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.LOW);
        IssueImpl medium = new IssueImpl(project, "Medium issue", false, user);
        medium.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.MEDIUM);
        IssueImpl high = new IssueImpl(project, "High issue", false, user);
        high.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
        when(goal.getAnnotations()).thenReturn(Set.of(low, medium, high));
        when(project.getProjectEntities()).thenReturn(Set.of(goal));
    }

    // -------------------------------------------------------------------------
    // Stub helpers
    // -------------------------------------------------------------------------

    private Project stubProject(String name, Long id) {
        Project p = mock(Project.class);
        when(p.getId()).thenReturn(id);
        when(p.getVersion()).thenReturn(0);
        when(p.getName()).thenReturn(name);
        when(p.getText()).thenReturn(null);
        when(p.getOrganization()).thenReturn(null);
        when(p.getCreatedBy()).thenReturn(null);
        when(p.getStatus()).thenReturn("active");
        when(p.getStakeholders()).thenReturn(Collections.emptySet());
        when(p.getGoals()).thenReturn(Collections.emptySet());
        when(p.getStories()).thenReturn(Collections.emptySet());
        when(p.getActors()).thenReturn(Collections.emptySet());
        when(p.getUseCases()).thenReturn(Collections.emptySet());
        when(p.getScenarios()).thenReturn(Collections.emptySet());
        when(p.getGlossaryTerms()).thenReturn(Collections.emptySortedSet());
        when(p.getReportGenerators()).thenReturn(Collections.emptySet());
        return p;
    }

    private ProjectDictionaryWord stubDictionaryWord(Long id, String lemma) {
        ProjectDictionaryWord w = mock(ProjectDictionaryWord.class);
        when(w.getId()).thenReturn(id);
        when(w.getLemma()).thenReturn(lemma);
        return w;
    }

    private Goal stubGoal(Long id, String name) {
        Goal g = mock(Goal.class);
        when(g.getId()).thenReturn(id);
        when(g.getVersion()).thenReturn(0);
        when(g.getName()).thenReturn(name);
        when(g.getText()).thenReturn(null);
        when(g.getCreatedBy()).thenReturn(null);
        doReturn(Goal.class).when(g).getProjectOrDomainEntityInterface();
        return g;
    }

    private Actor stubActor(Long id, String name) {
        Actor a = mock(Actor.class);
        when(a.getId()).thenReturn(id);
        when(a.getVersion()).thenReturn(0);
        when(a.getName()).thenReturn(name);
        when(a.getText()).thenReturn(null);
        when(a.getCreatedBy()).thenReturn(null);
        doReturn(Actor.class).when(a).getProjectOrDomainEntityInterface();
        return a;
    }

    private Story stubStory(Long id, String name) {
        Story s = mock(Story.class);
        when(s.getId()).thenReturn(id);
        when(s.getVersion()).thenReturn(0);
        when(s.getName()).thenReturn(name);
        when(s.getText()).thenReturn(null);
        when(s.getCreatedBy()).thenReturn(null);
        when(s.getStoryType()).thenReturn(StoryType.Success);
        when(s.getPrimaryActor()).thenReturn(null);
        doReturn(Story.class).when(s).getProjectOrDomainEntityInterface();
        return s;
    }

    private UseCase stubUseCase(Long id, String name) {
        UseCase uc = mock(UseCase.class);
        when(uc.getId()).thenReturn(id);
        when(uc.getVersion()).thenReturn(0);
        when(uc.getName()).thenReturn(name);
        when(uc.getText()).thenReturn(null);
        when(uc.getCreatedBy()).thenReturn(null);
        when(uc.getPrimaryActor()).thenReturn(null);
        when(uc.getScenario()).thenReturn(null);
        doReturn(UseCase.class).when(uc).getProjectOrDomainEntityInterface();
        return uc;
    }

    private Scenario stubScenario(Long id, String name) {
        Scenario sc = mock(Scenario.class);
        when(sc.getId()).thenReturn(id);
        when(sc.getVersion()).thenReturn(0);
        when(sc.getName()).thenReturn(name);
        when(sc.getText()).thenReturn(null);
        when(sc.getCreatedBy()).thenReturn(null);
        when(sc.getType()).thenReturn(null);
        doReturn(Scenario.class).when(sc).getProjectOrDomainEntityInterface();
        return sc;
    }

    private Step stubStep(Long id, String name) {
        Step step = mock(Step.class);
        when(step.getId()).thenReturn(id);
        when(step.getVersion()).thenReturn(0);
        when(step.getName()).thenReturn(name);
        when(step.getText()).thenReturn(null);
        when(step.getType()).thenReturn(ScenarioType.Primary);
        doReturn(Step.class).when(step).getProjectOrDomainEntityInterface();
        return step;
    }

    private UserStakeholder stubUserStakeholder(Long id, String name) {
        UserStakeholder s1 = mock(UserStakeholder.class);
        when(s1.getId()).thenReturn(id);
        when(s1.getVersion()).thenReturn(0);
        when(s1.getDisplayName()).thenReturn(name);
        when(s1.getDisplayUsername()).thenReturn(name.toLowerCase());
        when(s1.getDisplayEmailAddress()).thenReturn(name.toLowerCase() + "@example.com");
        when(s1.getDisplayPhoneNumber()).thenReturn("");
        when(s1.isUserStakeholder()).thenReturn(true);
        when(s1.matchesUser(user)).thenReturn(true);
        when(s1.getStakeholderPermissions()).thenReturn(Collections.emptySet());
        when(s1.getGoals()).thenReturn(Collections.emptySet());
        return s1;
    }

    private GlossaryTerm stubGlossaryTerm(Long id, String name) {
        GlossaryTerm term = mock(GlossaryTerm.class);
        when(term.getId()).thenReturn(id);
        when(term.getVersion()).thenReturn(0);
        when(term.getName()).thenReturn(name);
        when(term.getText()).thenReturn("definition for " + name);
        when(term.getCreatedBy()).thenReturn(null);
        when(term.getCanonicalTerm()).thenReturn(null);
        when(term.getAlternateTerms()).thenReturn(Collections.emptySet());
        when(term.getReferers()).thenReturn(Collections.emptySet());
        doReturn(GlossaryTerm.class).when(term).getProjectOrDomainEntityInterface();
        return term;
    }

    private ReportGenerator stubReportGenerator(Long id, String name) {
        ReportGenerator report = mock(ReportGenerator.class);
        when(report.getId()).thenReturn(id);
        when(report.getVersion()).thenReturn(0);
        when(report.getName()).thenReturn(name);
        when(report.getText()).thenReturn("<xsl:stylesheet/>");
        when(report.getCreatedBy()).thenReturn(null);
        doReturn(ReportGenerator.class).when(report).getProjectOrDomainEntityInterface();
        return report;
    }

    private StakeholderPermission stubStakeholderPermission(Class<?> entityType,
            StakeholderPermissionType permissionType) {
        StakeholderPermission permission = mock(StakeholderPermission.class);
        doReturn(entityType).when(permission).getEntityType();
        when(permission.getPermissionType()).thenReturn(permissionType);
        when(permission.getPermissionKey()).thenReturn(entityType.getSimpleName() + ":" + permissionType.name());
        return permission;
    }

    @SafeVarargs
    private final <T> SortedSet<T> sortedSetOf(T... values) {
        SortedSet<T> result = new TreeSet<>((left, right) -> {
            if (left == right) {
                return 0;
            }
            return Integer.compare(System.identityHashCode(left), System.identityHashCode(right));
        });
        result.addAll(List.of(values));
        return result;
    }

    // -------------------------------------------------------------------------
    // stakeholder-candidates (#390)
    // -------------------------------------------------------------------------

    private MockMvc candidatesMvc(com.rreganjr.requel.user.UserRepository userRepository) {
        ProjectQueryController controller = new ProjectQueryController(projectRepository,
                projectCommandFactory, commandHandler, currentUserResolver, entityManager,
                dictionaryRepository);
        controller.setUserRepository(userRepository);
        return MockMvcBuilders.standaloneSetup(controller).build();
    }

    private User candidateUser(String username, boolean projectUser, boolean assistant) {
        User u = mock(User.class);
        when(u.getUsername()).thenReturn(username);
        when(u.getName()).thenReturn("Name of " + username);
        when(u.getEmailAddress()).thenReturn(username + "@example.invalid");
        when(u.hasRole(ProjectUserRole.class)).thenReturn(projectUser);
        when(u.hasRole(com.rreganjr.requel.user.impl.AssistantUserRole.class)).thenReturn(assistant);
        return u;
    }

    @Test
    void stakeholderCandidates_listsProjectUsersNotYetStakeholders_withoutEmail() throws Exception {
        when(stakeholder.hasPermission(com.rreganjr.requel.project.Stakeholder.class,
                com.rreganjr.requel.project.StakeholderPermissionType.Edit)).thenReturn(true);
        when(user.getUsername()).thenReturn("me");
        when(stakeholder.getUser()).thenReturn(user);

        com.rreganjr.requel.user.UserRepository users = mock(com.rreganjr.requel.user.UserRepository.class);
        List<User> all = List.of(
                user,                                       // already a stakeholder
                candidateUser("carol", true, false),
                candidateUser("alice", true, false),
                candidateUser("bot", true, true),           // assistant identity
                candidateUser(User.ASSISTANT_USERNAME, true, false),
                candidateUser("dave", false, false));       // no ProjectUserRole
        com.rreganjr.requel.user.UserSet userSet = mock(com.rreganjr.requel.user.UserSet.class);
        when(userSet.stream()).thenReturn(all.stream());
        when(users.findUsers()).thenReturn(userSet);

        candidatesMvc(users).perform(get("/api/projects/TestProject/stakeholder-candidates"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].username").value("alice"))
                .andExpect(jsonPath("$[0].name").value("Name of alice"))
                .andExpect(jsonPath("$[1].username").value("carol"))
                .andExpect(jsonPath("$[0].emailAddress").doesNotExist());
    }

    @Test
    void stakeholderCandidates_withoutStakeholderEdit_is403() throws Exception {
        when(stakeholder.hasPermission(com.rreganjr.requel.project.Stakeholder.class,
                com.rreganjr.requel.project.StakeholderPermissionType.Edit)).thenReturn(false);
        candidatesMvc(mock(com.rreganjr.requel.user.UserRepository.class))
                .perform(get("/api/projects/TestProject/stakeholder-candidates"))
                .andExpect(status().isForbidden());
    }

    @Test
    void stakeholderCandidates_unknownProject_is404() throws Exception {
        when(projectRepository.findProjectByName("Nope")).thenThrow(NoSuchProjectException.forName("Nope"));
        candidatesMvc(mock(com.rreganjr.requel.user.UserRepository.class))
                .perform(get("/api/projects/Nope/stakeholder-candidates"))
                .andExpect(status().isNotFound());
    }
}
