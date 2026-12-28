# Authorization Architecture

This document describes how authorization works in the current Requel system and how it will be adapted for the new CQRS API architecture (see `doc/work/2.0/UI_REFACTOR_PLAN.md`).

## 1. Current Authorization Model

### 1.1 Two-Layer Structure

Authorization has two layers:

**Layer 1 — System Roles (coarse-grained)**

| Role Class | Purpose | Permissions |
|---|---|---|
| `SystemAdminUserRole` | Global admin | Implicit — bypasses all checks |
| `ProjectUserRole` | Project membership | `createProjects`, `inviteUsers` (via `UserRolePermission`) |
| `DomainAdminUserRole` | Legacy/disabled | Ignore |

Roles use JPA single-table inheritance (`AbstractUserRole`). A user has a set of roles. Permissions are per-role via `JpaUserRolePermission` entities in the `user_role_permissions` table.

Key methods:
- `user.hasRole(SystemAdminUserRole.class)` — check if user has a system role
- `user.hasUserRolePermission("createProjects")` — check role-level permission

**Layer 2 — Stakeholder Permissions (fine-grained, per-project)**

Each project has stakeholders (user or non-user). User stakeholders have granular permissions:

- **10 entity types:** Goal, Actor, UseCase, Story, Scenario, GlossaryTerm, Stakeholder, Annotation, Project, ReportGenerator
- **3 permission types:** Edit, Delete, Grant
- **= 30 permission combinations per stakeholder**

Permission key format: `com.rreganjr.requel.project.Goal[Edit]`

Permissions are initialized at startup by `StakeholderPermissionsInitializer` which creates all combinations. Stakeholders are granted/revoked specific permissions.

