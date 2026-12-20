# 2.2.0 manual test plan (#520)

## Summary

A hands-on pass over what's new in 2.2, run against a release candidate image before it is tagged
`2.2.0`. CI already covers the acceptance criteria with unit, integration and e2e tests; this pass
is for what tests miss: whether each feature makes sense, looks right and works end to end on a
real install. Allow about three hours, or two without the AI sections.

The sections build on each other: section 1 creates the **Web Shop rc2** project that most later
sections use. Tick each box as it passes. File any failure in the rc's findings ticket (one ticket
per rc, as #607 was for rc1) with the section number, what you did and what you saw.

Markers:

- **[AI]** needs an AI provider (Setup step 3). Skip these if you're testing without one.
- **[MCP]** needs an MCP client connected (Setup step 4).
- **[admin]** needs the `admin` user.

## Setup

1. Start the candidate with the acceptance compose file, from the repo root:
   `REQUEL_TAG=2.2.0-rcN docker compose -f tmp/rc1/compose.yml --env-file tmp/rc1/.env up -d`.
   Sign in as `admin`.
2. Check the running image: `docker compose -f tmp/rc1/compose.yml --env-file tmp/rc1/.env images web`
   shows the `2.2.0-rcN` tag.
3. **[AI]** In `tmp/rc1/.env`, add `SPRING_PROFILES_ACTIVE=ai-anthropic` and
   `REQUEL_AI_API_KEY=<your sk-ant- key>`, then run the step 1 command again. The compose file
   passes both through. Without a key, run the rc's jar on the Mac with the development-only
   `ai-cli` profile, which drives the `claude` CLI you're logged in to (it can't run in the
   container): copy `/app.jar` out of the web container, stop the web container, and start the
   jar against the compose database (`AI_ASSISTANT_SETUP.md`, section 10). Use it on test projects
   only: it sends project text to your own Claude account.
4. **[MCP]** Under **Settings → API tokens**, create a token. Then connect Claude Code:
   `claude mcp add --transport http requel-rc http://localhost:8080/api/mcp --header "Authorization: Bearer <token>"`.
5. Create a second user, `reviewer`, with no system roles. You use it for the permission checks.

## 1. Domains: start a project from a kind of project (#514, #515, #516, #518, #581)

- [ ] **1.1 Browse.** Open **Domains** in the sidebar. **Web Application** is listed. Open it.
  The page shows its description, its base entities and the question tree, which opens to show
  each option's follow-on questions.
