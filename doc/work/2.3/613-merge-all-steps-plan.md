# #613 Merge all on a step-sequence issue — plan

https://github.com/rreganjr/Requel/issues/613

Target release **2.3**. Base the implementation on `release/2.3`. Split from #609, finding 4.

## Summary

When a step-sequence issue offers two or more merges, add one **Merge all** position before "Leave the steps as they are." Choosing it applies every merge in step order in one transaction, or none. Today each break takes its own choice and its own wait for re-analysis.

## Locked decisions

### At review (Ron), December 21, 2026

The release plan listed one open decision: a child table, or ordered columns on one row.

1. **A child table.** `positions` is one table for every position type, and `MergeStepsPosition` already spends three of its columns (`proposed_name`, `expected_name`, `expected_second_name`). A position with any number of merges does not fit fixed columns.

### My calls

Ron confirmed these on December 21, 2026.

- **Each row is one pairwise merge with the same three fields** `MergeStepsPosition` has, plus an ordinal. The new position applies them in order through the path `MERGE_STEPS` uses.
- **Three in a row is two rows that chain.** For steps A, B, C by the same actor the assistant emits (A + B → AB) then (AB + C → ABC): the second row's expected name is the first row's proposed name. The run ends as one step and no two rows consume the same step.
- **All or nothing.** The resolve command checks every row's expected names before applying anything, simulating the chain, and refuses with the row that no longer matches. The applies then run in the resolve command's transaction, so a refusal part-way rolls back.
- **Position text:** `Merge all: "…"; "…".`, listing each final merged name.
- **Migration:** the next integer after `V59` when the PR is ready. `position_step_merges (position_id, ordinal, proposed_name, expected_name, expected_second_name)`, primary key `(position_id, ordinal)`, foreign key to `positions` with `ON DELETE CASCADE`.
- **XML:** `mergeAllStepsPosition` in `project.xsd`, extending `position`, with an ordered sequence of `merge` elements carrying the three attributes.

## Contracts

- `MergeAllStepsPosition` in `project-jpa`, with an ordered `@ElementCollection` of merges.
- `ResolveIssueWithMergeAllStepsPositionCommandImpl`, registered in `PositionCommandRegistration`, `ProjectCommandFactory` and `ProjectCommandRegistrar`. It authorizes as `Scenario[Edit]`, as the single merge does.
- Assistant result kind `MERGE_ALL_STEPS` in `StepSequenceAssistant` and `CommandBackedAssistantResultApplicator`.
- `PositionDto` exposes the merges so the position can be shown; `ExportProjectCommandImpl` and `ProjectPositionAssembler` carry the new type.

## Step-by-step

1. The position, its table and migration, and the resolve command with the pre-check.
2. `StepSequenceAssistant`: when an issue has two or more `Merge` records, collapse overlapping pairs into chains and emit the Merge all position first. The break-set key from #472 is unchanged, so an existing issue is updated, not duplicated.
3. The applicator's `MERGE_ALL_STEPS` branch beside `applyMergeStepsPosition`.
4. XML export, import and `project.xsd`.
5. Angular: the position renders through the existing position list. Check the long text wraps in the annotations panel and, after #622, in the inline discussion.

## Test plan

- `StepSequenceAssistantTest`: two breaks offer Merge all; one break does not; three same-actor steps produce one chain of two rows.
- `StepSequenceAssistantIT`: a same-actor pair and a two-system pair, choose Merge all, both merge, and re-analysis raises no step-sequence issue; three in a row end as one step; after one pair's name is edited Merge all is refused and the scenario is unchanged.
- A step shared with another scenario: the merge behaves as the single merge does today. State that behavior in the test name.
- `ProjectXmlStreamingRoundTripIT`: an issue with a Merge all position round-trips with its rows in order.
- A MySQL IT (Testcontainers) for the child table and the cascade when the issue or project is deleted, extending `DeleteCascadeIT`.

## Out of scope

- Merging steps across different actors or changing how a break is detected.
- A partial "merge these two of three" choice. The single-merge positions stay for that.

## Risks

- **Delete cascade.** A new table under `positions` is a new edge for `DeleteProject` (#247). The `ON DELETE CASCADE` and the MySQL IT are there for this.
- **The chain pre-check** is the only new logic. A wrong simulation either refuses a valid merge or applies a stale one; the three-in-a-row and edited-name tests cover both.
- **Size.** 5 points holds if the applicator and resolve command reuse the single-merge path as planned.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| A same-actor pair and a two-system pair get Merge all; choosing it merges both and re-analysis raises no issue | `StepSequenceAssistantIT` |
| Three same-actor steps in a row merge into one step | `StepSequenceAssistantTest` and IT |
| An edited scenario refuses Merge all and changes nothing | IT with one pair renamed |
| A single merge offers no Merge all | `StepSequenceAssistantTest` |
| Export and import round-trip an issue with a Merge all position | `ProjectXmlStreamingRoundTripIT` |
