# #610 Restore a baseline over its project — plan

https://github.com/rreganjr/Requel/issues/610

Target release **2.3**. Base the implementation on `release/2.3`. Follow-on to #500.

## Summary

Add **Restore over this project** beside **Restore as a new project**. The command takes a `PRE_RESTORE` baseline, deletes the project's requirements content, imports the chosen baseline's XML into the same project row, and runs analysis, all in one transaction. The project keeps its id, name, baselines and stakeholders.

Two existing commands already do each half. `DeleteProjectCommandImpl` deletes a project's content in an order that survives MySQL's foreign keys (#247). `ImportProjectStreamingCommandImpl` imports into an existing project and takes a `PRE_IMPORT` baseline first. The new command composes them; it does not write a third delete or a third import.

## Locked decisions

### Proposed, to confirm at sign-off

These answer the issue's "Decisions for the review". None is confirmed yet.

1. **Kept from now:** stakeholders and their permissions, the organization, AI definition overrides, assistant settings, the project dictionary, ignored findings, and every baseline. A rollback cannot remove a person or hand back access.
2. **From the baseline:** goals, stories, actors, use cases, scenarios and steps, glossary terms, solution elements and relationships, report generators, applied domains, review status, and the annotations on all of them.
3. **Ids and keys:** content comes back as new rows. Keys (#542) come from the baseline, so citations by key still resolve. A bookmarked URL with an entity id stops resolving. Matching rows by key to keep ids is out of scope.
4. **Permission:** `Project[Delete]` or system admin, the requirement `DeleteProjectCommandImpl` uses, because the command deletes everything the project holds.
5. **Running work:** queued and running assistant runs and open import sessions for the project are cancelled before the delete. The command holds the project row's write lock (`AssistantProjectGate`) so a late assistant write cannot land in the middle.
6. **Confirmation:** a dialog naming the baseline and its date, saying a `PRE_RESTORE` baseline is taken first and that open import reviews are discarded.

### My calls

- **No migration.** `project_baselines.trigger_type` is `varchar(16)` with no check constraint, and `PRE_RESTORE` is 11 characters.
- `PRE_RESTORE` is automatic and unnamed, so it is pruned with the others under `requel.baselines.auto.keep`.
- Stakeholders in the baseline XML are matched to current stakeholders by user or name for goal links; a stakeholder that no longer exists is not recreated, and its goal links are dropped and reported in the result.

## Contracts

- `BaselineTrigger.PRE_RESTORE`.
- `RestoreBaselineOverProjectCommand` in `project-domain`, implementation in `project-jpa` beside `RestoreBaselineCommandImpl`, registered as command type `restoreBaselineOverProject` with input `{ baselineId, expectedProjectVersion }`.
- Result: the `PRE_RESTORE` baseline id, counts restored by type, and any dropped stakeholder links.
- `BaselineDto.trigger` gains the value; the list UI labels it **Before restore**. #635 keeps that label when it redesigns the history.
- 403 without the permission; 409 on a stale project version; 404 when the baseline is not this project's.

## Step-by-step

1. Extract the content-delete steps of `DeleteProjectCommandImpl` into a collaborator both commands call. `DeleteProject` keeps its behavior; add a regression run of `DeleteProjectIT` and `DeleteProjectMySqlIT`.
2. Add the trigger and the command: authorize, lock the project row, cancel running work, take `PRE_RESTORE`, delete content, import the baseline XML into the project with stakeholder matching, queue analysis as an import does.
3. Register the command type and expose it through the gateway and CLI where **Restore as a new project** is exposed.
4. Angular: the row action, the confirmation dialog, the result message, and the **Before restore** label in `BaselineListComponent`.

## Test plan

- `RestoreBaselineOverProjectIT` (H2): `PRE_RESTORE` is taken; diff of `PRE_RESTORE` against now equals the rollback; diff of the restored baseline against now is empty; name, id, baselines and stakeholders unchanged; keys match the baseline; restoring `PRE_RESTORE` puts the project back.
- `RestoreBaselineOverProjectMySqlIT` (Testcontainers, the `DeleteProjectMySqlIT` pattern) on a project with annotations and join rows, since the delete and re-insert share a transaction.
- 403 without the permission and the action hidden; 409 on a stale version; a failure mid-import rolls back to the pre-restore content.
- A queued assistant run is cancelled and writes nothing after the restore.
- `baseline-list.spec.ts` for the action, dialog and label; extend `baselines-500.e2e.ts`. After the e2e run, grep the app log for `Lock wait timeout` and `Command execution failed` (must be 0).

## Out of scope

- Keeping entity ids by matching on key.
- "Import this file over the project" for an uploaded XML file. The replace step is written so it can back that later.
- The Baseline History layout (#635) and the comparison results layout.

## Risks

- **One large transaction.** A big project deletes and re-inserts thousands of rows under one lock. Measure on the Release 2.2 sample; if it approaches the lock wait timeout, say so before merging rather than splitting the transaction, which would lose the all-or-nothing guarantee.
- **Stakeholder links.** Goals reference stakeholders, and stakeholders are kept while goals are replaced. The matching rule above is the part most likely to surprise; the MySQL IT must cover a goal linked to a stakeholder removed since the baseline.
- **Provenance.** Confirm at implementation whether source links (#640's data) are in the export. If they are not, a restore drops them, and the plan needs a decision.
- **Size.** The release plan has 5 points. The MySQL IT and the stakeholder matching make 8 plausible.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Takes a `PRE_RESTORE` baseline first; comparing it with now shows exactly the rollback | `RestoreBaselineOverProjectIT` diff assertions |
| Comparing the restored baseline with now reports no changes | Same IT |
| Keeps name, baselines and stakeholders; keys match the baseline | Same IT |
| Restoring `PRE_RESTORE` puts the project back | Same IT, round trip |
| Without permission the action is not offered and the command is refused (403) | IT for 403; component spec for the hidden action |
| MySQL IT covers the replace with annotations and join rows | `RestoreBaselineOverProjectMySqlIT` |
