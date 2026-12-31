# #649 Export and import a project's baseline history — plan

https://github.com/rreganjr/Requel/issues/649

Target release **2.3**. Base the implementation on `release/2.3`. Follow-on to #500.

## Summary

Baselines live only in the database. A project export restores the current project on another instance, but its history is lost with the database or left behind in a move. Add an export of a project's whole baseline history as one archive and an import that turns the archive back into baselines of a project on any instance. The archive is also a backup that can be kept outside the database.

## Locked decisions

### At review (Ron), December 21, 2026

1. **A separate archive,** not part of the project export. A baseline is itself a full project export, so nesting the history would make every export many times larger, and a separate file can be saved as a backup on its own.
2. **Who took it:** the archive carries the username as text. On import the baseline keeps that text and has no user link when the user does not exist on the target instance. No accounts are created.
3. **Pruning:** an imported automatic baseline keeps its original capture reason and date and is pruned by the same rule as local ones (`requel.baselines.auto.keep`). A named baseline is never pruned, imported or not.
4. **Permission:** import needs `Project[Edit]`, as taking a baseline does. Export needs project read access, as downloading one baseline does.

### My calls (confirmed December 21, 2026)

- **Duplicates are skipped by content hash** (`export_sha256`), so importing the same archive twice adds nothing.
- **An archive from another project is refused** unless the caller confirms. The manifest records the project name, and the import compares it with the target.
- **The archive is a zip:** one gzipped XML per baseline, as stored, and a `manifest.json` with each entry's name, capture reason, date, username, hashes and size, plus the project name and a format version.
- **The gateway and CLI get both operations,** so a scheduled job can back the history up.
- **Migration:** the next integer after `V59` when the PR is ready. `ALTER TABLE project_baselines ADD COLUMN created_by_name varchar(255) DEFAULT NULL`, filled from the user for existing rows. The list shows the linked user when there is one and this text otherwise.
- **Imported entries keep their original date,** so the history sorts as it did on the source instance. A `PRE_RESTORE` entry (#610) is carried like any other reason.

## Contracts

- `GET /api/projects/{name}/baselines/archive` streams the zip. Project read access.
- Command type `importBaselineHistory` with the uploaded archive and `confirmOtherProject`. `Project[Edit]`. Result: counts imported and skipped, and any entry refused with its reason.
- `BaselineStore` gains a way to store a baseline with a given date, reason, name and creator text, used only by the import.
- `BaselineDto.createdByName` (additive).
- Gateway and CLI: `requel baselines export <project> <file>` and `requel baselines import <project> <file>`.
- Limits: the import reads the zip entry by entry and refuses an archive over a configured size (`requel.baselines.import.max-bytes`), an entry whose hash does not match its manifest line, and a manifest with an unknown format version.

## Step-by-step

1. The column, migration and `createdByName` in the DTO and list.
2. The archive writer and the export endpoint, streaming from `project_baseline_contents` without loading every blob at once.
3. The import command: validate the manifest, check the project name, verify each hash, skip duplicates, store.
4. Gateway and CLI.
5. Angular: **Export history** and **Import history** on the Baselines page, with the other-project confirmation and the result summary. #635 keeps both when it redesigns the page.
6. `doc/guides`: a short backup and move section.

## Test plan

- `BaselineHistoryArchiveIT` (H2): export from one project, import into a copy, and compare the two lists by name, reason, date and hash. Import twice and assert nothing is added. An imported baseline can be compared, downloaded and restored.
- A user missing on the target: the baseline shows the username text and has no user link.
- Pruning: imported automatic baselines beyond the keep limit are pruned oldest first; named ones stay.
- Refusals: another project's archive without confirmation, a tampered entry, an unknown format version, an archive over the size limit, no `Project[Edit]` (403).
- A migration test on Testcontainers MySQL that existing rows get `created_by_name`.
- `baseline-list.spec.ts` for the two actions; extend `baselines-500.e2e.ts` with an export and import round trip.

## Out of scope

- Including the history in the project export.
- Scheduling backups inside Requel. The CLI makes it possible from outside.
- Merging histories from two different projects into one timeline beyond the confirmed import.

## Risks

- **Archive size.** A long history of a large project is big. The export streams, and the import has a size limit; measure both on the Release 2.2 sample.
- **Zip handling.** Read entries by name from the manifest only, never write them to disk by their archive path, and cap the decompressed size of each entry.
- **Original dates and pruning together** mean an import of old automatic baselines can be pruned on the next daily run. That follows decision 3; say so in the import result.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Export and import into a copy on another instance gives the same list: names, reasons, dates, hashes | `BaselineHistoryArchiveIT` |
| Importing the same archive twice adds nothing | Same IT |
| An imported baseline can be compared, downloaded and restored | Same IT |
| An archive from another project is refused unless confirmed | Refusal tests |
| Without the permission the import is not offered and is refused (403) | IT for 403; component spec |
