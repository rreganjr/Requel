# #607 Two same-text issues sharing a position both keep it — plan

https://github.com/rreganjr/Requel/issues/607

## Summary

Found in 2.2.0-rc1 acceptance (#520): importing a project dropped positions from some issues.

**Why.** `AbstractAnnotation.equals` and `compareTo` compare by type and text only, and
`PositionImpl.issues` is a `TreeSet`:
- an import builds every annotation unsaved;
- two different issues with the same text are then "the same" to the set;
- `position.getIssues().add(issue)` keeps only the first.

The position owns the `position_issue` join, so the second issue loses the link.

**What it hit.** An assistant's vague-word issues on different entities share the "Ignore this
word." and "Change the word" positions. In one real export, 24 of 131 issues lost at least one
position, and some came in with none. The same happens at runtime when two same-text issues are
linked to one position in one session. The new round-trip test fails at that point on the old
code, before the import.

It has been there since 2.0 (#9).

## Locked decisions (review)

- Change how annotations compare everywhere, not only the position's set (decided 2026-12-13).
- Fix it in 2.2: this ticket is rc1's acceptance finding, and rc2 follows it.
- Data already imported is not repaired: re-importing the original file after the fix restores
  the links. No migration.

## Contract

`AbstractAnnotation`:

| | Before | After |
|---|---|---|
| `equals` | Same id, or else same text (an issue could equal a different issue) | Same instance, or both saved with the same id. Annotations share one table, so an id names one annotation |
| `compareTo` | Type, then text; 0 for two different same-text annotations | Type, then text (nulls first), then id; an unsaved one sorts after saved ones and in the order it was made. Never 0 for two different annotations |
| `hashCode` | Cached: the id's hash, or type and text before save | Unchanged; consistent with the new `equals` |

The order unsaved annotations are made in is a static `AtomicLong` copied into a plain field.
Property access maps only the getters, so the field isn't persisted.

## Step-by-step

1. Rewrite `equals` and `compareTo` in `AbstractAnnotation`.
2. `ProjectXmlStreamingRoundTripIT.sameTextIssuesSharingPositionsEachKeepThemThroughAnImport`:
   - two goals, each with a same-text issue;
   - the issues share an ignore position and a plain position;
   - export, import, and check each imported issue has both positions.
3. `AnnotationIdentityTest`:
   - unsaved same-text issues are two issues in a `HashSet` and in a `TreeSet`;
   - saved annotations are equal by id;
   - the order is still type, then text.
4. Full `mvn clean verify`. Equality is used widely, and only the whole suite shows whether
   anything leaned on text equality.

## Out of scope

- `PositionImpl`'s own equality. Positions are shared by text on purpose (`tryFindPosition`).
- Repairing databases already imported.

## Risks

- **Code that relied on two annotations with the same text being equal**, to de-duplicate by
  `contains`, say. Nothing in main code does that: the assistants match an existing issue by
  its idempotency key or by a repository query. The full suite is the check.
- **Same-text annotations now both show** where one was hidden. That was the bug.
