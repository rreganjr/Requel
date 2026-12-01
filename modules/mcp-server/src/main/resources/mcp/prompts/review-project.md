Review the Requel project "{{projectName}}" for problems its assistants don't catch.

1. Read the whole project with `getProjectContent` (projectName "{{projectName}}"), and its open
   issues with `getOpenIssues`, so you don't raise what is already raised.
2. Look for problems in what the requirements say, not their spelling or wording:
   - goals no story, use case or actor serves, and stories or use cases that serve no goal;
   - contradictions between goals, stories or use cases;
   - requirements that can't be tested as written (no observable outcome, vague terms such as
     "fast" or "easy");
   - use cases whose scenarios miss an obvious alternative or exception;
   - actors with no goals, and glossary terms used inconsistently.
3. For each problem, call `draftAnnotation` on the entity it is about: an issue for something that
   must change, a note for something to consider. Say what is wrong and why, citing the other
   entities by key (such as GO-4HX0TA).
4. If the `EditIssue` and `EditNote` tools are available, save each draft with them. Otherwise list
   the drafts for the user to save. Never edit the requirements themselves.
5. Finish with a short summary: how many issues and notes, and the two or three that matter most.
