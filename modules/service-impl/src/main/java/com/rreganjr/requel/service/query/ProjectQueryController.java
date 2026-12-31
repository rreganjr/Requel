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
package com.rreganjr.requel.service.query;

import com.rreganjr.nlp.dictionary.DictionaryRepository;
import com.rreganjr.requel.service.api.dto.DictionaryWordDto;
import com.rreganjr.requel.service.api.dto.StakeholderCandidateDto;
import com.rreganjr.requel.service.api.dto.TraceGapDto;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorUse;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.TermTextMatcher;
import com.rreganjr.requel.project.TextEntity;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.requel.project.impl.ReportParameters;
import com.rreganjr.requel.project.command.GenerateReportCommand;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.EntityKeys;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.GoalContainer;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.GoalRelationType;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.StakeholderPermission;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryContainer;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.project.exception.ReportGenerationException;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.service.api.dto.ActorDto;
import com.rreganjr.requel.service.api.dto.ActorUseDto;
import com.rreganjr.requel.service.api.dto.ScenarioDto;
import com.rreganjr.requel.service.api.dto.ScenarioUseDto;
import com.rreganjr.requel.service.api.dto.StepDetailDto;
import com.rreganjr.requel.service.api.dto.StepSummaryDto;
import com.rreganjr.requel.service.api.dto.UseCaseReadingDto;
import com.rreganjr.requel.project.StepNames;
import com.rreganjr.requel.service.api.dto.StepDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.annotation.impl.IssueImpl;
import com.rreganjr.requel.annotation.spi.AnnotationFreshness;
import com.rreganjr.requel.service.audit.ProjectActivity;
import com.rreganjr.requel.service.command.AnnotationCommandRegistrar;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.SynonymUseDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.ReportGeneratorDto;
import com.rreganjr.requel.service.api.dto.ReportOutputDto;
import com.rreganjr.requel.service.api.dto.GoalDto;
import com.rreganjr.requel.service.api.dto.ReviewDto;
import com.rreganjr.requel.service.api.dto.ReviewSummaryDto;
import com.rreganjr.requel.service.api.dto.GoalRelationDto;
import com.rreganjr.requel.service.api.dto.GoalRelationTypeDto;
import com.rreganjr.requel.service.api.dto.NonUserStakeholderDetails;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.UseCaseDto;
import com.rreganjr.requel.service.api.dto.ProjectPermissionsDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import com.rreganjr.requel.service.api.dto.StakeholderDto;
import com.rreganjr.requel.service.api.dto.StakeholderPermissionDto;
import com.rreganjr.requel.service.api.dto.StakeholderPermissionRulesDto;
import com.rreganjr.requel.project.StakeholderPermissionRules;
import com.rreganjr.requel.service.api.dto.StoryDto;
import com.rreganjr.requel.service.api.dto.UserStakeholderDetails;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.AssistantUserRole;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

import jakarta.persistence.EntityManager;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Read endpoints for project users.
 */
@RestController
@RequestMapping("/api/projects")
public class ProjectQueryController {

    private static final Logger log = LoggerFactory.getLogger(ProjectQueryController.class);

    private final ProjectRepository projectRepository;
    private final ProjectCommandFactory projectCommandFactory;
    private final CommandHandler commandHandler;
    private final CurrentUserResolver currentUserResolver;
    private final EntityManager entityManager;
    private final DictionaryRepository dictionaryRepository;

    private com.rreganjr.requel.project.IgnoredFindingStore ignoredFindingStore;

    /** Issue #320: setter-injected so the constructor used by the standalone MockMvc test is unchanged. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setIgnoredFindingStore(com.rreganjr.requel.project.IgnoredFindingStore store) {
        this.ignoredFindingStore = store;
    }

    private com.rreganjr.requel.project.ProjectAssistantSettingsStore assistantSettingsStore;
    private com.rreganjr.requel.project.SwitchableAssistantCatalog assistantCatalog;

    /** Issue #268: setter-injected, as the ignored-finding store is. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setAssistantSettingsStore(
            com.rreganjr.requel.project.ProjectAssistantSettingsStore store) {
        this.assistantSettingsStore = store;
    }

    /** Issue #268: the assistants a project can switch; the assistant registry. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setAssistantCatalog(com.rreganjr.requel.project.SwitchableAssistantCatalog catalog) {
        this.assistantCatalog = catalog;
    }

    public ProjectQueryController(ProjectRepository projectRepository,
                                  ProjectCommandFactory projectCommandFactory,
                                  CommandHandler commandHandler,
                                  CurrentUserResolver currentUserResolver,
                                  EntityManager entityManager,
                                  DictionaryRepository dictionaryRepository) {
        this.projectRepository = projectRepository;
        this.projectCommandFactory = projectCommandFactory;
        this.commandHandler = commandHandler;
        this.currentUserResolver = currentUserResolver;
        this.entityManager = entityManager;
        this.dictionaryRepository = dictionaryRepository;
    }

    /** #270: which issues may no longer apply; none are, without the assistant module. */
    private AnnotationFreshness annotationFreshness = AnnotationFreshness.NONE;

    /** #390: the user list behind {@code /stakeholder-candidates}. */
    private UserRepository userRepository;

    /** #504: the project search. */
    private ProjectSearchService projectSearchService;

    @Autowired
    public void setProjectSearchService(ProjectSearchService projectSearchService) {
        this.projectSearchService = projectSearchService;
    }

    /** #497: the goal matrix and the gaps. */
    private TraceabilityService traceabilityService;

    @Autowired
    public void setTraceabilityService(TraceabilityService traceabilityService) {
        this.traceabilityService = traceabilityService;
    }

    /** #575: UML from the use cases. */
    private com.rreganjr.requel.service.query.diagram.UmlDiagramService umlDiagramService;

    @Autowired
    public void setUmlDiagramService(
            com.rreganjr.requel.service.query.diagram.UmlDiagramService umlDiagramService) {
        this.umlDiagramService = umlDiagramService;
    }

    /** #585: C4 views of the solution model. */
    private com.rreganjr.requel.service.query.diagram.C4DiagramService c4DiagramService;

    @Autowired
    public void setC4DiagramService(
            com.rreganjr.requel.service.query.diagram.C4DiagramService c4DiagramService) {
        this.c4DiagramService = c4DiagramService;
    }

