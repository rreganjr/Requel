# #610 Restore a baseline over its project — plan

https://github.com/rreganjr/Requel/issues/610

Target release **2.3**. Base the implementation on `release/2.3`. Follow-on to #500.

## Summary

Add **Restore over this project** beside **Restore as a new project**. The command takes a `PRE_RESTORE` baseline, deletes the project's requirements content, imports the chosen baseline's XML into the same project row, and runs analysis, all in one transaction. The project keeps its id, name and baselines. Stakeholders and access, the organization, AI definition overrides, the dictionary and ignored findings are each restored only if the user checks them in the confirmation dialog.

Two existing commands already do each half. `DeleteProjectCommandImpl` deletes a project's content in an order that survives MySQL's foreign keys (#247). `ImportProjectStreamingCommandImpl` imports into an existing project and takes a `PRE_IMPORT` baseline first. The new command composes them; it does not write a third delete or a third import.

## Locked decisions

### At review (Ron), December 21, 2026

These answer the issue's "Decisions for the review".

1. **Requirements content is always restored whole:** goals, stories, actors, use cases, scenarios and steps, glossary terms, solution elements and relationships, report generators, applied domains, external sources and their links, review status, and the annotations on all of them. There is no partial rollback of requirements, because the items depend on each other.
2. **Five project settings are restored only when chosen in the dialog.** Each is a checkbox, and each is in the baseline export already:
   - **Stakeholders and project access** (stakeholders, their teams, and their project permissions)
   - **Organization**
   - **AI definition overrides**
   - **Project dictionary**
   - **Ignored findings**

   Unchecked, the project keeps what it has now. Checked, that part is replaced with the baseline's. This covers both cases: a rollback that must not disturb who has access, and a rollback whose purpose is to undo a bad stakeholder or permission change.
3. **Ids and keys:** content comes back as new rows. Keys (#542) come from the baseline, so citations by key still resolve. A bookmarked URL with an entity id stops resolving, because item routes take the numeric id today. Matching rows by key to keep ids is out of scope. Links that use the key in place of the id would survive a restore; that is proposed as its own ticket.
4. **Permission:** `Project[Delete]` or system admin, the requirement `DeleteProjectCommandImpl` uses, because the command deletes everything the project holds.
5. **Running work:** queued and running assistant runs and open import sessions for the project are cancelled before the delete. The command holds the project row's write lock (`AssistantProjectGate`) so a late assistant write cannot land in the middle.
6. **Confirmation:** a dialog naming the baseline and its date, with the five checkboxes, saying a `PRE_RESTORE` baseline is taken first and that open import reviews are discarded. When **Stakeholders and project access** is checked, the dialog lists who would gain, lose, or change access before the user confirms.
7. **Defaults:** all five are unchecked. The `PRE_RESTORE` baseline holds all five, so a restore with the wrong choices can be undone.

### My calls

Ron confirmed these on December 21, 2026.

- **No migration.** `project_baselines.trigger_type` is `varchar(16)` with no check constraint, and `PRE_RESTORE` is 11 characters.
- `PRE_RESTORE` is automatic and unnamed, so it is pruned with the others under `requel.baselines.auto.keep`.
- **The acting user is never locked out.** When stakeholders are restored, the user running the restore keeps their current stakeholder record and permissions whatever the baseline says.
- **No accounts are created.** A baseline stakeholder whose user account no longer exists is skipped and reported in the result. This differs from an ordinary import, which may create users.
- **When stakeholders are not restored,** stakeholders in the baseline XML are matched to current stakeholders by user or name for goal links. A stakeholder that no longer exists is not recreated, and its goal links are dropped and reported.
- **Baselines, assistant settings (which checks are on), and the project's name and id are never restored.** They are not offered as options.
- **The export already carries external sources,** so source links (#640's data) come back with the requirements content.

## Contracts

- `BaselineTrigger.PRE_RESTORE`.
- `RestoreBaselineOverProjectCommand` in `project-domain`, implementation in `project-jpa` beside `RestoreBaselineCommandImpl`, registered as command type `restoreBaselineOverProject` with input `{ baselineId, expectedProjectVersion, restore }`, where `restore` is a set drawn from `STAKEHOLDERS`, `ORGANIZATION`, `AI_DEFINITIONS`, `DICTIONARY`, and `IGNORED_FINDINGS`. An omitted or empty set restores requirements content only.
- A read that previews the access changes for a baseline: who would be added, removed, or changed if stakeholders were restored. The dialog calls it when that box is checked.
- Result: the `PRE_RESTORE` baseline id, counts restored by type, which options were applied, skipped stakeholders, and any dropped stakeholder links.
- `BaselineDto.trigger` gains the value; the list UI labels it **Before restore**. #635 keeps that label when it redesigns the history.
- 403 without the permission; 409 on a stale project version; 404 when the baseline is not this project's.

## Step-by-step

1. Extract the content-delete steps of `DeleteProjectCommandImpl` into a collaborator both commands call. `DeleteProject` keeps its behavior; add a regression run of `DeleteProjectIT` and `DeleteProjectMySqlIT`.
2. Add the trigger and the command: authorize, lock the project row, cancel running work, take `PRE_RESTORE`, delete requirements content and each chosen settings part, import the baseline XML into the project with the import told which parts to apply, queue analysis as an import does.
3. Add the access-change preview read.
4. Register the command type and expose it through the gateway and CLI where **Restore as a new project** is exposed.
5. Angular: the row action, the confirmation dialog with its checkboxes and access preview, the result message, and the **Before restore** label in `BaselineListComponent`.

## Test plan

- `RestoreBaselineOverProjectIT` (H2): `PRE_RESTORE` is taken; diff of `PRE_RESTORE` against now equals the rollback; diff of the restored baseline against now is empty; name, id and baselines unchanged; with no options chosen, stakeholders, organization, definitions, dictionary and ignored findings unchanged; keys match the baseline; restoring `PRE_RESTORE` puts the project back.
- `RestoreBaselineOverProjectMySqlIT` (Testcontainers, the `DeleteProjectMySqlIT` pattern) on a project with annotations and join rows, since the delete and re-insert share a transaction.
- One test per option: checked, that part equals the baseline's and the other four are untouched. All five checked: the export after the restore equals the baseline's.
- Stakeholders restored: a bad permission change made after the baseline is undone; the acting user keeps their access; a stakeholder whose account is gone is skipped and reported; the preview read lists the same changes the restore makes.
- 403 without the permission and the action hidden; 409 on a stale version; a failure mid-import rolls back to the pre-restore content.
- A queued assistant run is cancelled and writes nothing after the restore.
- `baseline-list.spec.ts` for the action, dialog and label; extend `baselines-500.e2e.ts`. After the e2e run, grep the app log for `Lock wait timeout` and `Command execution failed` (must be 0).

## Out of scope

- Keeping entity ids by matching on key.
- "Import this file over the project" for an uploaded XML file. The replace step is written so it can back that later.
- The Baseline History layout (#635) and the comparison results layout.

## Risks

- **One large transaction.** A big project deletes and re-inserts thousands of rows under one lock. Measure on the Release 2.2 sample; if it approaches the lock wait timeout, say so before merging rather than splitting the transaction, which would lose the all-or-nothing guarantee.
- **Stakeholders.** This is the riskiest option: it changes who can open the project. The preview, the lockout rule, and the no-new-accounts rule exist for it, and the MySQL IT must cover a goal linked to a stakeholder removed since the baseline, with the option on and off.
- **The comparison after a restore.** The baseline diff compares whole exports, so with an option unchecked the diff can show differences in that part. The acceptance check compares the restored parts.
- **Size.** 8 points, up from 5, for the five options, the access preview, and the MySQL IT.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Takes a `PRE_RESTORE` baseline first; comparing it with now shows exactly the rollback | `RestoreBaselineOverProjectIT` diff assertions |
| Comparing the restored baseline with now reports no changes in the restored parts | Same IT, with no options and with all five |
| Keeps name and baselines; keeps each of the five settings unless its option is chosen; keys match the baseline | Same IT and the per-option tests |
| A chosen option replaces that part with the baseline's; the acting user keeps access | Per-option tests and the stakeholder tests |
| Restoring `PRE_RESTORE` puts the project back | Same IT, round trip |
| Without permission the action is not offered and the command is refused (403) | IT for 403; component spec for the hidden action |
| MySQL IT covers the replace with annotations and join rows | `RestoreBaselineOverProjectMySqlIT` |
