# #609 2.2.0-rc2 acceptance findings — plan

https://github.com/rreganjr/Requel/issues/609

## Summary

The rc2 manual pass (`520-manual-test-plan.md`) found 24 problems, filed as #609's body (finding 1)
and its comments (2–24). None blocks the main flows, and none loses data on a fresh install; most
are rough edges a first user would trip on. They land as one branch and one PR (decided
2026-12-16), then rc3.

They fall into five areas:

| Area | Findings | Kind of change |
|---|---|---|
| Web Application domain and its checks | 1, 3, 7, 14 (content), and the validator | Domain file version 3, a new `DomainFileChecker` rule, a domain IT that runs analysis |
| Backend behaviour | 4, 6, 15, 18, 21, 22, 24 | Assistant, Traceability, SPA forwarding, C4 styles, EARS XSLT, import review, MCP messages |
| App shell and shared UI | 5, 8, 9, 11, 12, 19 | Search box, permission cache, auto-grow text, sidebar, editor list buttons, dropdown overlays |
| Feature pages | 2, 10, 13, 14 (UI), 16, 17, 20, 22, 23 | Sources, Open issues, bulk summary, goal graph, model tree and relationship editor, import review, new-project wizard |
| Docs | 25 (proposed, below) | `docker-compose.yml` and `INSTALL.md` |

No Flyway migration is needed if decision D5 below goes the recommended way. The domain moves to
version 3 as a file; the loader replaces version 2 at startup, and existing projects are offered
the update (`DOMAINS.md`, "Adding a domain to a project").

Estimate: 8 points (about 8 working days); the retro is measured.

## Locked decisions

