# #587 Modeling: propose a C4 model from the requirements with AI — plan

https://github.com/rreganjr/Requel/issues/587

## Summary

The AI proposes systems, containers and relationships from the project's requirements. Each
candidate gives a reason, cites the requirement keys it comes from, and names what it invented. The
user reviews the proposal on #511's review screen, and accepting creates the entities with
provenance and a note. This is a third import mode, `MODEL`, on #503/#511's session, candidate,
review and apply pipeline. The new parts are:
- the definition;
- an assistant that reads the requirements instead of a document;
- the two candidate types and their apply;
- the review page's display of them;
- a "Propose a model" button on the Model page.

Size 5. The elements (#582) and relationships (#583) it depends on are merged.

## Locked decisions

### At review (Ron)

- **The AC's "keyless dev provider"** doesn't exist: the providers are `noop`, `cli`, `openai`,
  `openai-compat` and `anthropic`. The AC is met the way #503/#511 were:
  - **`ModelProposalIT`** runs the real path (prompt, parse, candidates, apply) with the test's
    fake CLI provider giving a fixed reply on the Requel sample.
  - The **dev import fixture** gains `mode=MODEL`, a fixed READY proposal for e2e and for trying
    the review screen without a key.
- **Entry point:**
  - A **Propose a model** button on the Model page. It starts the session and opens the review
    page.
  - MCP and the CLI start it as `StartDocumentImport` with `mode: MODEL`
    (`requel import start --mode model`).
  - The import page's document/idea switch is unchanged.
- **The reason survives as a note.** Accepting a candidate adds a Note to the entity it created or
  updated: the reason, the cited keys, and what was invented. It outlives the session's retention.
- **Kinds:** systems and containers only, matching the context and container views #585 draws.
  Components are left to people.

### My calls

- **Mode and task:**
  - `ImportMode.MODEL`;
  - task `AssistantDefinition.MODEL_PROPOSE`, under `DefinitionKind.PROPOSE`, so the validator,
    store and definitions UI treat it as they treat #511's;
  - bundled `ai/definitions/propose-model.json`, key `ai-propose-model`, display name "Propose a
    C4 model from the requirements";
  - output schema `ModelProposeOutput` v1.

  `MODEL` fits the existing `mode varchar(16)`, and the new candidate fields live in the
  candidate's payload JSON, so there is **no Flyway migration**.
- **The input is a snapshot of the requirements.** At start, the server renders a Markdown digest
  of the requirements, each item with its key, and stores it as the session's text:
  - the actors;
  - the use cases, with their primary actor, other actors, goals and steps with their roles;
  - the goals tagged `constraint`;
  - the glossary;
  - the existing solution elements and relationships.

  This reuses the session's text column, its source version hash and the chunker. The run and the
  review both see exactly what the model saw, even if the project changes meanwhile. The
  definition declares two context providers:
  - `model-requirements`, the digest: it covers the ticket's actors, use cases with steps and
    roles, constraint goals and glossary;
  - `import-existing-names`, now including solution elements and relationships, so a re-proposal
    updates rather than duplicates.
- **Start with nothing to read:** a project with no use cases is refused with "Add use cases
  first: a model is proposed from them." `sourceTitle` defaults to "C4 model".
- **Candidate shape** (`ModelProposeOutput` v1): `candidates[]` with:
  - `type`: `SolutionElement` or `ModelRelationship`;
  - `name`, `text`;
  - an element's `kind` (`SYSTEM` or `CONTAINER`), `parent`, `technology` and `external`;
  - a relationship's `from` and `to` (each `{type: Actor|SolutionElement, name}`), `technology`
    and `useCases` (names);
  - `reason` (one sentence);
  - `sources`: the requirement keys it comes from;
  - `invented`: a subset of `element` and `technology`.

  Plus `warnings[]`. A candidate is *derived* when `invented` is empty. The spike's
  `requel.source` becomes the `invented` list.
- **Checking the cited keys:** a `sources` key that isn't in the digest is flagged, like
  `excerptFound` (a new `sourcesFound` on the DTO).
  - A candidate that names an element or technology no requirement mentions, but has an empty
    `invented`, is trusted as given. The review is the check.
- **Relationship names:** a relationship's name is its label ("Project User → Web application"),
  and its fragment is `ModelRelationship:<from>→<to>`, normalized.
- **Apply order:** systems, then containers, then relationships. Ends, parents and use cases are
  resolved by name in the project after the earlier candidates are applied.
  - A relationship whose end isn't in the project (not accepted, not existing) fails with "Not in
    the project: <name>. Accept it too, or add it first."
  - A use case name that doesn't resolve is reported like #503's links ("Not in the project, so
    not linked: …").
  - Source system `model`; the external id is the session title, so proposing again under the same
    title updates.
- **The note:** after each `CREATED` or `UPDATED` candidate, `EditNote` adds a note to the entity,
  for example: "Proposed from the requirements: <reason> From: UC-…, GO-…. Invented: technology."
  If the note fails, the entity stays and the candidate's message says so.
- **Review page:**
  - an element card shows kind, parent, technology and an External tag;
  - a relationship card shows "from → to", technology and use cases;
  - both show the reason, the cited keys as linked chips (a missing key in warning tone) and an
    "Invented: …" tag;
  - the heading for a `MODEL` session is "Proposed from the requirements";
  - the edit dialog gains the element and relationship fields: name, text, kind, parent,
    technology and external; description, technology and use cases.
- **Model page button:** it shows the mode's availability reason and is disabled when proposing
  isn't available. When the start is refused, the button shows the reason.

## Contracts

```
StartDocumentImport { projectName, mode: "MODEL", sourceTitle? }        // no text: the server writes it
GET /api/projects/{name}/imports/availability?mode=MODEL
ImportSessionDto.mode = "MODEL"
ImportCandidateDto + reason, sources (List<String>), sourcesFound (boolean), invented (List<String>)
POST /api/dev/import-fixture?projectName=&mode=MODEL                    // dev profile only
CLI requel import start PROJECT --mode model [--title T]
```

## Step-by-step

1. **Domain and core:**
   - `ImportMode.MODEL`; `MODEL_PROPOSE` and its route from the mode;
   - `DocumentImportTarget.ENTITY_TYPES` gains `SolutionElement` and `ModelRelationship`, after
     the five;
   - the validator accepts `model-requirements` for `PROPOSE`;
   - the schema file, the bundled definition and its instructions.
2. **Assistant:** a `ModelProposalAssistant` (or a third branch in `DocumentExtractionAssistant`,
   whichever stays smaller). It sends the digest as `requirements` plus `existingNames`, reads
   `ModelProposal`, and maps each candidate with its fragment, `reason`, `sources` and `invented`.
   The executor factory routes `MODEL_PROPOSE` to it.
3. **Service:**
   - `start` for `MODEL`: a `RequirementsDigest` renders the snapshot; the default title; the
     no-use-cases refusal;
   - availability and run state by mode; `existingNames` with the model;
   - `editInput` for the two types; apply order and resolving ends, parents and use cases by name;
     the note;
   - DTO fields (`sourcesFound` checks each key against the digest);
   - the dev fixture's `MODEL` proposal: the #383 spike's model on the sample's actors and use
     cases, with one invented technology.
4. **MCP and CLI:**
   - MCP: `StartDocumentImport`'s description gains `MODEL`;
   - CLI: `requel import start --mode model` takes no text; `import show` prints the reason,
     sources and invented items.
5. **Angular:**
   - models: the DTO fields;
   - the review page cards, chips, tags and edit fields;
   - Model page: the button, availability, and start then open the review.
6. **Docs:** `SOLUTION_ELEMENTS.md` "Proposing a model"; the AI setup guide's definitions list.

## Test plan

- **`ModelProposalIT`** (H2, fake CLI provider, as `DocumentImportIT`):
  - **AC1:** import the Requel sample with its solution model removed, reply with the spike's
    model, and accept all. Every candidate is `CREATED` with no failures. The result's C4 outline
    (`C4Workspace.outline`) equals the full sample's, so the proposal rebuilds the #585 views.
  - On the full sample, the same reply accepts as `UPDATED`/`UNCHANGED`: no duplicates, no
    conflicts.
  - The prompt carries `MODEL_PROPOSE`, the digest (keys, steps with roles, a constraint goal, the
    glossary) and the existing model names.
  - Each accepted entity has the note and a provenance link to `model`.
  - **AC2:** rejecting every candidate, then applying, leaves the element, relationship, note and
    link counts unchanged.
  - Error cases:
    - a relationship whose end was rejected fails with its message, while the rest apply;
    - a cited key that isn't in the digest has `sourcesFound` false;
    - a project with no use cases is refused before any call;
    - remote egress off is refused before any call;
    - a user without Edit on solution elements has those candidates refused.
- **Unit tests:** the assistant parses a proposal (reason, sources and invented kept); the digest
  renders keys and roles; the validator accepts the bundled definition; CLI `--mode model`.
- **Angular specs:**
  - review page: element and relationship cards, the invented tag, cited-key chips, a missing key
    flagged, the edit dialog fields, axe;
  - Model page: the button's availability, and start then navigate.
- **e2e `propose-model-587.e2e.ts`** with AI off: the button says why it's unavailable; a
  dev-fixture `MODEL` session shows the cards; accepting all applies, and the Model page lists the
  new elements.

## Out of scope

- Components and modules.
- Proposing from a document or an idea directly. Draft requirements first (#511), then propose a
  model.
- Re-running only part of the model, and diffing two proposals.
- Approval workflow (#501).

## Risks

- **Size.** Five layers, as #511 had. The pipeline is reused, so the new code is the assistant,
  the digest, two candidate types and their UI. If review shows it's too big, the Model page button
  and e2e could be a follow-up, but I'd rather keep one PR.
- **Over-proposal.** The instructions ask for the few containers the requirements need, an
  `invented` entry for every guess, and no generic infrastructure (load balancers, caches) unless a
  requirement asks for it. Review is the backstop.
- **Matching by name.** Ends and parents resolve by name. Two elements with the same name under
  different parents would be ambiguous, so the apply reports `AMBIGUOUS` rather than guess.

## AC mapping

| AC | Where |
|---|---|
| On the Requel sample, a fixed proposal accepts cleanly (an IT) | `ModelProposalIT` with the fake CLI provider, plus the dev fixture's `MODEL` proposal for e2e |
| Rejected candidates leave nothing behind | `ModelProposalIT` (counts, notes, links unchanged) |
| Candidates have a reason and the requirements they come from; accept, edit or reject | DTO `reason` and `sources`; review cards and edit dialog; specs |
| Invented apart from derived | `invented` per candidate and the review tag; the note says it |
