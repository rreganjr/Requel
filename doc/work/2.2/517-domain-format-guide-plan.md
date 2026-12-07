# #517 — Domain file format guide and validation

https://github.com/rreganjr/Requel/issues/517

Branch `517-domain-format-guide` from `release/2.2`, PR to `release/2.2`. Size 3 (re-estimated
from 2 at review, for the shared module). Second child of the domains epic (#513), right after
#514.

## Summary

Documents the domain file format so a domain can be written, by hand or by an AI, without reading
the code. Adds `requel domain validate FILE`, which checks a file offline against `domain.xsd` and
the loader's own rules and reports each problem with its line number. Publishes `domain.xsd`
beside `project.xsd` on the website.

## Review decisions (2026-12-07)

- **Validation runs offline in the CLI.** The schema and the loader's checks move from project-jpa
  into a small shared module that the loader and the CLI both use. No server or login is needed.
  The checks that depend on what the server has loaded (another domain's name, the loaded version)
  stay in the loader.
- **Keep a cycle check.** A follow-on question is written inside the option that raises it, so the
  format can't loop the way a graph of references could. The check therefore catches the cycle the
  tree can express: a question that raises, further down its own branch, a question with the same
  text, which would loop forever in an interactive Q&A (#516's later step). The guide says this.
- **Publish at `website/integration/2.1/`,** beside the `project.xsd` it includes, where 2.2's
  schema additions are already published, with a test that keeps it byte-identical to
  `doc/samples/domain.xsd`.
- **3 points.**

## What the tree has (from #514)

- `doc/samples/domain.xsd` includes `project.xsd`; project-jpa copies both onto its classpath at
  `schema/`.
- `DomainSchema` (project-jpa) validates against them, reads them from the classpath and fetches
  nothing by URL, and reports each schema error with its line.
- `DomainLoaderImpl` checks after the schema: each option ref names a goal, actor, story, use case,
  scenario or term in the file (not a step); each use case has a primary actor; no other domain has
  the name. Those problems carry no line numbers.
- An empty question already fails the schema (an option is required), with its line.
- A dangling ref fails the schema too (`cvc-id.1`), but Xerces reports it at the end of the
  document, not at the ref.
- `requel-cli` depends only on gateway-api, gateway-rest-client, picocli and Jackson.

## Locked decisions

### The `domain-format` module

- `modules/domain-format`, artifact `domain-format`, JDK only (StAX and `javax.xml.validation`). It
  copies `doc/samples/domain.xsd` and `project.xsd` onto its classpath at `schema/` (moved from
  project-jpa's pom), so there is still one source.
- `DomainSchema` moves here from project-jpa, unchanged.
- `DomainFileChecker.check(byte[])` returns `List<DomainProblem>`, each `(line, message)`, in file
  order: the schema's errors, then, if the file is well-formed, one StAX pass with the reader's
  locations for:
  - a ref to an id no entity element in the file has (at the ref's line);
  - a ref to a step (at the ref's line: add its scenario);
  - a use case with no `primaryActorRef` (at the use case's line);
  - a question that raises, further down its own branch, a question with the same text (at the
    repeated question's line);
  - a question with no options (the schema catches it; the pass reports it too, at the question's
    line, in case the schema is loosened).
  The schema's own `cvc-id.1` for a dangling ref is dropped from the list when the pass reports that
  ref, so each problem appears once.
- The module is added to the root reactor and to `coverage-report`'s dependencies.

### The loader

- `DomainLoaderImpl` runs `DomainFileChecker` first, instead of `DomainSchema` and its own ref,
  step and primary-actor checks. Its refused files now carry line numbers. The name check stays
  where it is.

### The CLI

- `requel domain validate FILE`: runs the checker locally, prints `FILE:LINE: message` per problem
  and exits non-zero (`ExitCode.VALIDATION`, or the CLI's nearest existing code) if there are any;
  prints `FILE is a valid domain file (KEY vN).` otherwise. `--output json` prints the problems as
  a JSON list. It doesn't contact the server.
- requel-cli depends on domain-format; the shaded jar takes the two schemas with it.

### The guide

- `doc/guides/DOMAINS.md`: what a domain is; the format element by element (the root and its
  attributes, the entity sections and the attributes they need, `tags` and the `constraint` tag,
  `questions`, `question`, `option`, `adds`/`ref`, nested questions); one small complete example
  (base set, two questions, a branching option, a constraint goal); the checks and what each
  message means; how loading works (bundled `domains/*.xml` at startup, `LoadDomain` and
  `requel domain load`, versions: the same version changes nothing, a newer one replaces the older,
  an older one is skipped); how to validate first.
- The example is also a file, `doc/samples/web-shop-domain.xml`, so tests load the same text the
  guide shows (the guide includes it verbatim; a test checks the two match).
- `doc/README.md` and CLAUDE.md's Key Documentation list the guide.

### Publishing

- `website/integration/2.1/domain.xsd`, byte-identical to `doc/samples/domain.xsd`; the existing
  schema-copy test grows a second assertion (or a sibling test) for it.

## Steps

1. `domain-format` module: pom (schema resources), `DomainSchema` moved, `DomainFileChecker`,
   `DomainProblem`; reactor and coverage-report.
2. project-jpa: drop the schema resource copy and `DomainSchema`; the loader calls the checker.
3. CLI: `domain validate`, its tests.
4. The guide, the sample file, the published schema and its test; doc index entries.
5. Release plan: #517 re-estimated to 3.

## Test plan

- **`DomainFileCheckerTest` (new, domain-format):** the sample file has no problems; a dangling ref,
  a step ref, a use case with no primary actor, an empty question and a repeated question on a
  branch are each reported once, at the right line; schema errors keep their lines; malformed XML is
  a problem, not an exception; nothing is fetched by URL (the #514 `DomainSchemaTest` moves here).
- **`DomainLoaderIT`:** its refusal cases now assert the line numbers; the guide's sample loads and
  reads back (base set, both questions, the branch, the constraint tag).
- **`DomainCommandTest` (CLI):** validate prints `FILE:LINE: message` lines and exits non-zero for
  a bad file, prints the valid line and exits 0 for the sample, prints JSON with `--output json`,
  and a missing file is a usage error.
- **Schema copy test:** `website/integration/2.1/domain.xsd` matches `doc/samples/domain.xsd`.

## Out of scope

- Validating against what a server has loaded (another domain's name, versions): `LoadDomain`
  reports those.
- An MCP resource or prompt that serves the guide to AI clients.
- Editing domains in the app; the "Web application" domain itself (#518).

## Risks

- **The module boundary.** project-jpa and requel-cli both depend on domain-format, which depends on
  nothing; if a check ever needs JPA it belongs in the loader, not here.
- **The CLI jar.** It grows by the two schemas and a few classes; no new libraries.
- **Line numbers from StAX** are where the element starts; for a multi-line start tag that is its
  first line, which is what an editor jumps to.

## Acceptance criteria → where

| AC | Where |
|---|---|
| The guide's example validates and loads | `DomainFileCheckerTest`, `DomainLoaderIT`, CLI test |
| The validator reports a dangling bundle reference, with its line | `DomainFileCheckerTest`, CLI test |
| The validator reports an empty question, with its line | `DomainFileCheckerTest` |
| The validator reports a follow-on cycle (a question repeated down its own branch), with its line | `DomainFileCheckerTest` |