- One ticket, one PR for every rc2 finding (2026-12-16), then rc3.
- Not fixed here, filed on `v2.3`: restoring a baseline over its project (#610) and actors that are
  systems in C4 (#611).
- Unknown MCP arguments stay tool errors with `isError`, as now; #580's docs say so (finding 24).
- A container-to-component relationship across containers stays allowed (C4 permits it).

## Decisions needed before "go"

| # | Finding | Question | Recommendation |
|---|---|---|---|
| D1 | 6 | Traceability rules: skip assistant stakeholders; a `constraint` goal isn't "not realized"; a goal counts as realized when a goal refining it is (transitively) | All three, as written in finding 6 |
| D2 | 12 | After **Save** in an editor: stay on the editor, or go back to where the user came from? (Today it goes to the type's list.) | Stay on the editor, with the saved toast; the list button and the header's back arrow cover leaving |
| D3 | 7 | Site Administrator, used by nothing: give it a use case, or drop it from the base set? | Give it a base-set use case, "Update the site's settings and pages", with one scenario; content needs your review |
| D4 | 14 | New base-set quality goal "Easy to use" refined by "Visitors find what they came for" and "Works on phones and desktops"? | Yes |
| D5 | 22.2 | AI-written descriptions reworded on every extraction look like updates. Track the source passage per entity (a migration), or never propose changes to AI-written fields of an existing entity unless the passage's verbatim fields changed? | The second: no migration. A re-import proposes an update only when a field taken verbatim from the document (name, a quoted step) differs; AI-written descriptions of existing entities are left alone, and the review says so |
| D6 | 25 | Proposed during the pass, not yet on #609: the shipped `docker-compose.yml` (and `docker-compose.local-ai.yml`) run MySQL with its binary log on, so the first-start dictionary load wrote gigabytes and filled a Docker disk. Add `command: ["--disable-log-bin"]` and a disk-space line in `INSTALL.md`? With it off, a fresh rc2 start took 66 s | Yes; post it as a #609 comment first |

## The work

### A. Web Application domain, version 3 (findings 1, 3, 7, 14)

`modules/requel-app/src/main/resources/domains/web-application.xml`, `version="3"`:

1. Add `<actors><actorRef>` to the four use cases whose steps name an actor they don't list:
   Check out and Cancel a subscription (Payment Provider), Sign in with single sign-on (Identity
   Provider), Report a post (Moderator). (1)
2. Rewrite scenarios so actor and system steps alternate, starting with Pay for an order: add
   "The system shows the payment form" after "reviews what they chose", and merge "records the
   order" with "shows a confirmation and emails it". The IT in step 5 finds any others. (3)
3. Give every use case `<goals><goalRef>`: Check out → Take payments online; Sign up, Sign in,
   Reset a forgotten password, Sign in with single sign-on → People can have an account; and the
   rest to the goal each serves. (7)
4. D3: Site Administrator's use case. (7)
5. D4: "Easy to use" with `Refines` from the two goals. (14)

`modules/domain-format/.../DomainFileChecker.java`: a new check, "the step 'ID' names the actor
'ID', which the use case 'ID' that reaches its scenario neither has as primary actor nor lists",
with its line number. Row in `doc/guides/DOMAINS.md` "Checking a file". (1)

`WebApplicationDomainIT`: a new test that adds the domain to a project, answers every question
with every option down every branch (one project per path, as the follow-ons branch), runs
analysis, and asserts the domain's own content raises no step-sequence (#455), step-structure or
actor-not-in-the-use-case (#468) issue, and Traceability reports no `USE_CASE_WITHOUT_GOAL` and
no `ACTOR_NOT_USED`. Fails on version 2. (1, 3, 7)

### B. Backend

| Finding | Change | Where |
|---|---|---|
| 4 | A **Merge all** position when an issue offers two or more merges; runs of the same actor merge into one step; all-or-nothing when any pair's names changed | `StepSequenceAssistant`, `CommandBackedAssistantResultApplicator` (`MERGE_STEPS`) |
| 6 | D1's rules; matrix status `CONSTRAINT` and `THROUGH_REFINING_GOALS` besides realized / not realized | `TraceabilityService` (assistants via `User.isAssistant`), `GoalTraceDto`, the CLI and gateway share it |
| 15 | Replace the `[^\.]*` segment patterns with a static-resource resolver that serves `index.html` for a GET outside `/api/**` and `/actuator/**` that accepts `text/html` and matches no file | `SpaController` → a `WebMvcConfigurer` resource handler; `FallbackSecurityConfig` unchanged |
| 18 | The C4 palette with explicit text colours; transparent boundaries; same in the DSL and C4-PlantUML exports | `C4Workspace` styles |
| 21 | Base-form the verb after every `" and "`, not just the first | `xslt/project2requirements-md.xslt`, its golden files |
| 22.2 | D5 | the import's candidate matching in `service/docimport` |
| 22.3 | Map AI failures to a sentence for people; the CLI's authentication failure to "The AI CLI isn't signed in. Run `claude`, sign in, then try again."; no class names, no `subtype` prefix | `CliAiAnalysisClient`, the import session's `errorSummary` |
| 24 | A lookup argument that matches nothing gets a message naming the argument, the value and what it takes, from the read controllers (today a body-less 404 reaches MCP as "404 NOT_FOUND") | the diagram read in `service-impl`, then the other gateway reads with lookup arguments; `McpReadService` passes it through |

### C. App shell and shared UI

| Finding | Change | Where |
|---|---|---|
| 5 | The search hint positioned absolutely under the input, hidden with `visibility` | `features/search/project-search-box.ts` |
| 8 | Clear `PermissionService` on login, logout and token change; reload a project's permissions after an authorization 403 | `core/auth.service.ts`, `core/permission.service.ts`, `core/command.service.ts` |
| 9 | `appAutoGrow`: resizes on value change only, keeps the scroll container's `scrollTop`, honours `max-height`; replaces `[autoResize]` in the 12 components that use it | new `shared/auto-grow.ts`; goal, story, actor, scenario, step, use case, term, stakeholder, project, definition, element and relationship editors |
| 11 | Tree `[selection]` derived from the route on `NavigationEnd`; a click navigates on select and on unselect | `shared/sidebar-nav.ts` |
| 12 | Each editor's **Back** becomes a list button named for the list ("Goals", "Use cases", …); D2 for Save | the 11 editors with `label="Back"` (the 10 entity editors and the report editor) |
| 19 | `overlayAppendTo: 'body'` in `providePrimeNG`; find and remove the ~24 px the document scrolls | `app.config.ts`, layout styles |

### D. Feature pages

| Finding | Change | Where |
|---|---|---|
| 2 | A `requel-domain` source shows the domain's name (linked), version, and the option's text or "base set"; raw values in a tooltip; raw when the domain isn't loaded | `shared/sources-section.ts`, `GET /api/domains/{key}` |
| 10 | `entityRoute()` gets `Project` → the overview with fragment `annotations`; the overview scrolls its annotations into view; Open issues and search use `entityRoute()` | `shared/entity-routes.ts`, `features/open-issues/open-issues.ts`, `features/search/project-search.ts`, `features/projects/project-workspace.ts` |
| 13 | Heading from the counts ("No suggested fixes applied" when none were done); details open when nothing was done | `features/open-issues/open-issues.ts` |
| 14 | Depth control labelled "Show goals up to 1 / 2 / 3 relations away"; a goal with no relations shows a sentence instead of the diagram | `features/goals/goal-graph.ts` |
| 15 | An id that isn't a positive whole number shows the not-found state without a request | the shared editor shell (`shared/entity-editor.ts`) or each editor's id parsing |
| 16 | A drop on a node that can't hold the dragged element goes beside it when the node's parent can | `features/model/model-page.ts` (`onNodeDrop`), `model-rules.ts` |
| 17 | **Swap** on new and saved relationships; **Change** on a saved relationship's ends; **New relationship to here** | `features/model/model-relationship-editor.ts`, `solution-element-editor.ts` |
| 20 | Use cases chosen on a new relationship, sent as `useCaseIds` with the create; the hint names use cases | `features/model/model-relationship-editor.ts` |
| 22.1, 22.4 | **Unchanged** label for a candidate equal to its entity, left out of the Apply count; sticky header with Discard and Apply | `features/document-import/document-import-review.ts` |
| 23 | The wizard waits for the idea outcome before Done navigates; an overview banner for a ready or partly accepted import; a hint after the first Accept; a guard before leaving with accepted, unapplied candidates | `features/projects/project-editor.ts`, `project-workspace.ts`, `document-import-review.ts` |

## Order

1. A (domain v3, checker, IT): content first, so later UI checks run against the new domain.
2. B backend items, each with its tests.
3. C shell items, 9 and 19 first: they change how every page responds to clicks, and the e2e for
   the others depends on them.
4. D page items.
5. Docs: `DOMAINS.md` checker row; D6 if accepted; `520-manual-test-plan.md` step 1.7a stays as
   written for rc3.
6. `tmp/609-verify.sh`: `mvn clean verify`; `CI=1 npm test -- --watch=false`; both `tsc` checks;
   `ng build --configuration development`. e2e in CI.

## Test plan

- **Java:** `DomainFileCheckerTest` (the new rule, with a line number); `WebApplicationDomainIT`
  (every path, no assistant issues from domain content, no use-case-without-goal or unused-actor
  gaps); `StepSequenceAssistantTest` (Merge all, a run of three, a stale pair refuses all);
  `TraceabilityServiceTest` (assistant stakeholders, constraint, refined goals, a goal refined
  only by unrealized goals); a MockMvc IT on SPA forwarding (a project name with a dot, deep
  paths, a missing `.png` and `.js` still 404, `/api/**` untouched); C4 Mermaid output (element
  styles, no `#ffffff` boundary); EARS golden files (finding 21's two sentences); import tests with
  the keyless dev provider (unchanged candidates, a reworded AI description of an unchanged
  passage, the CLI authentication message); MCP lookup messages (a lockstep test over the
  catalog's lookup arguments).
- **Unit (Angular):** the auto-grow directive; `PermissionService` across a sign-out; the sidebar's
  route-derived selection; `entityRoute()` for every type including `Project`; the search hint's
  visibility; the bulk summary heading; goal graph with no relations; drop resolution; Swap and
  Change; use cases on a new relationship; the review's Unchanged label and leave guard; the
  wizard waiting for the idea outcome; editors' list buttons and id parsing.
- **e2e:** one click on Add Goal on a long story opens the selector and doesn't scroll; one click
  on the highlighted sidebar item from an editor navigates; the Traceability filter opens and an
  option is chosen with a slow pointer move; sign out and in as another user, no Approve;
  a project named with a dot reloads; dragging a component among another container's components
  moves it; new project from an idea opens its review.
- **Manual (rc3):** the affected steps of `520-manual-test-plan.md`, plus 1.7a (the version 3
  update on a version 2 project).

## Out of scope

- #610 restore a baseline over its project; #611 actors that are systems in C4.
- Preventing architecturally odd relationships (a storefront calling a repository): a review
  assistant's job, not a rule.
- Accepting a use case's exact name in MCP lookup arguments (finding 24 calls it optional).

## Risks

- **Auto-grow (9)** touches 12 editors' forms. The directive keeps the PrimeNG `pTextarea`
  styling and only replaces the resize; each editor's existing specs run unchanged.
- **SPA forwarding (15)** decides which requests reach the app and which 404. The IT covers
  static files, missing files, API routes and deep links; the Container Publish smoke test
  covers the built image.
- **Overlays on the body (19)** change where every dropdown renders. Dropdowns in dialogs already
  use the body. Check the e2e page objects that locate overlay options by container.
- **Domain v3 (A)** replaces v2 on every server at startup. A project on v2 keeps working and is
  offered the update; the "different steps" issue (#581) appears on scenarios whose steps changed,
  which is the designed path.
- **Size.** 24 findings in one PR is a long review. The PR body lists them by area with the
  finding numbers, and each commit message line 1 carries the issue URL as usual.

## AC mapping

| Finding | AC covered by |
|---|---|
| 1 | `WebApplicationDomainIT`, `DomainFileCheckerTest`, domain v3 loads |
| 2 | sources-section spec |
| 3 | `WebApplicationDomainIT` |
| 4 | `StepSequenceAssistantTest`, applicator test |
| 5 | search box spec, manual |
| 6 | `TraceabilityServiceTest` |
| 7 | `WebApplicationDomainIT` |
| 8 | permission service spec, e2e |
| 9 | auto-grow spec, e2e |
| 10 | `entityRoute()` spec, open-issues and search specs |
| 11 | sidebar spec, e2e |
| 12 | editor specs |
| 13 | open-issues spec |
| 14 | goal-graph spec, `WebApplicationDomainIT` (goal relations) |
| 15 | SPA MockMvc IT, editor specs, e2e |
| 16 | drop-resolution spec, e2e |
| 17 | relationship editor spec |
| 18 | C4 output test, manual (dark mode) |
| 19 | e2e, document-height check |
| 20 | relationship editor spec, #584 e2e extended |
| 21 | EARS golden files |
| 22 | import tests, review spec |
| 23 | wizard and review specs, e2e |
| 24 | MCP lookup lockstep test |
