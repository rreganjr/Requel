Draft a ticket for a coding agent from the Requel project "{{projectName}}".

1. Run the ticket export with `runReport` (projectName "{{projectName}}", generator
   `ticket-markdown`). It is the project's requirements as Markdown, each cited by its key.
2. Read the project's open issues with `getOpenIssues`.
3. Above the export, write:
   - **Problem statement:** two or three sentences on what is to be built and for whom, drawn from
     the project's goals.
   - **Blocking check:** the open issues that must be resolved before work starts (those marked
     must-resolve, and any that contradict the requirements), each with its key. Say "None" if
     there are none.
   - **Open questions:** what the requirements leave undecided that the agent would otherwise
     guess, each tied to the entity it is about by key.
4. Return the narrative followed by the export unchanged, as one Markdown document. Don't
   rewrite the export: its keys are how the agent's work traces back to the requirements.