`StakeholderPermissionRules` (#75) adds what the grid alone can't say: UseCase[Edit] implies Scenario[Edit] and Actor[Edit] (granted with it), and which deletes also remove owned items the stakeholder couldn't delete directly (flagged in the stakeholder editor). To grant or revoke X, the editor must hold X and the Grant for X's type. Decisions: `doc/work/2.0/permission_model_plan.md`.

Key methods:
- `stakeholder.hasPermission(entityType, StakeholderPermissionType.Edit)`
- `stakeholder.grantStakeholderPermission(permission)`
- `stakeholder.revokeStakeholderPermission(permission)`

### 1.2 Current Enforcement — The Gap

Most authorization is enforced by **Echo2 UI panels**, not in commands:

- `AbstractRequelProjectEditorPanel.isReadOnlyMode()` checks `stakeholder.hasPermission(entityType, Edit)`
- `AbstractRequelProjectEditorPanel.isShowDelete()` checks `stakeholder.hasPermission(entityType, Delete)`
- `EditUserCommandImpl.execute()` checks `getEditedBy().hasRole(SystemAdminUserRole.class)` for username/role changes — this is **the only command** with an explicit auth check

When the UI becomes a separate Angular app calling API endpoints, the server-side UI panel checks disappear. Every command and query must enforce its own authorization.

### 1.3 Current Command Handler Chain

Commands execute through a decorator chain of `CommandHandler` implementations, configured in `commandHandlerConfig.xml`:

```
RetryOnLockFailuresCommandHandler
  → ExceptionMappingCommandHandler
    → AnalysisInvokingCommandHandler
      → DefaultCommandHandler (@Transactional → command.execute())
```

Each handler implements `CommandHandler.execute(T command)` and wraps the next handler. The `DefaultCommandHandler` at the bottom provides the `@Transactional` boundary and calls `command.execute()`.

Key interfaces in the chain:

```java
// Base command — unit of work
public interface Command {
    void execute() throws Exception;
}

// Knows who is making the change
public interface EditCommand extends Command {
    void setEditedBy(User editedBy);
}

// Triggers NLP analysis after successful edit
public interface AnalyzableEditCommand extends EditCommand {
    void setAnalysisEnabled(boolean analysisEnabled);
    void invokeAnalysis();
}
```

**Composite commands** (commands that execute sub-commands) call `getCommandHandler().execute(subCommand)` internally, which means sub-commands traverse the full handler chain including transactions and analysis.

## 2. New Authorization Architecture

### 2.1 Design Principle: Authorization in the Handler Chain

Rather than scattering auth checks inside each Command's `execute()` method, we add an **`AuthorizingCommandHandler`** to the existing handler chain. This follows the same decorator pattern as `AnalysisInvokingCommandHandler` and `ExceptionMappingCommandHandler`.

The new chain:

```
RetryOnLockFailuresCommandHandler
  → ExceptionMappingCommandHandler
    → AuthorizingCommandHandler              ← NEW
      → AnalysisInvokingCommandHandler
        → DefaultCommandHandler (@Transactional)
```

The `AuthorizingCommandHandler` inspects the command before delegating to the next handler. If the user is not authorized, it throws an `AuthorizationException` before the command enters the transactional boundary.

### 2.2 AuthorizableCommand Interface

Following the same pattern as `EditCommand` (which adds `setEditedBy`) and `AnalyzableEditCommand` (which adds `invokeAnalysis`), we introduce an `AuthorizableCommand` interface that exposes what the handler needs to check authorization:

```java
/**
 * A command that declares its authorization requirements.
 * The AuthorizingCommandHandler inspects this interface to determine
 * if the current user is permitted to execute the command.
 */
public interface AuthorizableCommand extends EditCommand {

    /**
     * The authorization requirement for this command.
     * Returns null if no authorization check is needed (open commands).
     */
    AuthorizationRequirement getAuthorizationRequirement();
}
```

**Implementation note — `getEditedBy()` gap:** The current `EditCommand` interface only exposes `setEditedBy(User)`. The getter (`getEditedBy()`) is declared as `protected` in each command base class (`AbstractEditProjectCommand`, `EditUserCommandImpl`, etc.) — not on the interface. The `AuthorizingCommandHandler` needs to read the user via `getEditedBy()`. Fix: add `User getEditedBy()` to the `EditCommand` interface and adjust the existing `protected` implementations to `public`. This is a safe change — all existing callers use `setEditedBy()`, and the getter is already implemented in every command hierarchy.

`AuthorizationRequirement` is a sealed interface with variants for each authorization pattern:

```java
public sealed interface AuthorizationRequirement {

    /** User must have the specified system role (e.g., SystemAdminUserRole). */
    record RequiresSystemRole(Class<? extends UserRole> roleType)
        implements AuthorizationRequirement {}

    /** User must have the specified role-level permission (e.g., "createProjects"). */
    record RequiresRolePermission(String permissionName)
        implements AuthorizationRequirement {}

    /** User must be a stakeholder on the target project with the specified permission. */
    record RequiresStakeholderPermission(
        Class<?> entityType,
        StakeholderPermissionType permissionType
    ) implements AuthorizationRequirement {}
}
```

### 2.3 AuthorizingCommandHandler Implementation

```java
public class AuthorizingCommandHandler implements CommandHandler {

    private final CommandHandler delegate;
    private final ProjectRepository projectRepository;

    public AuthorizingCommandHandler(CommandHandler delegate,
                                     ProjectRepository projectRepository) {
        this.delegate = delegate;
        this.projectRepository = projectRepository;
    }

    @Override
    public <T extends Command> T execute(T command) throws Exception {
        if (command instanceof AuthorizableCommand authCmd) {
            checkAuthorization(authCmd);
        }
        return delegate.execute(command);
    }

    private void checkAuthorization(AuthorizableCommand command) {
        AuthorizationRequirement req = command.getAuthorizationRequirement();
        if (req == null) return; // no restriction

        // The user is already set via EditCommand.setEditedBy()
        User user = command.getEditedBy();

        switch (req) {
            case RequiresSystemRole r -> {
                if (!user.hasRole(r.roleType())) {
                    throw new AuthorizationException(
                        "Requires role: " + r.roleType().getSimpleName());
                }
            }
            case RequiresRolePermission r -> {
                if (!user.hasUserRolePermission(r.permissionName())) {
                    throw new AuthorizationException(
                        "Requires permission: " + r.permissionName());
                }
            }
            case RequiresStakeholderPermission r -> {
                // Command must provide the project context
                if (command instanceof ProjectScopedCommand psc) {
                    Stakeholder stakeholder = projectRepository
                        .getStakeholderForUser(psc.getProject(), user);
                    if (!stakeholder.hasPermission(
                            r.entityType(), r.permissionType())) {
                        throw new AuthorizationException(
                            "Requires stakeholder permission: "
                            + r.entityType().getSimpleName()
                            + "[" + r.permissionType() + "]");
                    }
                } else {
                    throw new AuthorizationException(
                        "Stakeholder permission required but command "
                        + "does not provide project context");
                }
            }
        }
    }
}
```

### 2.4 ProjectScopedCommand Interface

For stakeholder permission checks, the handler needs to know which project the command operates on. Commands that work within a project context implement:

```java
/**
 * A command that operates within a specific project.
 * Used by AuthorizingCommandHandler to resolve the stakeholder
 * and check project-level permissions.
 */
public interface ProjectScopedCommand {
    Project getProject();
}
```

Most project commands already have access to the project — they receive it as a setter or resolve it during setup. This interface just exposes it for the handler to read.

### 2.5 Nested (Composite) Command Authorization

Composite commands call `getCommandHandler().execute(subCommand)` internally, which means sub-commands traverse the full handler chain — including the `AuthorizingCommandHandler`.

This is the right behavior with one important consideration: **who is the user for the sub-command?**

There are two cases:

**Case 1: User-initiated sub-commands** — The parent command sets the same `editedBy` user on the sub-command. The sub-command's `getAuthorizationRequirement()` is checked against that user. This is correct — the user must be authorized for all operations their top-level action triggers.

**Case 2: System-initiated sub-commands** — Some commands are triggered by the NLP assistant or other system processes. These run as the "assistant" user. The assistant's authorization must be set up so it has the necessary permissions. The `AuthorizingCommandHandler` checks the assistant user the same way it checks any user.

**Case 3: Steps of an operation (#75)** — Some sub-commands are part of what the parent's permission already covers: deleting a goal detaches it from its containers and removes the notes only on it. The parent creates these with `CascadeAuthorizable.cascade(this, step)`, which records the root command that authorized it. `AuthorizingCommandHandler` checks the step against that root rather than its own requirement, and accepts it only while the root is executing on the same thread, passed its own check, and runs as the same user. A step sent on its own, or after its parent has finished, is refused. Sub-commands that are separate operations (EditUseCase creating its primary scenario, resolve-issue actions editing the entity) are not steps, and Case 1 applies.

This means authorization is checked at every level in a composite command. Each sub-command declares its own requirement, or is a step checked against its parent, and the handler verifies it. There is no "trusted internal" bypass — the handler chain is the single enforcement point.

### 2.6 Where Each Interface Lives

| Interface | Module | Rationale |
|---|---|---|
| `AuthorizableCommand` | `platform-core` | Alongside `Command`, `EditCommand` |
| `AuthorizationRequirement` | `platform-core` | Used by handler and commands |
| `AuthorizingCommandHandler` | `requel-app` | Needs `ProjectRepository` — wired in handler chain config |
| `ProjectScopedCommand` | `project-domain` | Project-specific concept |
| `AuthorizationException` | `platform-core` | Alongside other exceptions |

### 2.7 Example: EditGoalCommandImpl

```java
public class EditGoalCommandImpl extends AbstractEditProjectOrDomainEntityCommand
    implements EditGoalCommand, ApiCommand<EditGoalInput>,
               AuthorizableCommand, ProjectScopedCommand {

    // ... existing fields and constructor ...

    @Override
    public AuthorizationRequirement getAuthorizationRequirement() {
        return new RequiresStakeholderPermission(Goal.class, Edit);
    }

    @Override
    public Project getProject() {
        return this.project; // already available from setup
    }

    @Override
    public void applyInput(EditGoalInput input) {
        // ... map DTO fields to command ...
    }

    @Override
    public void execute() throws Exception {
        // ... existing business logic, no auth check needed here ...
    }
}
```

### 2.8 Example: EditUserCommandImpl

```java
public class EditUserCommandImpl extends AbstractUserCommand
    implements EditUserCommand, ApiCommand<EditUserInput>,
               AuthorizableCommand {

    @Override
    public AuthorizationRequirement getAuthorizationRequirement() {
        // Only system admins can edit other users' roles/username
        // Self-edit of password/name is handled separately
        if (isEditingOtherUser() || isChangingRoles()) {
            return new RequiresSystemRole(SystemAdminUserRole.class);
        }
        return null; // self-edit, no special role needed
    }

    // ... no need for the manual hasRole check in execute() anymore ...
}
```

### 2.9 Handler Chain Configuration

Updated `commandHandlerConfig.xml`:

```xml
<bean id="commandHandler"
      class="com.rreganjr.command.RetryOnLockFailuresCommandHandler">
  <constructor-arg index="0">
    <bean class="com.rreganjr.command.ExceptionMappingCommandHandler">
      <constructor-arg index="0">
        <bean class="com.rreganjr.repository.jpa.ExceptionMapper"/>
      </constructor-arg>
      <constructor-arg index="1">
        <bean class="com.rreganjr.requel.command.AuthorizingCommandHandler">
          <constructor-arg index="0">
            <bean class="com.rreganjr.requel.command.AnalysisInvokingCommandHandler">
              <constructor-arg index="0">
                <bean class="com.rreganjr.command.DefaultCommandHandler"/>
              </constructor-arg>
            </bean>
          </constructor-arg>
          <constructor-arg index="1">
            <ref bean="projectRepository"/>
          </constructor-arg>
        </bean>
      </constructor-arg>
    </bean>
  </constructor-arg>
  <constructor-arg index="1">
    <ref bean="projectRepository"/>
  </constructor-arg>
</bean>
```

Note: `AuthorizingCommandHandler` is placed **inside** `ExceptionMappingCommandHandler` so that `AuthorizationException` gets mapped to the appropriate HTTP response (403 Forbidden) by the exception mapping layer.

## 3. Query Authorization

Read endpoints don't go through the command handler chain. Authorization for queries is enforced in the REST controller or a service layer:

### 3.1 Project Access Check

```java
@Service
public class ProjectAccessChecker {

    private final ProjectRepository projectRepository;

    /** Verifies the user is a stakeholder on this project. */
    public Stakeholder requireStakeholder(Project project, User user) {
        try {
            return projectRepository.getStakeholderForUser(project, user);
        } catch (NoSuchStakeholderException e) {
            throw new AuthorizationException(
                "User is not a stakeholder on project: " + project.getName());
        }
    }

    /** SystemAdmin can see everything; others only their projects. */
    public boolean canAccessProject(Project project, User user) {
        if (user.hasRole(SystemAdminUserRole.class)) return true;
        try {
            projectRepository.getStakeholderForUser(project, user);
            return true;
        } catch (NoSuchStakeholderException e) {
            return false;
        }
    }
}
```

### 3.2 Query Controller Usage

```java
@RestController
@RequestMapping("/api/projects/{projectId}")
public class ProjectGoalQueryController {

    @GetMapping("/goals")
    public Page<GoalDto> listGoals(
            @PathVariable Long projectId,
            @AuthenticationPrincipal JwtUser principal,
            Pageable pageable) {
        Project project = projectRepository.get(projectId);
        User user = currentUserResolver.resolve(principal);
        projectAccessChecker.requireStakeholder(project, user);
        return goalQueryService.listGoals(project, pageable);
    }
}
```

### 3.3 Admin-Only Endpoints

System admin endpoints use Spring Security's `@PreAuthorize` or URL-based security config:

```java
@Configuration
public class SecurityConfig {
    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) {
        http.authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/admin/**").hasRole("SYSTEM_ADMIN")
            .requestMatchers("/api/auth/login").permitAll()
            .requestMatchers("/api/**").authenticated()
        );
        // ...
    }
}
```

An organization's AI definitions (#370) follow this split. The reads are under
`/api/admin/organizations/{name}/definitions`, so only a SystemAdmin reaches them. The writes are
the project definition commands given `organizationName` instead of `projectName`, and
`AssistantDefinitionCommandImpl.getAuthorizationRequirement()` then returns
`RequiresSystemRole(SystemAdminUserRole.class)` rather than `AssistantDefinition[Edit]` on a
project.

Domains (#514) are open to read and closed to write. `GET /api/domains` and
`GET /api/domains/{key}` are under `/api/**`, so anyone signed in reads them; a domain has no
stakeholders and no project permission applies. Loading one is the `LoadDomain` command, whose
`getAuthorizationRequirement()` returns `RequiresSystemRole(SystemAdminUserRole.class)`: a domain is
visible to every user of the install. `LoadDomain` is on the gateway allowlist so the CLI and MCP
clients can load domains; the role check is still the command's. No project read or command
reaches a domain's entities: project commands look entities up within the named project, and
`ProjectRepository.findById` treats an entity a domain owns as not found.

A domain's draft (#646) is closed to read as well. `GET /api/domains/{key}/draft`, `/draft/preview` and
`/draft/review` answer 403 to anyone but a SystemAdmin, and `SaveDomainDraft`, `RebaseDomainDraft`,
`DiscardDomainDraft` and `PublishDomainDraft` return the same `RequiresSystemRole` as `LoadDomain`. They
are on the gateway denylist: an outside client loads a whole file with `LoadDomain`.

## 4. Angular Permission Exposure

The Angular app needs permission information to configure the UI (show/hide edit buttons, delete buttons, etc.).

### 4.1 System Roles — In the JWT

The JWT token includes the user's system roles:

```json
{
  "sub": "ron",
  "roles": ["PROJECT_USER"],
  "permissions": ["createProjects"],
  "exp": 1234567890
}
```

Angular reads these from the token for system-level UI decisions:

- **Admin sidebar panel**: visible only when `roles` contains `SYSTEM_ADMIN`
- **Projects sidebar panel**: visible only when `roles` contains `PROJECT_USER` (or `SYSTEM_ADMIN`)
- **New / Import buttons** (in Projects panel): visible only when `permissions` contains `createProjects`
- **Project tree**: shows only projects where the user is a `UserStakeholder` (admins see all); the server-side `GET /api/projects` endpoint already filters by stakeholder membership

### 4.2 Project Permissions — Via API Endpoint

Project-level stakeholder permissions are too granular and project-specific for the JWT. They are fetched per-project:

```
GET /api/projects/{projectId}/my-permissions
→ {
    "stakeholderId": 42,
    "permissions": ["Goal[Edit]", "Goal[Delete]", "Actor[Edit]", ...]
  }
```

### 4.3 Angular PermissionService

```typescript
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private projectPermissions = signal<Map<number, string[]>>(new Map());

  // System-level (from JWT)
  readonly isSystemAdmin = computed(() =>
    this.authService.roles().includes('SYSTEM_ADMIN'));

  readonly canCreateProjects = computed(() =>
    this.authService.permissions().includes('createProjects'));

  // Project-level (fetched from API, cached per project)
  loadProjectPermissions(projectId: number): void {
    this.http.get<MyPermissionsDto>(
      `/api/projects/${projectId}/my-permissions`
    ).subscribe(result => {
      this.projectPermissions.update(map => {
        const next = new Map(map);
        next.set(projectId, result.permissions);
        return next;
      });
    });
  }

  hasPermission(projectId: number, entityType: string,
                permissionType: string): Signal<boolean> {
    return computed(() => {
      const perms = this.projectPermissions().get(projectId) ?? [];
      return perms.includes(`${entityType}[${permissionType}]`);
    });
  }
}
```

### 4.4 Usage in Components

```typescript
@Component({
  template: `
    @if (canEditGoal()) {
      <button (click)="edit()">Edit</button>
    }
    @if (canDeleteGoal()) {
      <button (click)="delete()">Delete</button>
    }
  `
})
export class GoalEditorComponent {
  private permissions = inject(PermissionService);
  projectId = input.required<number>();

  canEditGoal = computed(() =>
    this.permissions.hasPermission(this.projectId(), 'Goal', 'Edit')());
  canDeleteGoal = computed(() =>
    this.permissions.hasPermission(this.projectId(), 'Goal', 'Delete')());
}
```

## 5. Authorization Error Handling

### 5.1 HTTP Response

`AuthorizationException` maps to HTTP 403 Forbidden with a structured error body:

```json
{
  "error": "FORBIDDEN",
  "message": "Requires stakeholder permission: Goal[Edit]",
  "timestamp": "2026-03-06T12:00:00Z"
}
```

The `ExceptionMappingCommandHandler` wraps the `AuthorizingCommandHandler`, so authorization failures are converted to the appropriate application exception type before reaching the REST layer.

### 5.2 Angular Error Handling

The Angular HTTP interceptor handles 403 responses:

- Display a notification ("You don't have permission to perform this action")
- Do not redirect — the user stays on the current page
- Optionally refresh permissions in case they changed

### 5.3 Required Password Change (#381)

A user can be flagged "must change password" (`users.must_change_password`). The built-in
`admin` is flagged at every startup while its password is still `admin`
(`DefaultAdminPasswordInitializer`, off when `requel.admin.force-password-change=false`, as in the
`dev` and `test` profiles), and an admin can set the flag on any user (`EditUser.mustChangePassword`).
The same check flags a `project` user whose password is still `project`. Every install had one until
2.3; now only the `dev` and `test` profiles create it (`requel.dev.project-user.enabled`, #701).

A flagged user can sign in, but every authentication path gives them the single authority
`PASSWORD_CHANGE_REQUIRED` instead of their roles:

- a login JWT carries the `pwdChange` claim (the JWT path makes no per-request database lookup, so
  a flag set while a user is signed in applies at their next sign-in);
- a personal access token and an MCP OAuth token load the owner live, so the flag applies at once;
- the OAuth sign-in form (MCP clients, `requel login --oauth`) refuses a flagged user with a
  message to change the password in Requel first.

`PasswordChangeRequiredFilter`, in both the `/api/**` chain and the MCP/gateway chain, answers
403 with `"error": "PASSWORD_CHANGE_REQUIRED"` to every request from such a caller except
`POST /api/auth/login`, `GET /api/auth/me` and `POST /api/auth/password`. The last changes the
password (current password required, new one different), clears the flag and returns a fresh
token. In Angular, `authGuard` sends a flagged user to `/change-password`, and the interceptor does
the same on a `PASSWORD_CHANGE_REQUIRED` 403.

## 6. Assistant Identity and Permissions

Three different identities write through the command chain, and they are authorized
differently. Getting them mixed up is what issue #302 was.

| Writer | `editedBy` | Authorized as |
|---|---|---|
| A person in the UI | the logged-in user, from the `SecurityContext` | their own stakeholder permissions |
| An agent over MCP / the command gateway | the logged-in user, stamped by `InProcessCommandGateway` | that person's permissions — an agent acts for whoever is signed in |
| A background assistant run | the `assistant` user, resolved by `CommandBackedAssistantResultApplicator` from `AssistantContext.assistantUser()` | the assistant's own stakeholder permissions |

The third row is the one worth stating out loud. An assistant's findings are the assistant's,
so they are authored by the assistant and authorized by what the assistant may do — not by
whoever happened to save the entity that set the run going. Before #302 the applicator used
`AssistantContext.triggeringUser()` for every write, which made findings look hand-written and
quietly borrowed that person's permissions.

### 6.1 What the assistant holds

`ProjectRepository.findAssistantStakeholderPermissions()` is the single definition:

- `Annotation[Edit]` — every annotation the assistants write: notes, issues, positions,
  arguments, and the lexical subclasses that inherit the requirement.
- `Annotation[Delete]` — not optional. An assistant retracts its own stale findings on each
  re-run (`CommandBackedAssistantResultApplicator.reconcileStaleFindings`), which runs the
  delete commands.

Nothing else. `Annotation[Grant]` exists as a permission row but nothing the assistant runs
requires it, and the assistant deliberately cannot edit goals, stories, actors, the glossary or
the project itself.

Three places must agree, and all three ask the repository rather than keeping their own list:
`EditProjectCommandImpl.createProject()`, `ImportProjectStreamingCommandImpl.addUserAsStakeholder()`
and `RepairProjectStakeholdersCommand`. The repair command is the only one that *revokes*: a
project imported before #302 had the assistant granted the full matrix by the import loop, and
narrowing that is what makes "the assistant holds the same set however the project was created"
true. Human stakeholders are only ever topped up.

### 6.2 The one write that is not an annotation

While analyzing text, an assistant that finds a phrase matching an existing glossary term
records the analyzed entity as a *referer* on that term. That went through
`EditGlossaryTermCommand`, which requires `GlossaryTerm[Edit]` — a permission the assistant
should not need for what is a back-reference. It now goes through
`AddGlossaryTermRefererCommand`, which requires `Annotation[Edit]` and can change nothing else
about the term. `EditGlossaryTermCommand` still requires `GlossaryTerm[Edit]` unconditionally,
including for the user-facing "Add to Glossary" resolver.

### 6.3 Reads

Reads are not permission-gated the way writes are. `ProjectQueryController.requireProjectAccess`
needs a stakeholder row or the system-administrator role, so the assistant's row is enough on
its own, and in-process assistants read through the repositories with no check at all.

## 7. Migration Approach

### Phase 0 — Foundation (UI_REFACTOR_PLAN Phase 0)
- Add `AuthorizableCommand`, `AuthorizationRequirement`, `ProjectScopedCommand` interfaces
- Add `AuthorizingCommandHandler` to the handler chain
- Add `AuthorizationException`
- Add `ProjectAccessChecker` service

### Phase 2 — Project CRUD (UI_REFACTOR_PLAN Phase 2)
- Add `GET /api/projects/{projectId}/my-permissions` endpoint (needed once project-scoped UI appears)
- Implement Angular `PermissionService` — system roles from JWT, project permissions from the my-permissions endpoint
- Wire permission checks into project editor and stakeholder components

### Per-Phase (as commands are API-enabled)
- Each command that implements `ApiCommand<T>` also implements `AuthorizableCommand`
- Add `getAuthorizationRequirement()` returning the appropriate requirement
- Project-scoped commands implement `ProjectScopedCommand`
- Query controllers use `ProjectAccessChecker`

## 8. Summary

| Concern | Where | How |
|---|---|---|
| Authentication | JWT filter (Spring Security) | Already planned in UI_REFACTOR_PLAN.md Section 3.4 |
| System role check | Spring Security config + JWT roles | URL rules for `/api/admin/**` |
| Command authorization | `AuthorizingCommandHandler` in handler chain | Inspects `AuthorizableCommand.getAuthorizationRequirement()` |
| Nested command auth | Same handler chain | Sub-commands go through full chain; each declares its own requirement |
| Query authorization | `ProjectAccessChecker` in controllers | Verifies stakeholder membership before returning data |
| Angular UI gating | `PermissionService` + signals | System roles from JWT, project permissions from API endpoint |
| Assistant writes | `CommandBackedAssistantResultApplicator` | Authored as the `assistant` user; authorized by `findAssistantStakeholderPermissions()` (§6) |