- [ ] **1.2 New project from a domain.** **Projects → New**. Name it `Web Shop rc2`. On the
  **Domains** step, tick **Web Application** and create the project. On the overview:
  - the **Domains** panel lists Web Application, version 2;
  - Goals has the three quality goals (secure and trustworthy, fast and reliable, easy to run and
    keep current), and Actors, Use cases and Terms have the base set;
  - Open issues lists the first questions as HIGH and MEDIUM issues ("Do people sign in?", "Does
    the site take payments?", and the others).
- [ ] **1.3 Answer a question.** Open "Does the site take payments?" and **Choose** "Yes, through a
  hosted checkout". The issue is resolved. The project gains that option's entities: the Payment
  Provider actor, two payment goals, and the Check out use case with its scenario. A new MEDIUM issue asks "Are there
  subscriptions or other recurring payments?".
- [ ] **1.4 Provenance.** Open one of the entities 1.3 added. Its sources name the Web
  Application domain, version 2, and the option.
- [ ] **1.5 Branching.** Answer "Do people sign in?" with "Yes, with an email and a password". The
  two-factor follow-on question appears. Answer it. Nothing that already existed is duplicated:
  the Goals and Actors counts go up only by what's new.
- [ ] **1.6 Constraint tags.** Any constraint goal a choice added carries the `constraint` tag.
- [ ] **1.7 Add domain to an existing project.** Create a blank project, `Blank rc2`, with no
  domain. On its overview, **Add domain → Web Application**. The base set and first questions
  appear, and the Domains panel lists the domain. **Add domain** then goes away: it offers only
  domains the project doesn't have, and 2.2 ships one.
- [ ] **1.7a Domain update (rc3 and later).** Once #609 ships the Web Application domain as
  version 3, Web Shop rc2's Domains panel shows **3 available**. Updating applies version 3: the
  recorded version moves to 3 and nothing is duplicated.
- [ ] **1.8 Hide a domain [admin].** On **Domains**, **Hide** Web Application. **Projects → New**
  no longer offers it. **Show** it again.
- [ ] **1.9 Permissions.** Sign in as `reviewer`. Domains lists Web Application but offers no
  Hide/Show.
- [ ] **1.10 Validate a domain file (#517).** Needs Java 17 and a local build of the CLI. Make a
  broken copy of the domain without the "Take payments online" goal, then validate both:

  ```bash
  cd ~/gh-acc/rreganjr/Requel && F=modules/requel-app/src/main/resources/domains/web-application.xml && sed '/<goal id="g-payments"/,/<\/goal>/d' $F > tmp/web-application-broken.xml && J=$(ls modules/requel-cli/target/requel-cli-2*.jar | head -1) && java -jar $J domain validate $F; echo "exit $?"; java -jar $J domain validate tmp/web-application-broken.xml; echo "exit $?"
  ```

  The bundled file is valid (`web-application v2`) and exits 0. The copy reports each option that
  adds `g-payments`, with a line number, and exits 5.

## 2. Step roles, diagrams and generated specs (#468, #575, #576, #577, #578)

- [ ] **2.1 Steps read per use case.** In Web Shop rc2, open the checkout use case and one of its
  scenarios. Steps whose actor is a role read with the use case's primary actor's name, or "The
  system".
- [ ] **2.2 Set a role.** Open a step. The **Who does it** select offers "In the wording",
  "Primary actor (…)", "The system" and the project's actors. Change it and save. The scenario
  reads the step with the new actor.
- [ ] **2.3 Steps list (#505).** Open **Steps**. Each plain step is listed with how many scenarios
  use it and its open-issue badge. The **Has open issues** and **Shared** filters narrow the list.
  A row opens the step, which lists the scenarios using it. The overview's Steps card count
  matches.
- [ ] **2.4 Use case diagrams.** On the checkout use case, open **Diagrams**. A sequence diagram
  renders, with the payment provider as a participant (#581), and replies from the system.
  Switch scenarios with **Scenario to diagram**. **Download PlantUML** saves a `.puml` file.
- [ ] **2.5 Goal graph.** On **Goals**, switch **Show goals as** to **Goal graph**. The quality
  goals show their refining goals beneath them, and a Conflicts relation (if any) looks different
  from the others.
- [ ] **2.6 Dark theme and narrow width.** Repeat 2.4 and 2.5 in dark theme and at a phone width.
  The diagrams are readable.

## 3. Reading and navigation (#504, #506, #542)

- [ ] **3.1 Search.** Search Web Shop rc2 for a word in a goal's name and a story's text. Both
  show, the goal first. A one-character search gives a clear message. The type filter narrows
  results. A word that only appears in another project returns nothing.
- [ ] **3.2 Terms used.** Open a goal whose text uses a glossary term (for example "Visitor").
  **Terms used** shows a chip for it, with the definition on hover and on keyboard focus. Type
  another term's name into the text without saving: its chip appears. "Visitors" doesn't match
  "Visitor" in a way that surprises you.
- [ ] **3.3 Stable keys.** Every goal, story, actor, use case, scenario and step shows a key such
  as `GO-xxxxxx`. Rename an entity: the key stays. Delete a goal: the other goals' keys don't
  change.
- [ ] **3.4 Keys on old projects.** Open a project imported or created before 2.2 (Roundtable).
  Its entities have keys too.

## 4. Living document (#497, #501, #500, #586)

- [ ] **4.1 Traceability.** Open **Traceability** on Web Shop rc2. The matrix lists every goal with
  the stories and use cases that realize it, each linked. The gaps section groups gaps by kind,
  and **Filter gaps by kind** narrows it. Fix one gap (for example link a story to a goal) and
  reload: it's gone.
- [ ] **4.2 Submit and approve.** On a goal, **Submit for review**, then **Approve**. The review
  status shows Approved, by admin, with the date.
- [ ] **4.3 Changed since approval.** Edit the approved goal's text and save: it shows **Changed
  since approval**. Edit it back: the flag clears.
- [ ] **4.4 Approval blocked by an open issue.** On a goal with an open HIGH issue, **Approve** is
  refused with a message. Resolve the issue and approve again: it succeeds.
- [ ] **4.5 Revoke.** **Revoke approval** returns the goal to Draft.
- [ ] **4.6 Approve permission.** Add `reviewer` as a stakeholder with `Edit` but not `Approve` on
  goals. As `reviewer`, **Submit for review** works and **Approve** is not offered or is refused.
- [ ] **4.7 Take a baseline.** **Baselines → Take baseline**, named `before edits`. It's listed.
  **Download XML** gives a file.
- [ ] **4.8 Compare.** Add a goal, delete a story and rename an actor. **Compare** `before edits`
  with now: exactly those three changes are listed. Compare with no edits since: **No changes**.
- [ ] **4.9 Restore.** **Restore as a new project** from `before edits`. The new project matches the
  baseline: the deleted story is back and the new goal isn't there.
- [ ] **4.10 Rename and delete** a baseline. As `reviewer` without Edit, take/rename/delete aren't
  available.

## 5. Open issues and the UI review (#507, #519, #525–#529)

- [ ] **5.1 Bulk ignore.** On **Open issues** (Roundtable has plenty), select several spelling and
  vague-word issues and **Act on the selected issues → Ignore**. The lexical ones resolve. The
  summary says which were done and which skipped. Re-run analysis on one entity: the ignored words
  aren't raised again.
- [ ] **5.2 Apply suggested fix.** Select spelling issues, some with one suggestion and some with
  several. **Apply suggested fix** fixes the single-suggestion ones and reports the rest skipped
  as ambiguous.
- [ ] **5.3 Set severity and mark advisory** on a selection. Reload: the list reflects both.
- [ ] **5.4 Not-found editor.** Open a URL for an id that doesn't exist, for example
  `/projects/Web%20Shop%20rc2/goals/999999`. A not-found state shows, not an error or a blank page.
- [ ] **5.5 Report editor.** Open any report generator. Its Annotations section loads with no
  error (#526).
- [ ] **5.6 Admin pages [admin].** Users, Global tags, Tag categories and Installation dictionary
  use cards and full-width tables like the other pages (#528).
- [ ] **5.7 Accent contrast.** In light mode, pick each accent colour under Settings. Primary
  button text is readable on every one, including emerald and amber (#529).
- [ ] **5.8 Definition editor.** Open an AI definition. Finding-type codes and descriptions are
  readable in full, wide and at a phone width (#527).

## 6. Model: the solution side (#582, #583, #584, #585, #586)

- [ ] **6.1 Elements.** Open **Model** on Web Shop rc2. **New system**: `Web Shop`. Add two
  containers under it (`Storefront`, Technology `Angular`; `Orders API`, Technology
  `Spring Boot`) and a component under `Orders API`. Each opens in its own editor.
- [ ] **6.2 Only valid shapes are offered.** The app adds a container only from its system's
  row and a component only from its container's, so a container with no system can't be made
  here (the server's refusal is covered by tests and reachable over MCP or the CLI). On a
  container, **Move to…** lists only systems; on a component, only containers.
- [ ] **6.3 Move and delete.** **Move to…** a component to the other container. Delete the system
  on a copy (or after 6.5): its containers and components go with it.
- [ ] **6.4 Relationships.** **New relationship** from the Customer actor to `Storefront`, "browses
  and buys" over `HTTPS`, citing the checkout use case. Add one from `Storefront` to
  `Orders API`. Both show on each end's page. A relationship from a container to its own system
  is refused.
- [ ] **6.5 C4 views.** The **Views** section draws a system context view and a container view
  that match what you built.
- [ ] **6.6 Model gaps.** On **Traceability**, the gaps now include use cases no relationship
  realizes and elements that realize no use case. Filter to those two kinds.
- [ ] **6.7 Deleting a cited use case** removes it from the relationship, not the relationship.
  Do this on a throwaway use case.
- [ ] **6.8 Round trip.** Export Web Shop rc2 and import it as `Web Shop rc2 copy`. Elements,
  relationships, keys, review status, applied domains and step roles all come through.

## 7. Report generators (#496, #512, #578, #579, #588, #585)

On Web Shop rc2, **Reports**. Each generator below is listed on new projects and on Roundtable
(an upgraded one). Run each and look at the output.

- [ ] **7.1 Gherkin Features.** One Feature per use case, with scenarios tagged by key. Shared
  steps read correctly in each use case. Given/When/Then follow precondition, actor and system.
- [ ] **7.2 ReqIF.** Produces a `.reqif` file. Optional: open it in a free ReqIF viewer and check
  the tree and relations.
- [ ] **7.3 Requirements (EARS).** The checkout use case gives `WHEN … the system SHALL …`
  criteria.
- [ ] **7.4 AGENTS.** A short agent-context document, about a screen per section.
- [ ] **7.5 Structurizr DSL.** The model from section 6 as a `workspace { … }`. Optional: paste it
  into the Structurizr DSL playground; it parses and shows the same views as 6.5.
- [ ] **7.6 design and tasks.** `design` describes the systems and containers; every task in
  `tasks` cites at least one requirement key.
- [ ] **7.7 Same output twice.** Run Gherkin twice; the downloads are identical.

## 8. AI features [AI] (#503, #563, #511, #587, #370)

- [ ] **8.1 Import from Markdown.** On Web Shop rc2, **Import requirements → Upload a file** with a
  short Markdown document describing two goals, an actor and a use case. **Extract
  requirements**. The review page lists candidates; accept some, reject the rest, and apply. Only
  the accepted ones are created, each with the document as its source.
- [ ] **8.2 Reload keeps decisions.** Mid-review, reload the page: your accept/reject choices are
  still there.
- [ ] **8.3 Update, not duplicate.** Import the same document again with one goal reworded. That
  goal shows as an update; applying it changes that goal only.
- [ ] **8.4 .docx and PDF.** Import a `.docx` with headings and a table, and a text PDF. Both yield
  candidates. A scanned (image-only) PDF is refused with a message saying why.
- [ ] **8.5 Draft from an idea, existing project.** On **Import requirements**, start from an
  idea: one paragraph about adding a wish list. **Draft requirements**. Candidates of at least two
  types, each citing the idea or marked as an inferred assumption. None repeat names the project
  has.
- [ ] **8.6 New project from an idea.** **Projects → New**, **Start from an idea**. The project is
  created and the review opens when the candidates are ready.
- [ ] **8.7 Propose a model.** On a project with use cases and no model, **Model → Propose a
  model**. Accept part of the proposal: only those elements and relationships are created.
- [ ] **8.8 Organization definitions [admin].** Under **Organizations**, pick an organization and
  open its AI definitions. Customize one. A project in that organization shows the organization
  version; a project outside it doesn't. Override it on the project, then **Revert**: the
  organization version returns.
- [ ] **8.9 External AI off.** On a project's assistant settings, turn off **Allow external AI
  providers**. An import is refused before any call to the provider. Turn it back on.

## 9. MCP [MCP] (#508, #509, #580)

In Claude Code, with the `requel-rc` server connected:

- [ ] **9.1 Prompts.** `/mcp` lists the prompts `review-project`, `ingest-document`,
  `emit-ticket` and `reverse-engineer-feature`. Run `review-project` on Web Shop rc2: it names the
  project and the tools to use.
- [ ] **9.2 Resources.** The `requel://projects` index lists projects; reading Web Shop rc2's
  `content`, `glossary` and `open-issues`, and `reports/gherkin`, returns the same data the app
  shows.
- [ ] **9.3 Lean model.** Ask for `getProjectModel` on Web Shop rc2. It's much smaller than
  `getProjectContent` and names every related entity.
- [ ] **9.4 New reads.** `getTraceability`, `getDiagram` (the checkout use case) and
  `getEntityByKey` (a key from 3.3) return what the app shows.
- [ ] **9.5 Permissions.** With a token for `reviewer`, reading a project `reviewer` can't see is
  refused.

## 10. Upgrade and regression

- [ ] **10.1 Upgrade from 2.1.1.** Already done for rc1 (Flyway migrated the 2.1.1 database); for
  a later rc, starting the new tag on the same volume migrates cleanly with no errors in
  `docker compose logs web`.
- [ ] **10.2 Fresh install.** Do this last: it deletes the test database, including everything
  above. `docker compose -f tmp/rc1/compose.yml --env-file tmp/rc1/.env down -v`, then start the
  rc on an empty database. First start completes, admin signs in, and the Web
  Application domain is loaded.
- [ ] **10.3 Import across versions.** The Roundtable XML (exported from 2.1.1) imports under a new
  name, and its issues keep their positions (#607).
- [ ] **10.4 Log check.** Before 10.2, run
  `docker compose -f tmp/rc1/compose.yml --env-file tmp/rc1/.env logs web | grep -cE "Command execution failed|TransientObject|Lock wait timeout"`.
  It prints 0.
