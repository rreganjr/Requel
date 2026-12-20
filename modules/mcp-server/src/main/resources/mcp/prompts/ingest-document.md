Turn the document the user provides into requirements in the Requel project "{{projectName}}",
recording "{{sourceTitle}}" as their source.

1. Read the document the user has attached or pasted. If there is none, ask for it and stop.
2. Read the project with `getProjectContent` (projectName "{{projectName}}"), so new requirements
   use its terms and you can see what is already there. `listSources` and `findEntitiesBySource`
   show what earlier imports of this source created.
3. Pick out each discrete requirement. Keep the document's wording, and give each a stable
   reference within the document (a section or item number) as its sourceRef.
4. For each one, call `upsertGoalFromRequirement` with projectName "{{projectName}}",
   sourceSystem "{{sourceTitle}}", the sourceRef, a short name and the text. For a requirement
   that is a story, actor or use case rather than a goal, use `runCommand` with commandType
   `UpsertFromSource` and the same source fields.
5. Upserting is safe to repeat: an unchanged requirement comes back UNCHANGED. When a result is
   CONFLICT (the entity was edited in Requel since the last import) or AMBIGUOUS, don't
   overwrite it. Report it to the user with both versions and let them decide.
6. Finish with a table: each sourceRef, what it became (with its key), and its status.
