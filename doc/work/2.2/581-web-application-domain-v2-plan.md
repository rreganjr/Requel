# #581 Domains: Web Application domain v2 with step roles — plan

https://github.com/rreganjr/Requel/issues/581

## Summary

Version 2 of the bundled Web Application domain gives every step an actor role (#468) and adds
the system responses version 1 leaves out, so its use cases draw useful sequence diagrams (#575)
and EARS criteria (#578, which waits on this ticket).

A domain step that changes wording no longer gets appended to a scenario that already has steps.
Instead the project is asked, per scenario, whether to use the domain's steps or keep its own.

Size 3: the ticket's 2, plus 1 for asking per scenario, as agreed at review.

## Locked decisions

- **Order (Ron):** #581 before #578. #578's acceptance criterion "the Web Application domain's
  Check out renders WHEN / SHALL criteria" needs this ticket's roles.
- **A scenario whose steps differ (Ron): ask, don't append.** When the copier meets a project
  scenario with the domain scenario's name:
  - **No steps:** it gets the domain's steps, as today.
  - **Same steps:** nothing changes. Same means the same names, roles and named actors, in the
    same order.
  - **Different steps:** the steps are left alone, and the project gets an issue on that scenario
    (below).

  This applies wherever the copier runs (adding a domain, updating it, or choosing an option), so
  a project's own scenario is never silently extended. That replaces #515's "append the missing
  steps" rule, which is what produced the old-plus-new steps on an update.
- **The issue:**
  - **Text:** "The <domain name> domain's version <N> has different steps for this scenario."
  - **Severity and placement:** severity LOW, on the scenario, grouped under the project.
  - **Use version N's steps:** a new `UseDomainStepsPosition` that replaces the scenario's
    steps with the domain's.
  - **Keep this scenario's steps:** an `IgnorePosition`.
  - **Raised once:** not raised again while an issue on that scenario already offers the same
    domain's steps (open or resolved).
- **Replacing:** the scenario's step list becomes the domain's, through the same step commands
  the copier uses. Steps that drop out stay in the project, as they do when a step is removed in
  the editor.
- **Version 2 steps** follow #468:
  - The name is the action only ("reviews what they chose").
  - `actorRole` is PRIMARY_ACTOR, SYSTEM or NAMED; NAMED carries `actorRef` to the Identity
    Provider or Payment Provider.
  - Each scenario gains the system responses version 1 leaves out.
  - Scenario and use case names don't change, so updated projects match them by name.
- **Format:** the domain file keeps the project schema's `step` with `actorRole` and `actorRef`;
  the copier already copies both (`DomainBundleCopier.stepCommand`). Check
  `DomainFileChecker` accepts them, and fix it if not.

## Contracts

`UseDomainStepsPosition extends PositionImpl`, with `domainKey`, `domainVersion` and
`domainScenarioName`:

- Migration `V56__domain_steps_position.sql` adds `positions.domain_scenario_name`.
- XSD gets `useDomainStepsPosition`; export (`ExportProjectCommandImpl` classes) and import
  (`ProjectPositionAssembler`) handle it.
- `PositionCommandRegistration` maps it to the new resolve command.

`ResolveIssueWithUseDomainStepsPositionCommandImpl`:

- Finds the loaded domain and its scenario by name. It refuses with a message when the domain
  isn't loaded or the scenario is gone.
- Replaces the steps of the scenario the issue is on, then resolves the issue.
- Needs `Annotation[Edit]` plus `Scenario[Edit]`.

`DomainBundleCopier.CopyResult` gains `differing`: the (project scenario, domain scenario) pairs
whose steps differ. `DomainApplierImpl` and the option resolve raise those through
`DomainQuestionRaiser.raiseDifferingSteps(...)`.

Angular `annotations-section` labels the new position **Use**. Positions are otherwise generic,
so there is no other UI change.

## Steps

1. Domain file version 2 (regenerate with the #518 generator script, extended for roles):
   - Sign up, Sign in and Reset password: the visitor or user acts, the system sends and checks
     the email.
   - Single sign-on: the Identity Provider is NAMED.
   - Check out: the Payment Provider is NAMED and takes the payment; the system records the order
     and sends the confirmation.
   - Cancel a subscription, Publish a page, Report a post (the Moderator NAMED) and the data
     request: likewise.
2. Copier rule change and `differing`; `DomainQuestionRaiser.raiseDifferingSteps`.
3. The position, migration, XSD, import and export, the resolve command and its registration.
4. Tests:
   - `DomainBundleCopier` IT:
     - an empty scenario is filled;
     - the same steps change nothing;
     - different steps raise one issue, are left alone, and aren't raised twice.
   - Resolve IT: Use replaces the steps with roles; Keep leaves them; a missing domain or
     scenario is refused.
   - `WebApplicationDomainIT`:
     - version 2 loads and replaces version 1;
     - a new project's Check out has PRIMARY_ACTOR, SYSTEM and NAMED steps, and its sequence
       diagram shows the Payment Provider (the AC);
     - a project on version 1 updated to version 2 has the issue on each changed scenario, with
       its steps unchanged until Use is chosen.
   - XML round trip with the new position.
   - Angular: the **Use** label in the `annotations-section` spec.
5. Docs: `DOMAINS.md` (the differing-steps rule and the issue) and the guide's domains page.

## Test plan

- `mvn clean verify`.
- Frontend unit suite (one label).
- e2e locally: `domains`, `diagrams-576`, `goal-graph-577`. The existing domain e2e must stay
  green, and its step wording assertions are updated if any.

## Out of scope

- EARS output (#578).
- A general "domain changed" diff view. This ticket covers scenario steps only, since goals,
  actors and the rest are still filled, never overwritten.

## Risks

- **Changing #515's append rule** could break an existing copier test that expects appended
  steps. Such a test is updated to the new rule, which is intended.
- **Version 1 ITs** that assert step wording are updated to version 2.
- **Flyway:** a new V56 on `release/2.2`; no applied migration is touched.

## AC mapping

| AC | Covered by |
|---|---|
| Validates and replaces version 1 at startup | `WebApplicationDomainIT` load test |
| Version 1 projects are offered the update | AddDomain → UPDATED, plus the per-scenario issue (IT) |
| Check out's sequence diagram shows the Payment Provider | `WebApplicationDomainIT` via `getDiagram` |