    @Autowired
    public void setUserRepository(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /** #678: when each project last changed. */
    private ProjectActivity projectActivity;

    @Autowired
    public void setProjectActivity(ProjectActivity projectActivity) {
        this.projectActivity = projectActivity;
    }

    /** #516: the project's domains read. */
    private com.rreganjr.requel.service.domain.DomainQueryService domainQueryService;

    @Autowired(required = false)
    public void setDomainQueryService(com.rreganjr.requel.service.domain.DomainQueryService domainQueryService) {
        this.domainQueryService = domainQueryService;
    }

    @Autowired(required = false)
    public void setAnnotationFreshness(AnnotationFreshness annotationFreshness) {
        this.annotationFreshness = annotationFreshness != null ? annotationFreshness
                : AnnotationFreshness.NONE;
    }

    /**
     * GET /api/projects — list projects visible to the current user.
     * Admins see all projects; regular users see their active projects.
     */
    @GetMapping
    public List<ProjectDto> listProjects() {
        User user = currentUserResolver.resolve();
        Collection<? extends Project> projects;
        if (user.hasRole(SystemAdminUserRole.class)) {
            projects = findAllProjects();
        } else if (user.hasRole(ProjectUserRole.class)) {
            // #323: activeProjects is lazy; query it rather than relying on open-in-view.
            projects = projectRepository.findActiveProjects(user);
        } else {
            projects = Collections.emptySet();
        }
        Map<Long, Date> lastActivity = projectActivity.lastActivityOf(projects);
        return projects.stream()
                .map(p -> toDto(p, user, false, lastActivity.get(p.getId())))
                .sorted(Comparator.comparing(ProjectDto::name))
                .toList();
    }

    /**
     * GET /api/projects/stakeholder-permissions — catalog of all available stakeholder permissions.
     * Returns the full permission matrix (entity type × permission type) so the
     * stakeholder editor can render checkboxes.
     * NOTE: This must be declared before /{name} to avoid the path variable matching "stakeholder-permissions".
     */
    @GetMapping("/stakeholder-permissions")
    public List<StakeholderPermissionDto> listAvailablePermissions() {
        return projectRepository.findAvailableStakeholderPermissions().stream()
                .map(p -> new StakeholderPermissionDto(
                        p.getPermissionKey(),
                        p.getEntityType().getSimpleName(),
                        p.getPermissionType().name()))
                .toList();
    }

    /**
     * GET /api/projects/stakeholder-permission-rules — issue #75: the permissions each permission
     * implies, the owned deletes it covers, and the Grant that governs it, so the stakeholder page
     * can disable, flag and explain. The same for every project, so no project access check.
     * Declared before /{name} like /stakeholder-permissions.
     */
    @GetMapping("/stakeholder-permission-rules")
    public StakeholderPermissionRulesDto getStakeholderPermissionRules() {
        java.util.List<String> catalog = projectRepository.findAvailableStakeholderPermissions()
                .stream().map(p -> p.getPermissionKey()).toList();
        java.util.Map<String, String> grantKeys = new java.util.LinkedHashMap<>();
        for (String key : catalog) {
            grantKeys.put(key, StakeholderPermissionRules.grantKeyFor(key, catalog));
        }
        return new StakeholderPermissionRulesDto(
                StakeholderPermissionRules.IMPLIED.stream()
                        .map(r -> new StakeholderPermissionRulesDto.Implied(r.granted(),
                                r.implied(), r.reason()))
                        .toList(),
                StakeholderPermissionRules.OWNED_DELETES.stream()
                        .map(r -> new StakeholderPermissionRulesDto.OwnedDelete(r.granted(),
                                r.flagged(), r.note()))
                        .toList(),
                grantKeys);
    }

    /**
     * GET /api/projects/goal-relation-types — the goal relation vocabulary, in declaration order,
     * so the goal editor renders the picker and both relation lists from the server instead of
     * keeping its own copy (issue #257). The same for every project, so no project access check.
     * Declared before /{name} like /stakeholder-permissions.
     */
    @GetMapping("/goal-relation-types")
    public List<GoalRelationTypeDto> listGoalRelationTypes() {
        return Arrays.stream(GoalRelationType.values())
                .map(t -> new GoalRelationTypeDto(t.name(), t.getLabel(), t.getDescription(),
                        t.isSymmetric(), t.getInverseLabel()))
                .toList();
    }

    /**
     * GET /api/projects/{name} — single project by name.
     */
    @GetMapping("/{name}")
    public ResponseEntity<ProjectDto> getProject(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            User user = requireProjectAccess(project);
            return ResponseEntity.ok(toDto(project, user));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/my-permissions — stakeholder permissions for the current user.
     */
    @GetMapping("/{name}/my-permissions")
    public ResponseEntity<ProjectPermissionsDto> getMyPermissions(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            User user = requireProjectAccess(project);

            boolean canCreate = user.hasRole(ProjectUserRole.class)
                    && user.getRoleForType(ProjectUserRole.class).canCreateProjects();

            // Find the current user's stakeholder in this project
            UserStakeholder stakeholder = findUserStakeholder(project, user);
            if (stakeholder == null) {
                // Not a stakeholder: no permissions at all, except that an administrator may
                // still delete the project (#256). isStakeholder stays false - this grants the
                // one affordance, not membership.
                Map<String, Set<String>> adminOnly = new HashMap<>();
                addAdminProjectDelete(adminOnly, user);
                return ResponseEntity.ok(new ProjectPermissionsDto(false, canCreate, adminOnly));
            }

            // Build permission map: entitySimpleName -> set of permission type names
            Map<String, Set<String>> permMap = new HashMap<>();
            for (StakeholderPermission perm : stakeholder.getStakeholderPermissions()) {
                String entityName = perm.getEntityType().getSimpleName();
                permMap.computeIfAbsent(entityName, k -> new HashSet<>())
                        .add(perm.getPermissionType().name());
            }
            addAdminProjectDelete(permMap, user);

            return ResponseEntity.ok(new ProjectPermissionsDto(true, canCreate, permMap));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/tree — project content tree for sidebar navigation.
     */
    @GetMapping("/{name}/tree")
    public ResponseEntity<List<ProjectTreeNodeDto>> getProjectTree(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<ProjectTreeNodeDto> tree = new ArrayList<>();

            tree.add(treeGroup("Stakeholders", project.getStakeholders(), s -> s.getDisplayName()));
            tree.add(treeGroup("Goals", project.getGoals(), Goal::getName));
            tree.add(treeGroup("Stories", project.getStories(), Story::getName));
            tree.add(treeGroup("Actors", project.getActors(), Actor::getName));
            tree.add(treeGroup("Use Cases", project.getUseCases(), UseCase::getName));
            tree.add(treeGroup("Glossary", project.getGlossaryTerms(), GlossaryTerm::getName));
            tree.add(treeGroup("Reports", project.getReportGenerators(), ReportGenerator::getName));

            return ResponseEntity.ok(tree);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/export — download project as XML.
     */
    @GetMapping("/{name}/export")
    public void exportProject(@PathVariable String name, HttpServletResponse response) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            response.setContentType("application/xml");
            response.setHeader("Content-Disposition",
                    "attachment; filename=\"" + project.getName().replaceAll("[^a-zA-Z0-9._-]", "_") + ".xml\"");

            ExportProjectCommand cmd = projectCommandFactory.newExportProjectCommand();
            cmd.setProject(project);
            cmd.setOutputStream(response.getOutputStream());
            commandHandler.execute(cmd);
        } catch (NoSuchProjectException e) {
            response.setStatus(HttpServletResponse.SC_NOT_FOUND);
        } catch (AuthorizationException e) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        } catch (Exception e) {
            log.error("Could not export project '{}': {}", name, e.getMessage(), e);
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * GET /api/projects/{name}/domains — the domains added to the project (#516), each with the
     * version the project has and the version the server has loaded (null when it hasn't the
     * domain, e.g. a project imported from another server).
     */
    @GetMapping("/{name}/domains")
    public ResponseEntity<?> listProjectDomains(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(domainQueryService == null ? List.of()
                    : domainQueryService.projectDomains(project));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/stakeholders — list all stakeholders for a project, each with how
     * many goals it is linked to (#631).
     */
    @GetMapping("/{name}/stakeholders")
    public ResponseEntity<?> listStakeholders(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            Map<Long, Integer> goalCounts = projectRepository.countGoalsByStakeholder(project);
            List<StakeholderDto> dtos = project.getStakeholders().stream()
                    .map(s -> toStakeholderDto(s, null, goalCounts.getOrDefault(s.getId(), 0)))
                    .sorted(Comparator.comparing(StakeholderDto::name))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/stakeholder-candidates — users who could be added as user
     * stakeholders (#390): project users who aren't stakeholders yet, minus assistant identities.
     *
     * <p>
     * Gated like {@code EditUserStakeholder} ({@code Stakeholder[Edit]} on the project), so a
     * non-admin who manages stakeholders can pick a user; {@code /api/users} stays admin-only.
     * Returns username and name only.
     */
    @GetMapping("/{name}/stakeholder-candidates")
    public ResponseEntity<List<StakeholderCandidateDto>> listStakeholderCandidates(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            User user = requireProjectAccess(project);
            UserStakeholder caller = findUserStakeholder(project, user);
            if (caller == null || !caller.hasPermission(Stakeholder.class, StakeholderPermissionType.Edit)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
            }
            Set<String> taken = new HashSet<>();
            for (Stakeholder s : project.getStakeholders()) {
                if (s instanceof UserStakeholder us && us.getUser() != null) {
                    taken.add(us.getUser().getUsername());
                }
            }
            List<StakeholderCandidateDto> candidates = userRepository.findUsers().stream()
                    .filter(u -> u.hasRole(ProjectUserRole.class))
                    .filter(u -> !u.hasRole(AssistantUserRole.class)
                            && !User.ASSISTANT_USERNAME.equals(u.getUsername()))
                    .filter(u -> !taken.contains(u.getUsername()))
                    .map(u -> new StakeholderCandidateDto(u.getUsername(), u.getName()))
                    .sorted(Comparator.comparing(StakeholderCandidateDto::username))
                    .toList();
            return ResponseEntity.ok(candidates);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/stakeholders/{id} — single stakeholder detail.
     */
    @GetMapping("/{name}/stakeholders/{stakeholderId}")
    public ResponseEntity<?> getStakeholder(@PathVariable String name, @PathVariable String stakeholderId) {
        return readItem(name, stakeholderId, "Stakeholder", Project::getStakeholders,
                ProjectQueryController::toStakeholderDetailDto);
    }

    // ── Goals ──────────────────────────────────────────────────────────

    /**
     * GET /api/projects/{name}/goals — list all goals (summary, no relations/referers).
     */
    @GetMapping("/{name}/goals")
    public ResponseEntity<?> listGoals(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<GoalDto> dtos = project.getGoals().stream()
                    .map(ProjectQueryController::toGoalSummaryDto)
                    .sorted(Comparator.comparing(GoalDto::name))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/goals/{goalId} — single goal with relations and referencedBy.
     */
    @GetMapping("/{name}/goals/{goalId}")
    public ResponseEntity<?> getGoal(@PathVariable String name, @PathVariable String goalId) {
        return readItem(name, goalId, "Goal", Project::getGoals,
                ProjectQueryController::toGoalDetailDto);
    }

    // ── Stories ────────────────────────────────────────────────────────

    /**
     * GET /api/projects/{name}/stories — list all stories (summary).
     */
    @GetMapping("/{name}/stories")
    public ResponseEntity<?> listStories(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<StoryDto> dtos = project.getStories().stream()
                    .map(ProjectQueryController::toStorySummaryDto)
                    .sorted(Comparator.comparing(StoryDto::name))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/stories/{storyId} — single story with goals and actors.
     */
    @GetMapping("/{name}/stories/{storyId}")
    public ResponseEntity<?> getStory(@PathVariable String name, @PathVariable String storyId) {
        return readItem(name, storyId, "Story", Project::getStories,
                ProjectQueryController::toStoryDetailDto);
    }

    // ── Actors ─────────────────────────────────────────────────────────

    // ── #583 Relationships ──────────────────────────────────────────────

    /** GET /api/projects/{name}/relationships — every relationship, by from name then to name. */
    @GetMapping("/{name}/relationships")
    public ResponseEntity<?> listModelRelationships(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(project.getModelRelationships().stream()
                    .sorted(com.rreganjr.requel.project.ModelRelationship.BY_ENDS)
                    .map(r -> toModelRelationshipDto(r, false))
                    .toList());
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /** GET /api/projects/{name}/relationships/{id} — one relationship, with its blocking issues. */
    @GetMapping("/{name}/relationships/{relationshipId}")
    public ResponseEntity<?> getModelRelationship(@PathVariable String name, @PathVariable String relationshipId) {
        return readItem(name, relationshipId, "ModelRelationship", Project::getModelRelationships,
                r -> toModelRelationshipDto(r, true));
    }

    // ── #582 Solution elements ──────────────────────────────────────────

    /**
     * GET /api/projects/{name}/solution-elements — every element, in tree order: each system,
     * then its descendants depth first, each level by name.
     */
    @GetMapping("/{name}/solution-elements")
    public ResponseEntity<?> listSolutionElements(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(com.rreganjr.requel.project.SolutionElements
                    .inTreeOrder(project.getSolutionElements()).stream()
                    .map(e -> toSolutionElementDto(e, false))
                    .toList());
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /** GET /api/projects/{name}/solution-elements/{id} — one element, with its blocking issues. */
    @GetMapping("/{name}/solution-elements/{elementId}")
    public ResponseEntity<?> getSolutionElement(@PathVariable String name, @PathVariable String elementId) {
        return readItem(name, elementId, "SolutionElement", Project::getSolutionElements,
                e -> toSolutionElementDto(e, true));
    }

    /**
     * GET /api/projects/{name}/actors — list all actors (summary), each with how many use cases and
     * stories it is in (#630).
     */
    @GetMapping("/{name}/actors")
    public ResponseEntity<?> listActors(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            Map<Long, List<ActorUse>> uses = projectRepository.findActorUses(project, null).stream()
                    .collect(Collectors.groupingBy(ActorUse::actorId));
            List<ActorDto> dtos = project.getActors().stream()
                    .map(a -> toActorSummaryDto(a, uses.getOrDefault(a.getId(), List.of())))
                    .sorted(Comparator.comparing(ActorDto::name))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/actors/{actorId} — single actor with goals, and its role in each use
     * case and story it is in (#630).
     */
    @GetMapping("/{name}/actors/{actorId}")
    public ResponseEntity<?> getActor(@PathVariable String name, @PathVariable String actorId) {
        return readItem(name, actorId, "Actor", Project::getActors,
                a -> toActorDetailDto(a, projectRepository.findActorUses(a.getProjectOrDomain(), a)));
    }

    /**
     * GET /api/projects/{name}/scenarios — list of scenarios (no steps).
     */
    @GetMapping("/{name}/scenarios")
    public ResponseEntity<?> listScenarios(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<ScenarioDto> dtos = project.getScenarios().stream()
                    .map(ProjectQueryController::toScenarioSummaryDto)
                    .sorted(Comparator.comparing(ScenarioDto::name))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/scenarios/{scenarioId} — single scenario with step list.
     */
    @GetMapping("/{name}/scenarios/{scenarioId}")
    public ResponseEntity<?> getScenario(@PathVariable String name, @PathVariable String scenarioId) {
        return readItem(name, scenarioId, "Scenario", Project::getScenarios,
                ProjectQueryController::toScenarioDetailDto);
    }

    /**
     * GET /api/projects/{name}/steps — the project's plain steps, by name, with how many scenarios
     * use each and their names (#483, #628). Add step in the scenario editor offers them, so that an
     * existing step is reused. Scenarios used as steps aren't listed: they have their own list.
     */
    @GetMapping("/{name}/steps")
    public ResponseEntity<?> listSteps(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            Map<Long, StepSummaryDto> steps = new HashMap<>();
            for (Scenario scenario : project.getScenarios()) {
                for (Step step : scenario.getSteps()) {
                    if (!Scenario.class.equals(step.getProjectOrDomainEntityInterface())) {
                        steps.computeIfAbsent(step.getId(), id -> toStepSummaryDto(step));
                    }
                }
            }
            return ResponseEntity.ok(steps.values().stream()
                    .sorted(Comparator.comparing(StepSummaryDto::name, String.CASE_INSENSITIVE_ORDER))
                    .toList());
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /** #468: the step's actor role, or null when its wording names the actor. */
    public static String actorRoleOf(Step step) {
        return step.getActorRole() != null ? step.getActorRole().name() : null;
    }

    /** #468: the id of the actor a NAMED step names, or null. */
    public static Long actorIdOf(Step step) {
        return step.getActor() != null ? step.getActor().getId() : null;
    }

    /** #468: the name of the actor a NAMED step names, or null. */
    public static String actorNameOf(Step step) {
        return step.getActor() != null ? step.getActor().getName() : null;
    }

    /** #468: how a step reads in each of the use cases given. */
    static List<UseCaseReadingDto> readsIn(Step step, List<UseCase> useCases) {
        return useCases.stream()
                .map(uc -> new UseCaseReadingDto(uc.getId(), uc.getName(),
                        nameOf(uc.getPrimaryActor()), StepNames.render(step, uc.getPrimaryActor())))
                .toList();
    }

    private static String nameOf(com.rreganjr.requel.project.Actor actor) {
        return actor != null ? actor.getName() : null;
    }

    /** #505: how many unresolved issues an entity has, and the highest severity among them. */
    record OpenIssues(int count, String highestSeverity) {}

    /** #476, #505: the open-issue tally a step's row and the steps list show. */
    static OpenIssues openIssuesOf(Step step) {
        int count = 0;
        String highest = null;
        for (Annotation annotation : step.getAnnotations()) {
            if (annotation instanceof IssueImpl issue && issue.getResolvedByPosition() == null) {
                count++;
                String severity = issue.getSeverity() != null ? issue.getSeverity().name() : null;
                if (AnnotationCommandRegistrar.severityRank(severity)
                        > AnnotationCommandRegistrar.severityRank(highest)) {
                    highest = severity;
                }
            }
        }
        return new OpenIssues(count, highest);
    }

    /** #483: a plain step for the project's step list; #505 adds its open issues. */
    public static StepSummaryDto toStepSummaryDto(Step step) {
        OpenIssues open = openIssuesOf(step);
        return new StepSummaryDto(step.getId(), step.getName(), step.getText(),
                step.getType() != null ? step.getType().name() : null,
                step.getUsingScenarios().size(),
                open.count(), open.highestSeverity(),
                actorRoleOf(step), actorIdOf(step), actorNameOf(step), StepNames.display(step), keyOf(step),
                step.getUsingScenarios().stream().map(Scenario::getName).sorted().toList());
    }

    /**
     * GET /api/projects/{name}/steps/{stepId} — one plain step and the scenarios that use it
     * (#476). 404 for a scenario, which has its own read, and for a step not in this project.
     */
    @GetMapping("/{name}/steps/{stepId}")
    public ResponseEntity<?> getStep(@PathVariable String name, @PathVariable String stepId) {
        return readItem(name, stepId, "Step", ProjectQueryController::plainSteps,
                ProjectQueryController::toStepDetailDto);
    }

    /** #476: the project's plain steps (not scenarios), each once. */
    private static List<Step> plainSteps(Project project) {
        return project.getScenarios().stream().flatMap(s -> s.getSteps().stream())
                .filter(s -> !Scenario.class.equals(s.getProjectOrDomainEntityInterface()))
                .distinct().toList();
    }

    /** #476: a plain step (not a scenario) used by one of the project's scenarios, or null. */
    public static Step findPlainStep(Project project, Long stepId) {
        for (Scenario scenario : project.getScenarios()) {
            for (Step step : scenario.getSteps()) {
                if (step.getId().equals(stepId)) {
                    return Scenario.class.equals(step.getProjectOrDomainEntityInterface())
                            ? null : step;
                }
            }
        }
        return null;
    }

    /** #476: a step and the scenarios that use it, by name. */
    public static StepDetailDto toStepDetailDto(Step step) {
        List<ScenarioUseDto> usedIn = step.getUsingScenarios().stream()
                .map(s -> new ScenarioUseDto("Scenario", s.getId(), s.getName(), keyOf(s),
                        s.getType() != null ? s.getType().name() : null))
                .sorted(Comparator.comparing(ScenarioUseDto::name))
                .toList();
        return new StepDetailDto(step.getId(), step.getVersion(), step.getName(), step.getText(),
                step.getType() != null ? step.getType().name() : null,
                step.getCreatedBy() != null ? step.getCreatedBy().getDisplayName() : null,
                usedIn,
                actorRoleOf(step), actorIdOf(step), actorNameOf(step), StepNames.display(step),
                readsIn(step, StepNames.useCasesOf(step)), keyOf(step));
    }

    /**
     * GET /api/projects/{name}/use-cases — list of use cases (summary, no sub-tables).
     */
    @GetMapping("/{name}/use-cases")
    public ResponseEntity<?> listUseCases(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<UseCaseDto> dtos = project.getUseCases().stream()
                    .map(ProjectQueryController::toUseCaseSummaryDto)
                    .sorted(Comparator.comparing(UseCaseDto::name))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/use-cases/{useCaseId} — single use case with sub-tables.
     */
    @GetMapping("/{name}/use-cases/{useCaseId}")
    public ResponseEntity<?> getUseCase(@PathVariable String name, @PathVariable String useCaseId) {
        return readItem(name, useCaseId, "UseCase", Project::getUseCases,
                ProjectQueryController::toUseCaseDetailDto);
    }

    // ── Private helpers ───────────────────────────────────────────────

    /**
     * #648: one item of a project, by id or by key (any case, with Crockford's look-alikes).
     *
     * @param type  the item's gateway type, such as {@code Goal}
     * @param items the project's items of that type
     * @param toDto the item as the read returns it
     * @return 200 with the item; 404 for no such project or item, where a key gets a message that
     *         says so and, for a key of another type, names that type; 403 without read access
     */
    private <T extends ProjectOrDomainEntity> ResponseEntity<?> readItem(String name, String idOrKey,
            String type, Function<Project, ? extends Collection<? extends T>> items,
            Function<? super T, ?> toDto) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            T item = itemOf(items.apply(project), idOrKey);
            return item != null ? ResponseEntity.ok(toDto.apply(item))
                    : itemNotFound(project, idOrKey, type);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /** #648: the item with that id, or else that key, or null. */
    private static <T extends ProjectOrDomainEntity> T itemOf(Collection<? extends T> items, String idOrKey) {
        Long id = EntityKeys.idOf(idOrKey).orElse(null);
        String key = id != null ? null : EntityKeys.normalize(idOrKey).orElse(null);
        if (id == null && key == null) {
            return null;
        }
        for (T item : items) {
            if (id != null ? id.equals(item.getId()) : key.equals(keyOf(item))) {
                return item;
            }
        }
        return null;
    }

    /** #648: a 404 for an id is empty, as it always was; one for a key says what the key is. */
    private ResponseEntity<?> itemNotFound(Project project, String idOrKey, String type) {
        if (EntityKeys.idOf(idOrKey).isPresent()) {
            return ResponseEntity.notFound().build();
        }
        EntityReferenceDto other = projectSearchService.findByKey(project, idOrKey).orElse(null);
        if (other != null && !type.equals(other.entityType())) {
            return notFound(other.entityKey() + " is " + withArticle(typeLabel(other.entityType()))
                    + ", not " + withArticle(typeLabel(type)) + ".");
        }
        return notFound("No " + typeLabel(type) + " in the project '" + project.getName()
                + "' has the id or key '" + idOrKey + "'.");
    }

    private static String withArticle(String noun) {
        return ("actor".equals(noun) ? "an " : "a ") + noun;
    }

    /** #648: a gateway entity type as it reads in a sentence. */
    private static String typeLabel(String type) {
        return switch (type) {
            case "ReportGenerator" -> "report";
            case "ModelRelationship" -> "relationship";
            default -> type.replaceAll("(?<=[a-z])(?=[A-Z])", " ").toLowerCase(java.util.Locale.ROOT);
        };
    }

    /**
     * Verify the current user is an admin or a stakeholder on the project.
     * Throws AuthorizationException if access is denied.
     */
    private User requireProjectAccess(Project project) {
        User user = currentUserResolver.resolve();
        if (ProjectReadAccess.canRead(project, user)) {
            return user;
        }
        throw new AuthorizationException("You do not have access to this project.");
    }

    private UserStakeholder findUserStakeholder(Project project, User user) {
        for (Stakeholder s : project.getStakeholders()) {
            if (s.matchesUser(user) && s instanceof UserStakeholder us) {
                return us;
            }
        }
        return null;
    }

    /**
     * True iff the given user may delete this project. Mirrors the gate enforced by the
     * DeleteProject command (#240, #256) so the UI never offers a Delete action the
     * backend would reject with 403 - and never hides one it would accept.
     *
     * <p>
     * Two ways to satisfy it, matching
     * {@code RequiresStakeholderPermissionOrSystemAdminRole} on the command: the
     * {@code Project[Delete]} stakeholder permission, or the system-administrator role
     * with no stakeholder row at all. Change this and the command's requirement together.
     */
    private boolean callerHoldsProjectDelete(Project project, User user) {
        if (user == null) {
            return false;
        }
        if (user.hasRole(SystemAdminUserRole.class)) {
            return true;
        }
        UserStakeholder stakeholder = findUserStakeholder(project, user);
        if (stakeholder == null) {
            return false;
        }
        for (StakeholderPermission perm : stakeholder.getStakeholderPermissions()) {
            if (Project.class.equals(perm.getEntityType())
                    && perm.getPermissionType() == StakeholderPermissionType.Delete) {
                return true;
            }
        }
        return false;
    }

    /**
     * Add {@code Project[Delete]} for a system administrator, and for nobody else (#256).
     * Keeps the workspace's Delete control in step with
     * {@link #callerHoldsProjectDelete(Project, User)} and with the DeleteProject command's
     * own requirement. Deliberately the only permission an administrator gains this way:
     * they are not granted editing rights inside a project they are not a stakeholder of.
     */
    private void addAdminProjectDelete(Map<String, Set<String>> permMap, User user) {
        if (user.hasRole(SystemAdminUserRole.class)) {
            permMap.computeIfAbsent(Project.class.getSimpleName(), k -> new HashSet<>())
                    .add(StakeholderPermissionType.Delete.name());
        }
    }

    private <T extends ProjectOrDomainEntity> ProjectTreeNodeDto treeGroup(String groupName,
                                             Collection<? extends T> items,
                                             java.util.function.Function<T, String> nameExtractor) {
        List<ProjectTreeNodeDto> children = items.stream()
                .map(item -> new ProjectTreeNodeDto(item.getId(), groupName, nameExtractor.apply(item), null, keyOf(item)))
                .sorted(Comparator.comparing(ProjectTreeNodeDto::name))
                .toList();
        return new ProjectTreeNodeDto(groupName, groupName, children);
    }

    @SuppressWarnings("unchecked")
    private List<Project> findAllProjects() {
        return entityManager
                .createQuery("select p from ProjectImpl p order by p.name")
                .getResultList();
    }

    public static StakeholderDto toStakeholderDto(Stakeholder stakeholder) {
        return toStakeholderDto(stakeholder, null, null);
    }

    private static StakeholderDto toStakeholderDto(Stakeholder stakeholder, List<EntityReferenceDto> goals,
                                                   Integer goalCount) {
        UserStakeholderDetails userDetails = null;
        NonUserStakeholderDetails nonUserDetails = null;

        if (stakeholder instanceof UserStakeholder us) {
            List<String> permissionKeys = us.getStakeholderPermissions().stream()
                    .map(StakeholderPermission::getPermissionKey)
                    .sorted()
                    .toList();
            userDetails = new UserStakeholderDetails(
                    us.getDisplayUsername(),
                    us.getDisplayEmailAddress(),
                    us.getDisplayPhoneNumber(),
                    us.getTeam() != null ? us.getTeam().getName() : null,
                    permissionKeys
            );
        } else if (stakeholder instanceof NonUserStakeholder nus) {
            nonUserDetails = new NonUserStakeholderDetails(nus.getText());
        }

        return new StakeholderDto(
                stakeholder.getId(),
                stakeholder.getVersion(),
                stakeholder.getDisplayName(),
                stakeholder.isUserStakeholder() ? "user" : "non-user",
                stakeholder.getCreatedBy() != null ? stakeholder.getCreatedBy().getDisplayName() : null,
                userDetails,
                nonUserDetails,
                goals,
                keyOf(stakeholder),
                goalCount
        );
    }

    public static StakeholderDto toStakeholderDetailDto(Stakeholder stakeholder) {
        List<EntityReferenceDto> goals = stakeholder.getGoals().stream()
                .map(g -> new EntityReferenceDto("Goal", g.getId(), g.getName(), keyOf(g)))
                .sorted(Comparator.comparing(EntityReferenceDto::name))
                .toList();
        return toStakeholderDto(stakeholder, goals, goals.size());
    }

    /**
     * #274: the project summary for a read that has already checked access, as
     * {@code GET /api/projects/{name}} returns it to the current user.
     */
    public ProjectDto toProjectDto(Project project) {
        // #500: the daily baseline job fingerprints projects with no user signed in.
        return toDto(project, currentUserResolver.resolveOrNull());
    }

    /** A single-project read. */
    private ProjectDto toDto(Project project, User user) {
        return toDto(project, user, true,
                projectActivity.lastActivityOf(List.of(project)).get(project.getId()));
    }

    /** #501: {@code withReview} adds the review summary, for a single-project read. */
    private ProjectDto toDto(Project project, User user, boolean withReview, Date lastActivityAt) {
        return new ProjectDto(
                project.getId(),
                project.getVersion(),
                project.getName(),
                project.getText(),
                project.getOrganization() != null ? project.getOrganization().getName() : null,
                project.getCreatedBy() != null ? project.getCreatedBy().getDisplayName() : null,
                project.getStatus(),
                project.getStakeholders().size(),
                project.getGoals().size(),
                project.getStories().size(),
                project.getActors().size(),
                project.getUseCases().size(),
                project.getScenarios().size(),
                projectRepository.countPlainSteps(project),
                project.getGlossaryTerms().size(),
                project.getReportGenerators().size(),
                dictionaryRepository.countProjectWords(project.getId()),
                callerHoldsProjectDelete(project, user),
                withReview ? reviewSummaryOf(project) : null,
                project.getSolutionElements().size(),
                project.getModelRelationships().size(),
                lastActivityAt
        );
    }

    /** #501: per reviewable type, how many are Draft, In review, Approved and changed since. */
    static ReviewSummaryDto reviewSummaryOf(Project project) {
        java.util.Map<String, java.util.Collection<? extends com.rreganjr.requel.project.Reviewable>> byType =
                new java.util.LinkedHashMap<>();
        byType.put("Goal", project.getGoals());
        byType.put("Story", project.getStories());
        byType.put("UseCase", project.getUseCases());
        byType.put("Scenario", project.getScenarios());
        byType.put("Actor", project.getActors());
        byType.put("GlossaryTerm", project.getGlossaryTerms());
        byType.put("SolutionElement", project.getSolutionElements()); // #584
        byType.put("ModelRelationship", project.getModelRelationships());
        List<ReviewSummaryDto.TypeCounts> types = new ArrayList<>();
        byType.forEach((type, entities) -> {
            int draft = 0, inReview = 0, approved = 0, changed = 0;
            for (com.rreganjr.requel.project.Reviewable e : entities) {
                com.rreganjr.requel.project.ReviewStatus status = e.getReviewStatus() == null
                        ? com.rreganjr.requel.project.ReviewStatus.Draft : e.getReviewStatus();
                switch (status) {
                    case Draft -> draft++;
                    case InReview -> inReview++;
                    case Approved -> {
                        approved++;
                        if (e.isChangedSinceApproval()) changed++;
                    }
                }
            }
            types.add(new ReviewSummaryDto.TypeCounts(type, draft, inReview, approved, changed));
        });
        return new ReviewSummaryDto(types);
    }

    // ── #501 review status ───────────────────────────────────────────

    /**
     * #501: a reviewable's status and approval. The blocking issues (the open must-resolve issues
     * that stop Approve) only on a detail read.
     */
    public static ReviewDto reviewOf(com.rreganjr.requel.project.Reviewable entity, boolean withBlockers) {
        List<ReviewDto.BlockingIssueDto> blockers = null;
        if (withBlockers) {
            blockers = com.rreganjr.requel.project.ApprovalBlockers.of(entity).stream()
                    .map(b -> new ReviewDto.BlockingIssueDto(b.issue().getId(), b.issue().getText(),
                            b.on().getProjectOrDomainEntityInterface().getSimpleName(),
                            b.on().getId(), b.on().getName()))
                    .toList();
        }
        com.rreganjr.requel.project.ReviewStatus status = entity.getReviewStatus() == null
                ? com.rreganjr.requel.project.ReviewStatus.Draft : entity.getReviewStatus();
        boolean approved = status == com.rreganjr.requel.project.ReviewStatus.Approved;
        return new ReviewDto(
                status.name(),
                approved && entity.getApprovedBy() != null ? entity.getApprovedBy().getDisplayName() : null,
                approved ? entity.getApprovedAt() : null,
                entity.isChangedSinceApproval(),
                blockers);
    }

    /** #542: the entity's key, or null when it isn't a keyed type (stakeholders, the project). */
    public static String keyOf(Object entity) {
        return entity instanceof Keyed keyed ? keyed.getEntityKey() : null;
    }

    // ── Goal/Story DTO mappers ────────────────────────────────────────

    static GoalDto toGoalSummaryDto(Goal goal) {
        return new GoalDto(
                goal.getId(), goal.getVersion(), goal.getName(), goal.getText(),
                goal.getCreatedBy() != null ? goal.getCreatedBy().getDisplayName() : null,
                null, null, null,
                reviewOf(goal, false), keyOf(goal));
    }

    public static GoalDto toGoalDetailDto(Goal goal) {
        List<GoalRelationDto> fromRelations = goal.getRelationsFromThisGoal().stream()
                .map(r -> new GoalRelationDto(r.getId(), r.getVersion(),
                        r.getToGoal().getId(), r.getToGoal().getName(),
                        r.getRelationType().name(), keyOf(r.getToGoal())))
                .sorted(Comparator.comparing(GoalRelationDto::goalName))
                .toList();

        List<GoalRelationDto> toRelations = goal.getRelationsToThisGoal().stream()
                .map(r -> new GoalRelationDto(r.getId(), r.getVersion(),
                        r.getFromGoal().getId(), r.getFromGoal().getName(),
                        r.getRelationType().name(), keyOf(r.getFromGoal())))
                .sorted(Comparator.comparing(GoalRelationDto::goalName))
                .toList();

        List<EntityReferenceDto> referers = goal.getReferers().stream()
                .map(ProjectQueryController::toEntityReference)
                .sorted(Comparator.comparing(EntityReferenceDto::entityType)
                        .thenComparing(EntityReferenceDto::name))
                .toList();

        return new GoalDto(
                goal.getId(), goal.getVersion(), goal.getName(), goal.getText(),
                goal.getCreatedBy() != null ? goal.getCreatedBy().getDisplayName() : null,
                fromRelations, toRelations, referers,
                reviewOf(goal, true), keyOf(goal));
    }

    static StoryDto toStorySummaryDto(Story story) {
        return new StoryDto(
                story.getId(), story.getVersion(), story.getName(), story.getText(),
                story.getStoryType().name(),
                story.getCreatedBy() != null ? story.getCreatedBy().getDisplayName() : null,
                story.getPrimaryActor() != null ? story.getPrimaryActor().getName() : null,
                null, null, null,
                reviewOf(story, false), keyOf(story));
    }

    public static StoryDto toStoryDetailDto(Story story) {
        List<EntityReferenceDto> goals = story.getGoals().stream()
                .map(g -> new EntityReferenceDto("Goal", g.getId(), g.getName(), keyOf(g)))
                .sorted(Comparator.comparing(EntityReferenceDto::name))
                .toList();

        List<EntityReferenceDto> actors = story.getActors().stream()
                .map(a -> new EntityReferenceDto("Actor", a.getId(), a.getName(), keyOf(a)))
                .sorted(Comparator.comparing(EntityReferenceDto::name))
                .toList();

        List<EntityReferenceDto> referencedBy = story.getReferers().stream()
                .map(ProjectQueryController::toEntityReference)
                .sorted(Comparator.comparing(EntityReferenceDto::entityType)
                        .thenComparing(EntityReferenceDto::name))
                .toList();

        // #578: in the story's order, which is the order of its acceptance criteria
        List<EntityReferenceDto> scenarios = story.getScenarios().stream()
                .map(s -> new EntityReferenceDto("Scenario", s.getId(), s.getName(), keyOf(s)))
                .toList();

        return new StoryDto(
                story.getId(), story.getVersion(), story.getName(), story.getText(),
                story.getStoryType().name(),
                story.getCreatedBy() != null ? story.getCreatedBy().getDisplayName() : null,
                story.getPrimaryActor() != null ? story.getPrimaryActor().getName() : null,
                goals, actors, referencedBy,
                reviewOf(story, true), keyOf(story), scenarios);
    }

    // ── Actor DTO mappers ─────────────────────────────────────────────

    static ActorDto toActorSummaryDto(Actor actor, List<ActorUse> uses) {
        return new ActorDto(
                actor.getId(), actor.getVersion(), actor.getName(), actor.getText(),
                actor.getCreatedBy() != null ? actor.getCreatedBy().getDisplayName() : null,
                null, null, null,
                reviewOf(actor, false), keyOf(actor), kindOf(actor),
                null, usesIn(ActorUse.USE_CASE, uses).size(), usesIn(ActorUse.STORY, uses).size());
    }

    private static List<ActorUse> usesIn(String entityType, List<ActorUse> uses) {
        return uses.stream().filter(use -> entityType.equals(use.entityType())).toList();
    }

    /** #611: PERSON or SYSTEM. */
    static String kindOf(Actor actor) {
        return actor.getKind() == null ? null : actor.getKind().name();
    }

    /** #582: an element with its parent and children as references, in tree order. */
    public static com.rreganjr.requel.service.api.dto.SolutionElementDto toSolutionElementDto(
            com.rreganjr.requel.project.SolutionElement element, boolean withBlockers) {
        com.rreganjr.requel.project.SolutionElement parent = element.getParent();
        List<EntityReferenceDto> children = element.getChildren().stream()
                .sorted(com.rreganjr.requel.project.SolutionElement.BY_NAME)
                .map(c -> new EntityReferenceDto("SolutionElement", c.getId(), c.getName(), keyOf(c)))
                .toList();
        return new com.rreganjr.requel.service.api.dto.SolutionElementDto(
                element.getId(), element.getVersion(), keyOf(element), element.getName(),
                element.getText(), element.getKind().name(), element.getTechnology(),
                element.isExternal(), com.rreganjr.requel.project.SolutionElements.depthOf(element),
                parent == null ? null
                        : new EntityReferenceDto("SolutionElement", parent.getId(), parent.getName(), keyOf(parent)),
                children,
                element.getCreatedBy() != null ? element.getCreatedBy().getDisplayName() : null,
                reviewOf(element, withBlockers));
    }

    /**
     * @param uses {@link ProjectRepository#findActorUses} for the actor. The list counts the same uses
     *             (#630), so its numbers match what the actor's page shows.
     */
    public static ActorDto toActorDetailDto(Actor actor, List<ActorUse> uses) {
        List<EntityReferenceDto> goals = actor.getGoals().stream()
                .map(g -> new EntityReferenceDto("Goal", g.getId(), g.getName(), keyOf(g)))
                .sorted(Comparator.comparing(EntityReferenceDto::name))
                .toList();
        List<EntityReferenceDto> useCases = referencesTo(ActorUse.USE_CASE, uses);
        List<EntityReferenceDto> stories = referencesTo(ActorUse.STORY, uses);
        return new ActorDto(
                actor.getId(), actor.getVersion(), actor.getName(), actor.getText(),
                actor.getCreatedBy() != null ? actor.getCreatedBy().getDisplayName() : null,
                goals, useCases, stories,
                reviewOf(actor, true), keyOf(actor), kindOf(actor),
                uses.stream().map(use -> new ActorUseDto(use.entityType(), use.id(), use.name(),
                        use.entityKey(), use.primary(), use.additional())).toList(),
                useCases.size(), stories.size());
    }

    private static List<EntityReferenceDto> referencesTo(String entityType, List<ActorUse> uses) {
        return usesIn(entityType, uses).stream()
                .map(use -> new EntityReferenceDto(entityType, use.id(), use.name(), use.entityKey()))
                .toList();
    }

    static ScenarioDto toScenarioSummaryDto(Scenario scenario) {
        return new ScenarioDto(
                scenario.getId(), scenario.getVersion(), scenario.getName(), scenario.getText(),
                scenario.getType() != null ? scenario.getType().name() : null,
                scenario.getCreatedBy() != null ? scenario.getCreatedBy().getDisplayName() : null,
                null, null,
                actorRoleOf(scenario), actorIdOf(scenario), actorNameOf(scenario),
                StepNames.display(scenario), null, null,
                reviewOf(scenario, false), keyOf(scenario));
    }

    public static ScenarioDto toScenarioDetailDto(Scenario scenario) {
        // #468: the steps read as they do in this scenario's use cases.
        List<UseCase> scenarioUseCases = StepNames.useCasesOfScenario(scenario);
        List<StepDto> steps = new ArrayList<>();
        for (Step step : scenario.getSteps()) {
            boolean isScenario = step instanceof Scenario;
            OpenIssues open = openIssuesOf(step);
            steps.add(new StepDto(
                    step.getId(),
                    step.getVersion(),
                    step.getName(),
                    step.getText(),
                    step.getType() != null ? step.getType().name() : null,
                    isScenario,
                    isScenario ? step.getId() : null,
                    open.count(),
                    open.highestSeverity(),
                    actorRoleOf(step), actorIdOf(step), actorNameOf(step),
                    StepNames.renderFor(step, scenarioUseCases), keyOf(step)));
        }
        List<EntityReferenceDto> referencedBy = List.of();
        List<EntityReferenceDto> primaryOf = List.of();
        if (scenario.getProjectOrDomain() instanceof Project project) {
            // the use cases it is an additional scenario of, then (#578) the stories it realizes
            List<EntityReferenceDto> refs = new ArrayList<>(project.getUseCases().stream()
                    .filter(uc -> uc.getAdditionalScenarios().stream()
                            .anyMatch(s -> s.getId().equals(scenario.getId())))
                    .map(uc -> new EntityReferenceDto("UseCase", uc.getId(), uc.getName(), keyOf(uc)))
                    .sorted(Comparator.comparing(EntityReferenceDto::name))
                    .toList());
            refs.addAll(scenario.getRealizedStories().stream()
                    .map(st -> new EntityReferenceDto("Story", st.getId(), st.getName(), keyOf(st)))
                    .sorted(Comparator.comparing(EntityReferenceDto::name))
                    .toList());
            referencedBy = refs;
            // #578: the use cases it is the primary scenario of
            primaryOf = project.getUseCases().stream()
                    .filter(uc -> uc.getScenario() != null && uc.getScenario().getId().equals(scenario.getId()))
                    .map(uc -> new EntityReferenceDto("UseCase", uc.getId(), uc.getName(), keyOf(uc)))
                    .sorted(Comparator.comparing(EntityReferenceDto::name))
                    .toList();
        }
        return new ScenarioDto(
                scenario.getId(), scenario.getVersion(), scenario.getName(), scenario.getText(),
                scenario.getType() != null ? scenario.getType().name() : null,
                scenario.getCreatedBy() != null ? scenario.getCreatedBy().getDisplayName() : null,
                steps, referencedBy,
                actorRoleOf(scenario), actorIdOf(scenario), actorNameOf(scenario),
                StepNames.renderFor(scenario, scenarioUseCases),
                readsIn(scenario, scenarioUseCases),
                nameOf(StepNames.singlePrimaryActor(scenarioUseCases)),
                reviewOf(scenario, true), keyOf(scenario), primaryOf);
    }

    public static UseCaseDto toUseCaseSummaryDto(UseCase uc) {
        return new UseCaseDto(
                uc.getId(), uc.getVersion(), uc.getName(), uc.getText(),
                uc.getPrimaryActor() != null ? uc.getPrimaryActor().getName() : null,
                uc.getCreatedBy() != null ? uc.getCreatedBy().getDisplayName() : null,
                uc.getScenario() != null ? uc.getScenario().getId() : null,
                uc.getScenario() != null ? StepNames.render(uc.getScenario(), uc.getPrimaryActor()) : null,
                uc.getScenario() != null ? uc.getScenario().getSteps().size() : null,
                null, null, null, null,
                reviewOf(uc, false), keyOf(uc), null, keyOf(uc.getScenario()));
    }

    public static UseCaseDto toUseCaseDetailDto(UseCase uc) {
        List<GoalDto> goals = uc.getGoals().stream()
                .map(g -> new GoalDto(g.getId(), g.getVersion(), g.getName(), g.getText(),
                        g.getCreatedBy() != null ? g.getCreatedBy().getDisplayName() : null,
                        null, null, null, null, keyOf(g)))
                .sorted(Comparator.comparing(GoalDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        List<ActorDto> actors = uc.getActors().stream()
                .map(a -> new ActorDto(a.getId(), a.getVersion(), a.getName(), a.getText(),
                        a.getCreatedBy() != null ? a.getCreatedBy().getDisplayName() : null,
                        null, null, null, null, keyOf(a), kindOf(a)))
                .sorted(Comparator.comparing(ActorDto::name))
                .toList();
        List<StoryDto> stories = uc.getStories().stream()
                .map(s -> new StoryDto(s.getId(), s.getVersion(), s.getName(), s.getText(),
                        s.getStoryType() != null ? s.getStoryType().name() : null,
                        s.getCreatedBy() != null ? s.getCreatedBy().getDisplayName() : null,
                        s.getPrimaryActor() != null ? s.getPrimaryActor().getName() : null,
                        null, null, null, null, keyOf(s)))
                .sorted(Comparator.comparing(StoryDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        List<ScenarioDto> additionalScenarios = uc.getAdditionalScenarios().stream()
                .map(s -> new ScenarioDto(s.getId(), s.getVersion(), s.getName(), s.getText(),
                        s.getType() != null ? s.getType().name() : null,
                        s.getCreatedBy() != null ? s.getCreatedBy().getDisplayName() : null,
                        null, null,
                        actorRoleOf(s), actorIdOf(s), actorNameOf(s),
                        StepNames.render(s, uc.getPrimaryActor()), null, null, null, keyOf(s)))
                .sorted(Comparator.comparing(ScenarioDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        return new UseCaseDto(
                uc.getId(), uc.getVersion(), uc.getName(), uc.getText(),
                uc.getPrimaryActor() != null ? uc.getPrimaryActor().getName() : null,
                uc.getCreatedBy() != null ? uc.getCreatedBy().getDisplayName() : null,
                uc.getScenario() != null ? uc.getScenario().getId() : null,
                uc.getScenario() != null ? StepNames.render(uc.getScenario(), uc.getPrimaryActor()) : null,
                uc.getScenario() != null ? uc.getScenario().getSteps().size() : null,
                goals, actors, stories, additionalScenarios,
                reviewOf(uc, true), keyOf(uc), relationshipsCiting(uc), keyOf(uc.getScenario()));
    }

    /** #583: the relationships that cite {@code uc}, by their ends; null when there are none. */
    private static List<com.rreganjr.requel.service.api.dto.RelationshipSummaryDto> relationshipsCiting(UseCase uc) {
        if (uc.getProjectOrDomain() == null) {
            return null;
        }
        List<com.rreganjr.requel.service.api.dto.RelationshipSummaryDto> citing = uc.getProjectOrDomain()
                .getModelRelationships().stream()
                .filter(r -> r.getUseCases().stream().anyMatch(u -> u.getId().equals(uc.getId())))
                .sorted(com.rreganjr.requel.project.ModelRelationship.BY_ENDS)
                .map(r -> new com.rreganjr.requel.service.api.dto.RelationshipSummaryDto(r.getId(),
                        keyOf(r), endRef(r.getFrom()), endRef(r.getTo()), r.getTechnology()))
                .toList();
        return citing.isEmpty() ? null : citing;
    }

    /** #583: an actor or solution element as a reference, typed. */
    public static EntityReferenceDto endRef(com.rreganjr.requel.project.ProjectOrDomainEntity end) {
        return end == null ? null : new EntityReferenceDto(
                com.rreganjr.requel.project.ModelRelationshipEnds.typeOf(end), end.getId(),
                end.getName(), keyOf(end));
    }

    /** #583: a relationship with its ends and the use cases it cites. */
    public static com.rreganjr.requel.service.api.dto.ModelRelationshipDto toModelRelationshipDto(
            com.rreganjr.requel.project.ModelRelationship relationship, boolean withBlockers) {
        List<EntityReferenceDto> useCases = relationship.getUseCases().stream()
                .sorted(Comparator.comparing(UseCase::getName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .map(u -> new EntityReferenceDto("UseCase", u.getId(), u.getName(), keyOf(u)))
                .toList();
        return new com.rreganjr.requel.service.api.dto.ModelRelationshipDto(relationship.getId(),
                relationship.getVersion(), keyOf(relationship), relationship.getName(),
                relationship.getText(), endRef(relationship.getFrom()), endRef(relationship.getTo()),
                relationship.getTechnology(), useCases,
                relationship.getCreatedBy() != null ? relationship.getCreatedBy().getDisplayName() : null,
                reviewOf(relationship, withBlockers));
    }

    /**
     * GET /api/projects/{name}/terms — list of glossary terms (no alternates/referers).
     */
    @GetMapping("/{name}/terms")
    public ResponseEntity<?> listTerms(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<GlossaryTermDto> dtos = project.getGlossaryTerms().stream()
                    .map(ProjectQueryController::toGlossaryTermSummaryDto)
                    .sorted(Comparator.comparing(GlossaryTermDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/dictionary — the project's own dictionary words, ordered by lemma
     * (issue #319). Installation-wide words and the WordNet corpus are not included.
     */
    @GetMapping("/{name}/dictionary")
    public ResponseEntity<?> listDictionaryWords(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<DictionaryWordDto> dtos = dictionaryRepository.findProjectWords(project.getId())
                    .stream()
                    .map(w -> new DictionaryWordDto(w.getId(), w.getLemma()))
                    .sorted(Comparator.comparing(DictionaryWordDto::lemma,
                            String.CASE_INSENSITIVE_ORDER))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/ignored-findings — the assistant findings ignored in the project
     * (issue #320), ordered by entity then subject.
     */
    @GetMapping("/{name}/ignored-findings")
    public ResponseEntity<?> listIgnoredFindings(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            if (ignoredFindingStore == null) {
                return ResponseEntity.ok(List.of());
            }
            List<com.rreganjr.requel.service.api.dto.IgnoredFindingDto> dtos = ignoredFindingStore
                    .list(project.getId()).stream()
                    .map(f -> {
                        com.rreganjr.requel.project.TextEntity entity = entityOf(f.getTargetType(),
                                f.getTargetId());
                        return new com.rreganjr.requel.service.api.dto.IgnoredFindingDto(f.getId(),
                                f.getSubject(), f.getFindingType(), f.getTargetType(), f.getTargetId(),
                                entity == null ? null : entity.getName(), f.getPropertyName(),
                                f.getCreatedBy() == null ? null : f.getCreatedBy().getUsername(),
                                f.getDateCreated(), keyOf(entity));
                    })
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    private ProvenanceQueryService provenanceQueryService;

    /** Issue #272: setter-injected, as the ignored-finding store is. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setProvenanceQueryService(ProvenanceQueryService provenanceQueryService) {
        this.provenanceQueryService = provenanceQueryService;
    }

    /**
     * GET /api/projects/{name}/entities/{type}/{id}/sources — which external sources, and which
     * fragments of them, an entity came from (issue #272), for the read-only Sources card.
     */
    @GetMapping("/{name}/entities/{type}/{id}/sources")
    public ResponseEntity<?> getEntitySources(@PathVariable String name, @PathVariable String type,
            @PathVariable Long id) {
        if (provenanceQueryService == null) {
            return ResponseEntity.ok(List.of());
        }
        try {
            return ResponseEntity.ok(provenanceQueryService.getEntitySources(name, type, id));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * GET /api/projects/{name}/sources — the project's sources and references, with counts of what
     * is linked to them and the precedence between them (issue #273), for the References page.
     */
    @GetMapping("/{name}/sources")
    public ResponseEntity<?> listSources(@PathVariable String name) {
        if (provenanceQueryService == null) {
            return ResponseEntity.ok(new com.rreganjr.requel.service.api.dto.ProjectSourcesDto(
                    List.of(), List.of()));
        }
        try {
            return ResponseEntity.ok(provenanceQueryService.listSources(name));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/sources/items?system=&externalId= — one source with every link to it
     * (issue #640), for its page. 404 when the project has no such source. The source is named in
     * the query because an external id can hold a slash, which the server refuses in a path.
     */
    @GetMapping("/{name}/sources/items")
    public ResponseEntity<?> getSourceItems(@PathVariable String name, @RequestParam String system,
            @RequestParam String externalId) {
        if (provenanceQueryService == null) {
            return ResponseEntity.notFound().build();
        }
        try {
            return ResponseEntity.of(
                    provenanceQueryService.findEntitiesBySource(name, system, externalId, null));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/sources/comparison — which of two of the project's sources to follow
     * where they disagree, and the chain between them (issue #640). 404 when it lacks either one.
     */
    @GetMapping("/{name}/sources/comparison")
    public ResponseEntity<?> compareSources(@PathVariable String name, @RequestParam String system,
            @RequestParam String externalId, @RequestParam String otherSystem,
            @RequestParam String otherExternalId) {
        if (provenanceQueryService == null) {
            return ResponseEntity.notFound().build();
        }
        try {
            return ResponseEntity.ok(provenanceQueryService.compareSources(name, system, externalId,
                    otherSystem, otherExternalId));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * GET /api/projects/{name}/assistants — the assistants the project can switch on and off,
     * and whether each runs there (issue #268). No row means it runs. #638: {@code automatic}
     * marks the ones AnalyzeProject takes as {@code assistantIds}.
     */
    @GetMapping("/{name}/assistants")
    public ResponseEntity<?> listProjectAssistants(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            if (assistantCatalog == null) {
                return ResponseEntity.ok(List.of());
            }
            java.util.Set<String> disabled = assistantSettingsStore == null ? java.util.Set.of()
                    : assistantSettingsStore.disabledAssistants(project.getId());
            List<com.rreganjr.requel.service.api.dto.ProjectAssistantDto> dtos = assistantCatalog
                    .switchableAssistants(project.getId()).stream()
                    .map(a -> new com.rreganjr.requel.service.api.dto.ProjectAssistantDto(
                            a.assistantId(), a.displayName(), !disabled.contains(a.assistantId()),
                            a.group(), a.automatic(), a.description()))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/data-handling — the project's AI data-handling settings (issue
     * #262): whether remote providers are allowed and which redaction categories are masked.
     * Every setting is on until switched off.
     */
    @GetMapping("/{name}/data-handling")
    public ResponseEntity<?> getProjectDataHandling(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            com.rreganjr.requel.project.DataHandlingSettings settings =
                    com.rreganjr.requel.project.DataHandlingSettings.forProject(project.getId(),
                            assistantSettingsStore);
            return ResponseEntity.ok(new com.rreganjr.requel.service.api.dto.ProjectDataHandlingDto(
                    settings.externalProviderAllowed(), settings.redactionSwitches()));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    private com.rreganjr.requel.project.TextEntity entityOf(String entityType, Long entityId) {
        Class<?> type = com.rreganjr.requel.project.impl.IgnorableEntityTypes.BY_NAME.get(entityType);
        if (type == null || entityId == null) {
            return null;
        }
        try {
            Object entity = projectRepository.findById(type, entityId);
            return entity instanceof com.rreganjr.requel.project.TextEntity text ? text : null;
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * GET /api/projects/{name}/terms/{termId} — single term with alternates and referers.
     */
    @GetMapping("/{name}/terms/{termId}")
    public ResponseEntity<?> getTerm(@PathVariable String name, @PathVariable String termId) {
        return readItem(name, termId, "GlossaryTerm", Project::getGlossaryTerms,
                ProjectQueryController::toGlossaryTermDetailDto);
    }

    public static GlossaryTermDto toGlossaryTermSummaryDto(GlossaryTerm t) {
        return new GlossaryTermDto(
                t.getId(), t.getVersion(), t.getName(), t.getText(),
                t.getCreatedBy() != null ? t.getCreatedBy().getDisplayName() : null,
                t.getCanonicalTerm() != null ? t.getCanonicalTerm().getId() : null,
                t.getCanonicalTerm() != null ? t.getCanonicalTerm().getName() : null,
                null, null, null,
                reviewOf(t, false), keyOf(t), keyOf(t.getCanonicalTerm()));
    }

    public static GlossaryTermDto toGlossaryTermDetailDto(GlossaryTerm t) {
        List<EntityReferenceDto> alternates = t.getAlternateTerms().stream()
                .map(a -> new EntityReferenceDto("GlossaryTerm", a.getId(), a.getName(), keyOf(a)))
                .sorted(Comparator.comparing(EntityReferenceDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        List<EntityReferenceDto> referers = t.getReferers().stream()
                .map(e -> new EntityReferenceDto(
                        e.getProjectOrDomainEntityInterface().getSimpleName(), e.getId(), e.getName(), keyOf(e)))
                .sorted(Comparator.comparing(EntityReferenceDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        return new GlossaryTermDto(
                t.getId(), t.getVersion(), t.getName(), t.getText(),
                t.getCreatedBy() != null ? t.getCreatedBy().getDisplayName() : null,
                t.getCanonicalTerm() != null ? t.getCanonicalTerm().getId() : null,
                t.getCanonicalTerm() != null ? t.getCanonicalTerm().getName() : null,
                alternates, referers, synonymUses(t),
                reviewOf(t, true), keyOf(t), keyOf(t.getCanonicalTerm()), nameUses(t));
    }

    /**
     * #348: for each synonym (alternate term), the referers (the term's or the synonym's) whose
     * name or text still use it, so a client can offer to replace it with the term's name.
     * Synonyms no referer uses are left out.
     */
    static List<SynonymUseDto> synonymUses(GlossaryTerm t) {
        List<SynonymUseDto> uses = new ArrayList<>();
        List<GlossaryTerm> synonyms = t.getAlternateTerms().stream()
                .sorted(Comparator.comparing(GlossaryTerm::getName, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        for (GlossaryTerm synonym : synonyms) {
            // Referers of the term and of the synonym: the glossary check links text that uses
            // the old name to the synonym itself.
            List<EntityReferenceDto> using = linkedItemsUsing(synonym.getName(), List.of(t, synonym));
            if (!using.isEmpty()) {
                uses.add(new SynonymUseDto(synonym.getId(), synonym.getName(), using));
            }
        }
        return uses;
    }

    /**
     * #633: the items that use the term's own name, found as {@link #synonymUses} finds those that use
     * a synonym's. An item can be linked to only one of a preferred term and its alternates and use the
     * names of both, so the items linked to either count.
     */
    static List<EntityReferenceDto> nameUses(GlossaryTerm t) {
        List<GlossaryTerm> terms = new ArrayList<>(t.getAlternateTerms());
        terms.add(t);
        if (t.getCanonicalTerm() != null) {
            terms.add(t.getCanonicalTerm());
        }
        return linkedItemsUsing(t.getName(), terms);
    }

    /** The items linked to any of {@code terms} whose name or text uses {@code name}, by name. */
    private static List<EntityReferenceDto> linkedItemsUsing(String name, List<GlossaryTerm> terms) {
        Map<String, ProjectOrDomainEntity> linked = new LinkedHashMap<>();
        for (GlossaryTerm term : terms) {
            for (ProjectOrDomainEntity e : term.getReferers()) {
                if (e != null) {
                    linked.putIfAbsent(e.getProjectOrDomainEntityInterface().getSimpleName()
                            + "#" + e.getId(), e);
                }
            }
        }
        return linked.values().stream()
                .filter(e -> TermTextMatcher.contains(e.getName(), name)
                        || (e instanceof TextEntity text && TermTextMatcher.contains(text.getText(), name)))
                .map(e -> new EntityReferenceDto(
                        e.getProjectOrDomainEntityInterface().getSimpleName(), e.getId(), e.getName(), keyOf(e)))
                .sorted(Comparator.comparing(EntityReferenceDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    /**
     * GET /api/projects/{name}/reports — list of report generators (no XSLT text).
     */
    @GetMapping("/{name}/reports")
    public ResponseEntity<?> listReports(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            List<ReportGeneratorDto> dtos = project.getReportGenerators().stream()
                    .map(ProjectQueryController::toReportGeneratorSummaryDto)
                    .sorted(Comparator.comparing(ReportGeneratorDto::name, Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            return ResponseEntity.ok(dtos);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * GET /api/projects/{name}/reports/{reportId} — single report generator with XSLT text.
     */
    @GetMapping("/{name}/reports/{reportId}")
    public ResponseEntity<?> getReport(@PathVariable String name, @PathVariable String reportId) {
        return readItem(name, reportId, "ReportGenerator", Project::getReportGenerators,
                ProjectQueryController::toReportGeneratorDetailDto);
    }

    private ProjectFingerprint projectFingerprint;

    /**
     * Issue #275: setter-injected and lazy — the fingerprint reads through
     * ProjectContentQueryService, which itself depends on this controller.
     */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    @org.springframework.context.annotation.Lazy
    public void setProjectFingerprint(ProjectFingerprint projectFingerprint) {
        this.projectFingerprint = projectFingerprint;
    }

    /**
     * GET /api/projects/{name}/reports/{reportId}/run — run the generator and return the document.
     *
     * <p>Issue #275: the document is produced in full before anything is sent, so a failure is a
     * 422 {@code REPORT_FAILED} naming the cause rather than an empty 200. The content type and
     * file extension come from the generator's {@code xsl:output}. The generator is passed the
     * project version as the {@code projectVersion} parameter and (#512) the run time as
     * {@code generatedAt}.
     *
     * <p>Issue #496: the query parameters are the generator's own parameters (its
     * {@code xsl:param}s, as {@link ReportGeneratorDto#parameters()} lists them), such as the
     * Gherkin generator's {@code tag}. One it doesn't declare, one given twice, more than 16 or a
     * value over 200 characters is a 400 naming it.
     */
    @GetMapping("/{name}/reports/{reportId}/run")
    public ResponseEntity<?> runReport(@PathVariable String name, @PathVariable String reportId,
            @org.springframework.web.bind.annotation.RequestParam(required = false)
            org.springframework.util.MultiValueMap<String, String> params) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            ReportGenerator rg = itemOf(project.getReportGenerators(), reportId);
            if (rg == null) {
                return itemNotFound(project, reportId, "ReportGenerator");
            }
            ReportRun run = run(project, rg, params);
            String filename = rg.getName().replaceAll("[^a-zA-Z0-9._-]", "_") + run.extension();
            return ResponseEntity.ok()
                    .contentType(org.springframework.http.MediaType.parseMediaType(
                            run.mediaType() + ";charset=UTF-8"))
                    .header("Content-Disposition", "attachment; filename=\"" + filename + "\"")
                    .header("Access-Control-Expose-Headers", "Content-Disposition")
                    .body(run.document());
        } catch (NoSuchProjectException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest()
                    .body(com.rreganjr.requel.service.api.dto.ErrorResponse.of("BAD_REQUEST",
                            e.getMessage()));
        } catch (Exception e) {
            ReportGenerationException failure = findCause(e, ReportGenerationException.class);
            if (failure != null) {
                return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                        .body(com.rreganjr.requel.service.api.dto.ErrorResponse.of(
                                ReportGenerationException.CODE, failure.getMessage()));
            }
            log.error("Failed to generate report {}/{}: {}", name, reportId, e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    /**
     * Issue #496: the report-run read the gateway, MCP and the CLI use. The same run as
     * {@link #runReport}, with the document returned as a {@link ReportOutputDto}.
     *
     * @param generator the generator's id, its built-in key ({@code gherkin},
     *                  {@code ticket-markdown}, {@code project-html}) or its name, any case
     * @throws NoSuchProjectException   when there is no such project
     * @throws IllegalArgumentException when there is no such generator in the project, or a
     *                                  parameter is not allowed
     * @throws ReportGenerationException when the generator could not produce its document
     */
    public ReportOutputDto runReportOutput(String name, String generator,
            Map<String, List<String>> params) throws Exception {
        Project project = projectRepository.findProjectByName(name);
        requireProjectAccess(project);
        ReportGenerator rg = findReportGenerator(project, generator);
        if (rg == null) {
            throw new NoSuchReportGeneratorException("The project " + project.getName()
                    + " has no report generator " + generator + "; it has "
                    + project.getReportGenerators().stream().map(ReportGenerator::getName)
                            .sorted().collect(java.util.stream.Collectors.joining(", "))
                    + ".");
        }
        ReportRun run;
        try {
            run = run(project, rg, params);
        } catch (Exception e) {
            ReportGenerationException failure = findCause(e, ReportGenerationException.class);
            throw failure != null ? failure : e;
        }
        return new ReportOutputDto(rg.getName(), run.mediaType(), run.extension(),
                new String(run.document(), java.nio.charset.StandardCharsets.UTF_8));
    }

    /** #496: no report generator by that id, built-in key or name; a 404 naming the ones there are. */
    public static class NoSuchReportGeneratorException extends RuntimeException {
        private static final long serialVersionUID = 1L;

        public NoSuchReportGeneratorException(String message) {
            super(message);
        }
    }

    /** #496: by id or (#648) entity key, then built-in key, then name (any case). */
    private static ReportGenerator findReportGenerator(Project project, String generator) {
        if (generator == null || generator.isBlank()) {
            return null;
        }
        String wanted = generator.trim();
        ReportGenerator cited = itemOf(project.getReportGenerators(), wanted);
        if (cited != null) {
            return cited;
        }
        for (ReportGenerator r : project.getReportGenerators()) {
            if (wanted.equals(r.getBuiltinKey())) {
                return r;
            }
        }
        for (ReportGenerator r : project.getReportGenerators()) {
            if (r.getName() != null && r.getName().equalsIgnoreCase(wanted)) {
                return r;
            }
        }
        return null;
    }

    private record ReportRun(byte[] document, String mediaType, String extension) {
    }

    /** Run a generator over the project with the caller's parameters and the project version. */
    private ReportRun run(Project project, ReportGenerator rg, Map<String, List<String>> params)
            throws Exception {
        Map<String, String> checked = ReportParameters.check(rg, params);
        ByteArrayOutputStream document = new ByteArrayOutputStream();
        GenerateReportCommand cmd = projectCommandFactory.newGenerateReportCommand();
        cmd.setReportGenerator(rg);
        cmd.setOutputStream(document);
        checked.forEach(cmd::setParameter);
        if (projectFingerprint != null) {
            cmd.setParameter(ReportParameters.PROJECT_VERSION, projectFingerprint.of(project));
        }
        // #512: the run time, for a generator that stamps its output (ReqIF's LAST-CHANGE).
        cmd.setParameter(ReportParameters.GENERATED_AT, java.time.Instant.now()
                .truncatedTo(java.time.temporal.ChronoUnit.SECONDS).toString());
        GenerateReportCommand ran = commandHandler.execute(cmd);
        if (ran != null) {
            cmd = ran;
        }
        String mediaType = cmd.getMediaType() != null ? cmd.getMediaType() : "text/html";
        String extension = cmd.getFileExtension() != null ? cmd.getFileExtension() : ".html";
        return new ReportRun(document.toByteArray(), mediaType, extension);
    }

    private static <T extends Throwable> T findCause(Throwable e, Class<T> type) {
        for (Throwable t = e; t != null; t = t.getCause() == t ? null : t.getCause()) {
            if (type.isInstance(t)) {
                return type.cast(t);
            }
        }
        return null;
    }

    public static ReportGeneratorDto toReportGeneratorSummaryDto(ReportGenerator r) {
        return new ReportGeneratorDto(
                r.getId(), r.getVersion(), r.getName(), null,
                r.getCreatedBy() != null ? r.getCreatedBy().getDisplayName() : null,
                r.getBuiltinKey(), ReportParameters.declared(r), keyOf(r));
    }

    public static ReportGeneratorDto toReportGeneratorDetailDto(ReportGenerator r) {
        return new ReportGeneratorDto(
                r.getId(), r.getVersion(), r.getName(), r.getText(),
                r.getCreatedBy() != null ? r.getCreatedBy().getDisplayName() : null,
                r.getBuiltinKey(), ReportParameters.declared(r), keyOf(r));
    }

    /**
     * GET /api/projects/{name}/open-issues — all unresolved issues across every project entity,
     * and (#516) on the project itself, as entity type "Project".
     * Used by the project-wide Open Issues view.
     *
     * @param minSeverity issue #338: optional, any case; only issues at or above it are listed.
     *        Absent or blank lists every issue. Anything else is a 400 naming the parameter
     *        ({@link IssueSeverity#parseMinimum}, through {@code ApiExceptionHandler}).
     */
    /**
     * #504: GET /api/projects/{name}/search?q=&type=&offset=&limit= — one page of the project's
     * requirements and issues matching {@code q} (see {@link ProjectSearchService}): the results,
     * the number of matches in all and per type. 400 with a message for a search under 2
     * characters or a bad type, offset or limit (through {@code ApiExceptionHandler}); 403 without
     * read access; 404 for no such project.
     */
    @GetMapping("/{name}/search")
    public ResponseEntity<?> searchProject(@PathVariable String name,
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) Integer offset,
            @RequestParam(required = false) Integer limit) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(projectSearchService.search(project, query, type, offset,
                    limit));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #542: GET /api/projects/{name}/entities/by-key/{key} — the goal, story, actor, use case,
     * scenario, step, glossary term, solution element, relationship, stakeholder or report with that key (any case, with Crockford's look-alikes), as
     * a reference with its type, id, name and key. 404 for no such project or key; 403 without
     * read access.
     */
    @GetMapping("/{name}/entities/by-key/{key}")
    public ResponseEntity<?> getEntityByKey(@PathVariable String name, @PathVariable String key) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return projectSearchService.findByKey(project, key)
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> notFound("No entity in the project '" + name + "' has the key '" + key
                            + "'. A key looks like GO-7Q2K9M."));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #497: what references each goal, and the requirements nothing traces to or from. #586:
     * {@code kinds}, a comma-separated list of gap kinds, keeps only those gaps. 400 for an
     * unknown kind; 403 without read access; 404 for no such project.
     */
    @GetMapping("/{name}/traceability")
    public ResponseEntity<?> getTraceability(@PathVariable String name,
            @RequestParam(required = false) String kinds) {
        try {
            Set<String> asked = TraceGapDto.parseKinds(kinds);
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(traceabilityService.traceability(project, asked));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #615: per entity type, how many the traceability checks look at and how many have a gap, for the
     * project overview and the Traceability page. The gaps themselves are in the read above. 403
     * without read access; 404 for no such project.
     */
    @GetMapping("/{name}/traceability/summary")
    public ResponseEntity<?> getTraceabilitySummary(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(traceabilityService.summary(project));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #575: GET /api/projects/{name}/diagrams/usecases?format=mermaid|plantuml — the project's use
     * case diagram (format defaults to mermaid). 400 for an unknown format; 403 without read
     * access; 404 for no such project.
     */
    @GetMapping("/{name}/diagrams/usecases")
    public ResponseEntity<?> getUseCaseDiagram(@PathVariable String name,
            @RequestParam(required = false) String format) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(umlDiagramService.useCaseDiagram(project, format));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #577: GET /api/projects/{name}/diagrams/goals?format=mermaid|plantuml&goal=&depth= — the goal
     * graph: every goal of the project, or the goal given and the goals within depth (1 to 3,
     * default 1) relations of it. 400 for an unknown format or a depth out of range; 404 for no
     * such project or a goal that isn't the project's; 403 without read access.
     */
    @GetMapping("/{name}/diagrams/goals")
    public ResponseEntity<?> getGoalGraph(@PathVariable String name,
            @RequestParam(required = false) String format,
            @RequestParam(name = "goal", required = false) Long goalId,
            @RequestParam(required = false) Integer depth) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            Goal focus = null;
            if (goalId != null) {
                focus = project.getGoals().stream().filter(g -> g.getId().equals(goalId)).findFirst()
                        .orElse(null);
                if (focus == null) {
                    return notFound("The goal " + goalId + " isn't in the project '" + name
                            + "'. goal takes the id or key (GO-...) of one of its goals.");
                }
            }
            return ResponseEntity.ok(umlDiagramService.goalGraph(project, focus, depth, format));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #575: GET /api/projects/{name}/use-cases/{useCaseId}/diagrams/{activity|sequence}
     * ?format=mermaid|plantuml&scenarioId= — one of the use case's scenarios (its primary scenario
     * when scenarioId is left out) as an activity or sequence diagram. 400 for an unknown type or
     * format or a use case with no scenario; 404 for no such project or use case, or a scenario
     * that isn't the use case's; 403 without read access.
     */
    @GetMapping("/{name}/use-cases/{useCaseId}/diagrams/{type}")
    public ResponseEntity<?> getUseCaseScenarioDiagram(@PathVariable String name,
            @PathVariable String useCaseId, @PathVariable String type,
            @RequestParam(required = false) String format,
            @RequestParam(required = false) Long scenarioId) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            UseCase useCase = itemOf(project.getUseCases(), useCaseId);
            if (useCase == null) {
                return notFound("The use case " + useCaseId + " isn't in the project '" + name
                        + "'. useCase takes the id or key (UC-...) of one of its use cases.");
            }
            Scenario scenario = null;
            if (scenarioId != null) {
                scenario = project.getScenarios().stream()
                        .filter(s -> s.getId().equals(scenarioId)).findFirst().orElse(null);
                if (!com.rreganjr.requel.service.query.diagram.UmlDiagramService
                        .isScenarioOf(useCase, scenario)) {
                    return notFound("The scenario " + scenarioId + " isn't one of the use case '"
                            + useCase.getName() + "''s scenarios. scenarioId takes the id of its primary"
                            + " scenario or one of its other scenarios; leave it out for the primary one.");
                }
            }
            return ResponseEntity.ok(umlDiagramService.scenarioDiagram(useCase, scenario, type, format));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #585: GET /api/projects/{name}/diagrams/c4?system=&view=context|container&format=mermaid|plantuml|c4plantuml
     * — one C4 view of a system, by the system's id or key (SE-...). 400 for an unknown view or
     * format; 404 for no such project or system, or a view the system doesn't have (an external
     * system, or a container view of one with no containers); 403 without read access.
     *
     * <p>#621: with {@code interactive=true} the answer also has the drawing the Model page selects
     * in and its {@code nodes}; Mermaid only, so any other format is a 400.
     */
    @GetMapping("/{name}/diagrams/c4")
    public ResponseEntity<?> getC4View(@PathVariable String name, @RequestParam String system,
            @RequestParam(required = false) String view, @RequestParam(required = false) String format,
            @RequestParam(defaultValue = "false") boolean interactive) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            com.rreganjr.requel.project.SolutionElement element = itemOf(project.getSolutionElements(), system);
            // #614: say what wasn't found and what system takes, so an MCP or CLI caller can fix the call.
            if (element == null) {
                return notFound("No system \"" + system + "\" in project \"" + name
                        + "\": system takes the id or key (SE-...) of one of its systems.");
            }
            if (element.getKind() != com.rreganjr.requel.project.SolutionElementKind.SYSTEM) {
                return notFound(element.getName() + " is a " + element.getKind().name().toLowerCase()
                        + ", not a system: system takes the id or key (SE-...) of one of its systems.");
            }
            String type = view == null || view.isBlank()
                    ? com.rreganjr.requel.service.api.dto.DiagramDto.CONTEXT : view;
            if (!interactive) {
                return ResponseEntity.ok(c4DiagramService.view(project, element, type, format));
            }
            if (format != null && !format.isBlank()
                    && !com.rreganjr.requel.service.api.dto.DiagramDto.MERMAID.equalsIgnoreCase(format)) {
                return ResponseEntity.badRequest().body(Map.of("error",
                        "An interactive view is Mermaid: leave format out, or use "
                                + com.rreganjr.requel.service.api.dto.DiagramDto.MERMAID + "."));
            }
            return ResponseEntity.ok(c4DiagramService.drawing(project, element, type));
        } catch (com.rreganjr.requel.service.query.diagram.C4DiagramService.NoSuchViewException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /** One C4 view as the gateway gives it: the diagram's text, with nothing to select in. */
    public ResponseEntity<?> getC4View(String name, String system, String view, String format) {
        return getC4View(name, system, view, format, false);
    }

    /** #585: GET /api/projects/{name}/diagrams/c4/views — the C4 views there are. */
    @GetMapping("/{name}/diagrams/c4/views")
    public ResponseEntity<?> listC4Views(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(c4DiagramService.views(project));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * #585: GET /api/projects/{name}/diagrams/c4/findings — what Structurizr's inspections found in
     * the solution model that Requel lets you fix, each naming its element or relationship.
     */
    @GetMapping("/{name}/diagrams/c4/findings")
    public ResponseEntity<?> listC4Findings(@PathVariable String name) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);
            return ResponseEntity.ok(c4DiagramService.findings(project));
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    @GetMapping("/{name}/open-issues")
    public ResponseEntity<?> getOpenIssues(@PathVariable String name,
            @RequestParam(required = false) String minSeverity) {
        return getOpenIssues(name, IssueSeverity.parseMinimum("minSeverity", minSeverity));
    }

    /**
     * The open issues of a project, at or above {@code minSeverity} (null: all of them), highest
     * severity first. The gateway calls this with the already-parsed filter.
     */
    public ResponseEntity<?> getOpenIssues(String name, IssueSeverity minSeverity) {
        try {
            Project project = projectRepository.findProjectByName(name);
            requireProjectAccess(project);

            List<OpenIssueDto> issues = new ArrayList<>();
            // #270: one staleness lookup for every entity in the project.
            AnnotationFreshness.StaleAnnotations stale = annotationFreshness
                    .staleAnnotations(project.getProjectEntities());
            for (ProjectOrDomainEntity entity : project.getProjectEntities()) {
                String entityType = entity.getProjectOrDomainEntityInterface().getSimpleName();
                for (Annotation annotation : entity.getAnnotations()) {
                    if (annotation instanceof IssueImpl issue && issue.getResolvedByPosition() == null
                            && IssueSeverity.atLeast(issue.getSeverity(), minSeverity)) {
                        issues.add(new OpenIssueDto(
                                issue.getId(),
                                issue.getText(),
                                issue.isMustBeResolved(),
                                issue.getSeverity().name(),
                                entityType,
                                entity.getId(),
                                entity.getName(),
                                issue.getSource(),
                                stale.isStale(entity, issue),
                                keyOf(entity)));
                    }
                }
            }
            // #516: issues on the project itself, such as a domain's questions (#515)
            for (Annotation annotation : project.getAnnotations()) {
                if (annotation instanceof IssueImpl issue && issue.getResolvedByPosition() == null
                        && IssueSeverity.atLeast(issue.getSeverity(), minSeverity)) {
                    issues.add(new OpenIssueDto(issue.getId(), issue.getText(),
                            issue.isMustBeResolved(), issue.getSeverity().name(), "Project",
                            project.getId(), project.getName(), issue.getSource(), false, null));
                }
            }
            // #271: highest severity first; #270: then fresh before stale; within those, the
            // pre-#271 order.
            issues.sort(Comparator.comparingInt(
                    (OpenIssueDto i) -> -AnnotationCommandRegistrar.severityRank(i.severity()))
                    .thenComparing(OpenIssueDto::stale)
                    .thenComparing(OpenIssueDto::entityType)
                    .thenComparing(OpenIssueDto::entityName)
                    .thenComparing(OpenIssueDto::issueText));
            return ResponseEntity.ok(issues);
        } catch (NoSuchProjectException e) {
            return ResponseEntity.notFound().build();
        } catch (AuthorizationException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
    }

    /**
     * Resolve a container to the detail DTO the client re-reads after an association changes.
     * Arms are ordered most-specific first: {@link UseCase} and {@link Story} implement several
     * of the container interfaces, so they must be matched before the single-interface types.
     * Returns {@code null} when the container is the project itself — no component subscribes to a
     * targeted {@code Project:<id>} channel (the sidebar uses the fixed {@code Project:0}
     * broadcast), so there is nothing to target. An unrecognized container type also returns
     * {@code null} but is logged, so a future container type surfaces in the logs instead of
     * silently going quiet. See {@code doc/work/2.0/178-association-result-extractors-plan.md} §Decisions.
     */
    public static Object toContainerDetailDto(Object container, Function<Actor, List<ActorUse>> usesOf) {
        if (container instanceof UseCase useCase) {
            return toUseCaseDetailDto(useCase);
        }
        if (container instanceof Story story) {
            return toStoryDetailDto(story);
        }
        if (container instanceof Actor actor) {
            return toActorDetailDto(actor, usesOf.apply(actor));
        }
        if (container instanceof Stakeholder stakeholder) {
            return toStakeholderDetailDto(stakeholder);
        }
        if (container instanceof ProjectOrDomain) {
            return null;
        }
        log.warn("toContainerDetailDto: unrecognized container type {}",
                container == null ? "null" : container.getClass().getName());
        return null;
    }

    /**
     * Convert a GoalContainer referer to an EntityReferenceDto.
     * GoalContainer doesn't expose getId() — we check concrete types.
     */
    private static EntityReferenceDto toEntityReference(GoalContainer container) {
        // A UserStakeholder has no entered name — its label comes from getDisplayName()
        // (which falls back to the linked user's display name), so getName() alone is blank.
        if (container instanceof Stakeholder stakeholder) {
            return new EntityReferenceDto(
                    stakeholder.getProjectOrDomainEntityInterface().getSimpleName(),
                    stakeholder.getId(), stakeholder.getDisplayName(), keyOf(stakeholder));
        }
        if (container instanceof ProjectOrDomainEntity entity) {
            String typeName = entity.getProjectOrDomainEntityInterface().getSimpleName();
            return new EntityReferenceDto(typeName, entity.getId(), entity.getName(), keyOf(entity));
        }
        if (container instanceof ProjectOrDomain pod) {
            return new EntityReferenceDto("Project", pod.getId(), pod.getName(), keyOf(pod));
        }
        // Fallback for unknown container types
        return new EntityReferenceDto("Unknown", null, container.getDescription());
    }

    /**
     * Convert a StoryContainer referer to an EntityReferenceDto.
     * StoryContainer doesn't expose getId() — we check concrete types.
     */
    private static EntityReferenceDto toEntityReference(StoryContainer container) {
        if (container instanceof ProjectOrDomainEntity entity) {
            String typeName = entity.getProjectOrDomainEntityInterface().getSimpleName();
            return new EntityReferenceDto(typeName, entity.getId(), entity.getName(), keyOf(entity));
        }
        if (container instanceof ProjectOrDomain pod) {
            return new EntityReferenceDto("Project", pod.getId(), pod.getName(), keyOf(pod));
        }
        // Fallback for unknown container types
        return new EntityReferenceDto("Unknown", null, container.getDescription());
    }

    /** #609: a 404 that says what wasn't found, so an MCP or CLI caller can fix the call. */
    private static ResponseEntity<?> notFound(String message) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", message));
    }
}
