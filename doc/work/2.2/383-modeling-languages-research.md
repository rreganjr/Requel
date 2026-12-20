# #383 — Modeling languages for Requel: research report

https://github.com/rreganjr/Requel/issues/383 · Plan:
[383-modeling-research-plan.md](383-modeling-research-plan.md) · Epic draft:
[383-modeling-epic.md](383-modeling-epic.md)

Written 2026-12-08 against `release/2.2` at the #518 merge (`b9c32b2`).

## Summary

Requel already holds enough to draw the **problem side** of a system: who uses it (actors), what
they do (use cases, scenarios and steps that now carry an actor role, #468), why (goals and their
relations), and the words (glossary). It holds nothing of the **solution side**: the software
systems, containers and interfaces that realize it. The two spikes confirm both halves:

- **UML from use cases works today** with no model change. Use case, activity and sequence
  diagrams came straight out of a project's content, and when a scenario's steps carry roles the
  sequence diagram is genuinely useful. Steps without roles give a one-sided diagram.
- **C4 needs new entities.** Of the C4 workspace written for Requel's own requirements, the people
  and the top-level system came from Requel; every container, technology and most relationships
  were invented. Structurizr's tooling (Java libraries and its MCP server) validated, inspected and
  exported the result without trouble.

**Recommendation: a mix, in three phases**, each useful alone and each outside the default path:

1. **Derive and show** (no model change): UML use case, activity and sequence diagrams and a goal
   graph, rendered in the app with Mermaid; an EARS-style `requirements.md` and an agent-context
   (steering) generator; a lean MCP read for agents.
2. **A small solution side**: one native, annotatable *solution element* with a kind (system,
   container, component, module) and a parent, keyed, related to actors and to the use cases it
   realizes; C4 views in the app and a Structurizr
   DSL export, both produced in-process by Structurizr's Java libraries.
3. **AI on top**: propose a C4 model from the requirements (the #511 propose / review / accept
   flow), and emit `design.md` / `tasks.md` that cite requirement keys (#542).

**Supported:** C4 (context, container), Structurizr DSL (output), UML use case / activity /
sequence (derived), a goal graph (derived, not KAOS notation), EARS requirements, steering output.
**Already shipped:** Gherkin (#496), ReqIF (#512). **Deferred:** arc42 and ADRs, UML class /
domain and ER models, OpenAPI, KAOS notation, SysML v2. **Rejected:** ArchiMate, iStar 2.0 / GRL,
BPMN, DMN, UML state machines, AsyncAPI, D2.

The epic is 14 children, 46 points, filed on `v2.2` (decided at review).

## What Requel has to work with

| Entity | What a model can use | Since |
|---|---|---|
| Project | Name and text: the system's name and purpose | 1.0 |
| Actor | Name and text. No flag for "part of the system" vs "outside it" | 1.0 |
| Goal | Name, text, `constraint` tag, relations (`Supports`, `Conflicts`, `Refines` and the rest) | 1.0 |
| Story | Name, text, type (Success / Exception), primary actor | 1.0 |
| Use case | Primary actor, primary scenario, additional scenarios, linked goals, actors and stories | 1.0 |
| Scenario / step | Ordered steps; scenario type (PreCondition, Primary, Optional, Alternative, Exception); a step's actor as a role (PRIMARY_ACTOR, SYSTEM, NAMED) | 1.0, #468 |
| Glossary term | Name and definition: names, not attributes | 1.0 |
| Keys | A stable key per entity (`UC-6PZ68X`), cited by every emit | #542 |
| Approval | Draft / in review / approved per entity | #501 |
| Traceability | Goals ↔ use cases ↔ stories, with gaps | #497 |

Outputs today: four built-in generators (HTML specification, Ticket (Markdown), Gherkin, ReqIF),
project XML, and the MCP server (109 tools, including `getProjectContent`). Assistant definition
kinds: `REVIEW`, `POLICY`, `CORPUS`, `EXTRACT`, `PROPOSE`.

## Catalog

The call is **support** (in the epic), **defer** (worth doing, not now, with what would change
the call), **reject** (not for Requel), or **shipped**.

### Architecture

| Candidate | Purpose | Feeds from Requel | Format | Tooling, license | MCP / API | Call |
|---|---|---|---|---|---|---|
| [C4 model](https://c4model.com/) | Software architecture at four zoom levels, plus landscape, dynamic and deployment views | Actors → people; project → software system; use cases → relationships. Containers, components, technologies: none | Notation, no file format of its own | Structurizr, LikeC4, C4-PlantUML, Mermaid | Via Structurizr or LikeC4 | **Support** context and container; component later |
| [Structurizr DSL](https://docs.structurizr.com/dsl) | C4 "models as code" | Generated from the above | Text DSL; JSON workspace | Java libraries (Apache 2.0), CLI, server, static export | Official MCP server: validate, parse, inspect, export to PlantUML / C4-PlantUML / Mermaid; server CRUD | **Support** as the export and in-process renderer |
| [LikeC4](https://likec4.dev/) | C4-style DSL with custom notation | Same as Structurizr | Text DSL | TypeScript, MIT | MCP server is read-only over a model in files | **Defer**: no Java library, so it can't run inside Requel; Structurizr DSL covers the export |
| [arc42](https://arc42.org/overview) | A 12-section architecture documentation template | Goals (§1), constraint goals (§2), context (§3), glossary (§12); the rest is solution-side | Markdown / AsciiDoc template | Free template | None | **Defer** until the C4 entities exist; then it is a generator |
| ADRs | Records of architecture decisions | Nothing yet; IBIS issues and positions are close in shape | Markdown | Templates | None | **Defer**; Structurizr's `inspect` flags their absence. Revisit with arc42 |
| [ArchiMate 3.2](https://www.opengroup.org/archimate-forum/archimate-overview) | Enterprise architecture: business, application, technology layers | Goals and actors map to its motivation layer | Open Group exchange XML | Archi (free) | A community MCP server exists | **Reject**: enterprise scope; Requel works per project |

### UML

| Candidate | Feeds from Requel | Gaps the spike found | Call |
|---|---|---|---|
| Use case diagram | Actors, use cases, primary actor; a NAMED step role gives a secondary actor | Secondary actors aren't on the use case itself; they come only from step roles | **Support** (derived) |
| Activity diagram | A scenario's ordered steps; roles give swimlanes | No branch points: an Alternative or Exception scenario doesn't say which step it branches from or on what condition | **Support** (derived, linear); branching needs an "extends at step N, when …" link, deferred |
| Sequence diagram | Steps with roles: actor → system, system → named actor | A SYSTEM step says what the system does, not to whom; the receiver is inferred from the next step | **Support** (derived), useful only where steps have roles |
| Class / domain model | Glossary term names | No attributes, associations or multiplicities | **Defer**: a domain model is a new entity kind; revisit with ER |
| State machine | Nothing | Requel has no states or transitions | **Reject** |

### Goal modeling

| Candidate | Fit | Call |
|---|---|---|
| KAOS | Requel's goals with `Refines` / `Conflicts` / `Supports` are a goal graph close to KAOS's refinement graph, without agents, obstacles or operations | **Support** a goal graph diagram (derived); **defer** KAOS notation and its obstacle analysis |
| [iStar 2.0](https://arxiv.org/abs/1605.07767) | Actor dependencies (who depends on whom for what) that Requel doesn't model; the open-source [piStar](https://cin.ufpe.br/~jhcp/pistar) tool | **Reject**: a research notation whose core (dependencies between actors) Requel lacks |
| GRL (URN) | Like iStar plus contribution weights | **Reject**, for the same reason |

### Process and decisions

| Candidate | Fit | Call |
|---|---|---|
| BPMN 2.0 | Business processes with gateways and events. Scenarios are linear and per use case; a process crosses them | **Reject**: a different modeling job; bpmn-js would be a large UI dependency for little |
| [DMN](https://www.omg.org/spec/DMN) | Decision tables; nothing in Requel feeds it | **Reject** |

### Systems engineering

| Candidate | Fit | Call |
|---|---|---|
| [SysML v2](https://www.omg.org/spec/SysML) | Adopted by the OMG in 2025, with a textual notation and a standard API. Its requirements and use cases map onto Requel's | **Defer**: the audience (MBSE, hardware and systems engineering) is not Requel's today. Revisit if a user asks; the API would make it an export, not a model |

### Data

| Candidate | Fit | Call |
|---|---|---|
| ER / domain model | Glossary gives entity names only | **Defer** with the UML class model |

### Executable and agent-facing specs

| Candidate | State | Call |
|---|---|---|
| Gherkin / BDD | Built-in generator, scenarios as features, keys as tags | **Shipped** (#496) |
| ReqIF | Built-in generator | **Shipped** (#512) |
| EARS `requirements.md` | The [Kiro](https://kiro.dev/docs/specs/concepts) and [Spec Kit](https://github.com/github/spec-kit) requirements half: user stories with acceptance criteria in EARS (`WHEN … THE SYSTEM SHALL …`). Unblocked by #468 (roles say who acts) and #542 (keys to cite) | **Support**: a built-in generator |
| Steering / constitution | Kiro steering files and Spec Kit's `constitution.md`: project context every agent session reads. Requel holds most of it (purpose, actors, glossary, constraint goals) | **Support**: a small built-in generator |
| `design.md` / `tasks.md` | Solution-side documents citing requirement numbers | **Support** in phase 3, from the C4 entities |
| [OpenAPI 3.2](https://www.openapis.org/) | A use case's SYSTEM steps are the natural source of operations | **Defer**: the spike shows system steps don't name data or receivers; needs containers (phase 2) first and an interface entity after |
| AsyncAPI 3 | Event interfaces | **Reject** for now: nothing in Requel describes events |

### Diagrams-as-code (output targets)

| Format | Use in Requel | Call |
|---|---|---|
| Mermaid | Renders in the browser (MIT); flowchart and sequence are stable. Its native C4 syntax is still experimental, but Structurizr's Mermaid exporter emits flowcharts, not that syntax | **Support**: the in-app renderer |
| PlantUML / C4-PlantUML | Richer UML; runs in Java, so a server-side render or a download | **Support** as a download format only |
| D2 | Go, MPL 2.0; no Java library | **Reject**: nothing it adds over Mermaid and PlantUML |

## Spike 1: C4 with Structurizr and two MCP servers

**Setup.** Requel 2.2.0-dev on a fresh MySQL 8 with Flyway; `doc/samples/Requel.xml` imported
through `ImportProject`. Structurizr's MCP server built from source: it is now the `mcp` command of
the Structurizr application (`structurizr/structurizr`, main), served over stateless HTTP; the
public instance at `mcp.structurizr.com` runs the same tools. A small MCP client held both servers
the way an agent would.

**Steps and results.**

1. **Read from Requel MCP.** `getProjectContent` returned the whole project in one call (144,097
   of 400,000 characters). Usable, but:
   - Relationships are ids (`primaryActorId: 11`), so an agent has to join them itself.
   - Every entity carries the NLP assistant's parse notes ("Phrase Structure: (ROOT …"), most of
     the size and no use for modeling.
   - Keys from #542 are present as `entityKey`.
2. **Write the DSL** (below). From Requel: the two people, the software system, two
   relationships (one per use case), and the Email system (from the goal "Notification of Project
   Changes" and the story where Theresa follows a link in an email). Invented: all four
   containers, every technology, five of the eight relationships.
3. **The actor that isn't a person.** "Automated Assistant" is an actor whose text says it "is
   part of the system". C4 makes it a container, not a person. Requel has no way to say an actor
   is inside the system.
4. **Validate, inspect, export through Structurizr MCP.** `validate` returned `OK`; `inspect`
   flagged no workspace scope, no documentation and no decisions on a system with containers, and
   relationships without a technology; `export-mermaid` and `export-c4plantuml` returned the
   views. A broken reference came back with `isError: false` and the problem only in the text,
   so an agent has to read the message, not the flag.
5. **The same in-process.** `structurizr-dsl` and `structurizr-export` 6.2.4 parsed the file and
   exported both views to Mermaid, PlantUML and C4-PlantUML. All six rendered (Mermaid CLI,
   PlantUML 1.2026.10 with Graphviz).
6. **Write back to Requel.** An issue on the "Automated Assistant" actor, through Requel MCP's
   `EditIssue`, asking whether actors inside the system should be marked. It landed. On the
   way, calling `EditIssue` with wrong argument names (`annotatableEntityType`) returned
   `Cannot invoke "Object.hashCode()" because "key" is null` instead of an invalid-parameters
   error, though the tool's schema says `additionalProperties: false`.
7. **What the views lost.** The two Project User use cases (create a project, log in) became one
   context-level arrow with one label: C4 relationships summarize, so a use case is better as a
   trace link on a relationship than as the relationship itself.

**The DSL** (`requel.source` records where each element came from):

```
workspace "Requel" "A collaborative system for the elicitation and analysis of requirements facilitated by automated assistants." {

    !identifiers hierarchical

    model {
        properties {
            "requel.project" "Requel"
        }

        projectUser = person "Project User" "Project users use the system to create Requirements in projects." {
            properties {
                "requel.source" "actor"
                "requel.actor" "Project User"
            }
        }
        systemAdmin = person "System Admin" "System administrator users create other users and manage the system level user permissions." {
            properties {
                "requel.source" "actor"
                "requel.actor" "System Admin"
            }
        }

        requel = softwareSystem "Requel" "A collaborative system for the elicitation and analysis of requirements facilitated by automated assistants." {
            properties {
                "requel.source" "project"
            }

            spa = container "Web application" "The screens project users and administrators work in." "Angular" "Browser" {
                properties {
                    "requel.source" "invented"
                }
            }
            api = container "API" "Commands and queries over the requirements; runs the assistants." "Java, Spring Boot" {
                properties {
                    "requel.source" "invented"
                }
            }
            assistant = container "Automated Assistant" "Analyzes requirements as they are added and adds issues and notes." "Java, NLP" {
                properties {
                    "requel.source" "actor"
                    "requel.actor" "Automated Assistant"
                    "requel.goal" "Automatted Assistance"
                }
            }
            database = container "Database" "Projects, requirements, annotations and users." "MySQL" "Database" {
                properties {
                    "requel.source" "invented"
                }
            }
        }

        email = softwareSystem "Email" "Delivers account and change notifications." "External" {
            properties {
                "requel.source" "goal"
                "requel.goal" "Notification of Project Changes"
                "requel.story" "Theresa logs in to the system"
            }
        }

        projectUser -> requel.spa "Creates projects and requirements, discusses issues" "HTTPS" {
            properties {
                "requel.useCase" "A user creates a new project"
            }
        }
        systemAdmin -> requel.spa "Creates users and manages their permissions" "HTTPS" {
            properties {
                "requel.source" "actor"
            }
        }
        projectUser -> requel.spa "Logs in" "HTTPS" {
            properties {
                "requel.useCase" "A user logs in to the system"
            }
        }
        requel.spa -> requel.api "Calls" "JSON/HTTPS"
        requel.api -> requel.database "Reads and writes" "JDBC"
        requel.api -> requel.assistant "Runs after each change"
        requel.assistant -> requel.database "Adds issues and notes" "JDBC"
        requel.api -> email "Sends account and change notifications" "SMTP" {
            properties {
                "requel.goal" "Notification of Project Changes"
            }
        }
        email -> projectUser "Delivers notifications to"
    }

    views {
        systemContext requel "SystemContext" {
            include *
            autolayout lr
        }
        container requel "Containers" {
            include *
            autolayout lr
        }
        styles {
            element "Person" {
                shape person
            }
            element "Database" {
                shape cylinder
            }
            element "External" {
                background #999999
            }
        }
    }
}
```

**Structurizr MCP `inspect`** (verbatim):

```
ERROR: This workspace has no defined scope. It is recommended that the workspace scope is set to "Landscape" or "SoftwareSystem".
ERROR: The software system "Requel" has containers, but is missing documentation.
ERROR: The software system "Requel" has containers, but is missing decisions.
ERROR: The relationship between the container "Requel.API" and the container "Requel.Automated Assistant" is missing a technology.
ERROR: The relationship between the software system "Email" and the person "Project User" is missing a technology.
```

**System context, exported to C4-PlantUML** (in-process `C4PlantUMLExporter`):

```
@startuml
title <size:24>System Context View: Requel</size>

set separator none
left to right direction

!include <C4/C4>
!include <C4/C4_Context>

Person(ProjectUser, "Project User", $descr="Project users use the system to create Requirements in projects.", $tags="", $link="")
Person(SystemAdmin, "System Admin", $descr="System administrator users create other users and manage the system level user permissions.", $tags="", $link="")
System(Requel, "Requel", $descr="A collaborative system for the elicitation and analysis of requirements facilitated by automated assistants.", $tags="", $link="")
System(Email, "Email", $descr="Delivers account and change notifications.", $tags="", $link="")

Rel(ProjectUser, Requel, "Creates projects and requirements, discusses issues", $techn="HTTPS", $tags="", $link="")
Rel(SystemAdmin, Requel, "Creates users and manages their permissions", $techn="HTTPS", $tags="", $link="")
Rel(Requel, Email, "Sends account and change notifications", $techn="SMTP", $tags="", $link="")
Rel(Email, ProjectUser, "Delivers notifications to", $techn="", $tags="", $link="")

SHOW_LEGEND(true)
hide stereotypes
@enduml
```

The Mermaid export of the same view is a `graph LR` flowchart with HTML labels (about 2,800
characters), which renders in Mermaid's stable flowchart support rather than its experimental C4
syntax.

## Spike 2: UML from a use case

**Setup.** A project "Web Shop Spike" from the Web Application domain (#518), answered: our own
developers, a managed platform, email and password, hosted checkout. That gave four use cases
(Sign in, Reset a forgotten password, Sign up, Check out), each with a three-step primary
scenario. *Check out*'s scenario was then rewritten through `EditScenario` with step roles
(#468), adding two SYSTEM steps and a NAMED Payment Provider step. A throwaway script turned
`getProjectContent` into PlantUML and Mermaid; every diagram rendered.

**Use case diagram** (Mermaid has no use case diagram, so a flowchart stands in; PlantUML has one):

```
flowchart LR
  RegisteredUser["👤 Registered User"]
  Visitor["👤 Visitor"]
  PaymentProvider["👤 Payment Provider"]
  subgraph system["Web Shop Spike"]
    UC12(["Sign in"])
    UC13(["Reset a forgotten password"])
    UC14(["Sign up"])
    UC15(["Check out"])
  end
  RegisteredUser --> UC12
  RegisteredUser --> UC13
  Visitor --> UC14
  Visitor --> UC15
  UC15 --- PaymentProvider
```

**Check out, with roles: sequence** (PlantUML):

```
@startuml
title Check out: Pay for an order
actor "Visitor" as Visitor
participant "System" as System
participant "Payment Provider" as PaymentProvider
Visitor -> System : reviews what they chose
System -> PaymentProvider : sends the order total to the payment provider
PaymentProvider --> System : takes the payment
System -> System : records the order
System --> Visitor : shows a confirmation and emails it
@enduml
```

**Check out, with roles: activity** (PlantUML, swimlanes from the roles):

```
@startuml
title Check out: Pay for an order
|Visitor|
start
:reviews what they chose;
|System|
:sends the order total to the payment provider;
|Payment Provider|
:takes the payment;
|System|
:records the order;
:shows a confirmation and emails it;
stop
@enduml
```

**Sign up, as the domain wrote it (no roles): activity** (PlantUML):

```
@startuml
title Sign up: Sign up with an email and a password
start
:The visitor opens the sign-up page;
:The visitor enters an email and a password;
:The visitor confirms the email from a link sent to it;
stop
@enduml
```

The Sign up sequence diagram is three arrows from Visitor to System and nothing back.

**Where the steps were too loose.**

- **No roles, no system.** The Web Application domain's steps name the actor in their wording
  and have no SYSTEM steps, so the sequence diagram has no responses. With roles (Check out) it
  reads like a real interaction. The domain's next version should use roles.
- **Who receives a system step.** "sends the order total to the payment provider" says the
  receiver only in prose; the generator had to look at the next step's actor.
- **Secondary actors.** Payment Provider appears on the use case diagram only because a NAMED step
  names it; the use case's own actor list is empty.
- **No branches.** Alternative and Exception scenarios exist, but nothing says which step they
  branch from or under what condition, so an activity diagram can't draw the decision.
- **One scenario per diagram.** The diagrams show the primary scenario; drawing the others is easy
  once they say where they attach.

## Decisions

### Integration approach: a mix

- **Derive and export, no new entities,** wherever Requel already has the material: UML use case,
  activity and sequence diagrams, the goal graph, EARS requirements, steering output. Generated
  server-side as Mermaid (for the app) and PlantUML (for download), and available to agents
  through MCP.
- **Native entities for the solution side,** kept small: one *solution element* with a fixed
  `kind` (`SYSTEM`, `CONTAINER`, `COMPONENT`, `MODULE`), a parent, a technology and an external
  flag, related to actors (as C4 people) and to each other, each relation able to cite the use
  cases it realizes. Entities rather than export-only because they are what traceability,
  annotation and approval attach to: an element with no use case behind it, or a use case no
  element realizes, is the gap the traceability page (#497) should show.
  - **One kinded entity, not a class per level** (decided at the draft's review, 2026-12-08).
    What Requel does with them is the same at every level; the levels are notation (C4 says
    system / container / component, UML component / package / class, arc42 numbered building
    block levels), so each export maps the kind to its own name. The level rules (a container
    sits in a system; only a system is external) are validation on the commands. Requel already
    works this way: goal relations are one entity with a type, and steps share the scenarios
    table under a type column.
  - **Annotatable** through `AnnotatableTypeRegistry`, like every other entity, so assistants and
    people can raise issues on them.
  - **Keyed** (#542, prefix `SE-`) and **approvable** (#501).
  - **In `project.xsd`** as new optional elements; older files still import, and import / export
    round-trips them. A new major element is a `project.xsd` change with round-trip tests, as the
    guardrails require.
  - Code-level kinds (classes, functions) are out: edited by hand they go stale, and they are
    better derived from code (#509). Deployment nodes and interfaces are out until the model
    proves useful.
- **Round-trip with an external tool: not now.** Structurizr DSL is an *export*. Importing DSL
  back would need a mapping for everything Requel doesn't model (technologies, styles, views,
  deployment); the agent workflow the spike tested (read Requel, write DSL, write findings back as
  annotations) already works over MCP without it.
- **AI assistants** sit at the end: a `PROPOSE`-kind definition that drafts solution elements
  from the requirements for review (the #511 flow), and a generator that turns the model into
  `design.md` / `tasks.md` citing keys. No new `EMIT` definition kind: the generators are
  deterministic, and the drafting reuses `PROPOSE`.

### UI rendering: Mermaid in the app

Mermaid renders in the browser, so the app needs no diagram server; Structurizr's exporter already
produces Mermaid for C4 views, and UML views are short to generate. PlantUML stays a download for
people who want its richer layout. Embedding Structurizr's own viewer would mean running a
Structurizr server beside Requel (rejected: an extra service to host for a view Mermaid gives), and
linking out loses the trace links back to Requel's entities.

### Design and tasks: (a), the solution-side entities

Of the second comment's two options, (a) — solution-side entities linked to goals and use cases —
because it is the only one in which "this task realizes that requirement" is checkable inside
Requel. (b), an `EMIT` kind drafting `design.md` / `tasks.md` from the requirements and the repo,
becomes the phase-3 generator over (a)'s entities, with the AI part done by `PROPOSE`.

### Acceptance criteria: on scenarios

Stories don't get their own ordered criteria. A story's acceptance criteria are the scenario that
realizes it: a scenario is already ordered, annotatable, approvable, keyed and exported to Gherkin.
The light path is an action "create a scenario for this story", and the requirements generator
renders each story with the scenarios that realize it as its EARS criteria. One structure, not
two that drift.

### Interface contracts: deferred

OpenAPI needs the operations, data and receivers that a SYSTEM step doesn't carry. Containers
(phase 2) give operations a home; an interface entity is the follow-on once they exist.

### Requirements spec and steering: in this epic

Both are small built-in generators over what Requel holds, so they are phase-1 children rather
than separate tickets.

### The light-path test

Every child is applied to it:

| Child | Removes more work than it adds? | Off the default path? |
|---|---|---|
| Diagrams (UML, goal graph) | Yes: nothing to enter, they draw what is there | A tab or a button |
| EARS requirements, steering | Yes: replace hand-written spec files | A generator, run on demand |
| Lean MCP read | Yes: agents stop parsing NLP notes and ids | A new tool beside the old |
| Solution elements | Only when a team wants architecture in Requel; then it replaces a separate drawing tool and adds traceability | Optional: a project with none behaves as today |
| Model proposal, design / tasks | Yes, once containers exist | On demand |

### Found along the way

- **Requel MCP: unknown arguments.** `EditIssue` with argument names not in its schema failed with a
  `NullPointerException` message instead of an invalid-parameters error. Folded into the lean MCP
  read child, which touches the same argument handling.
- **Structurizr MCP:** an invalid DSL returns `isError: false` with the error in the text. Not
  Requel's to fix; noted for whoever wires an agent to it.
- **The Web Application domain** (#518) writes its steps without roles and without system
  responses. A version 2 with roles makes its diagrams useful; a phase-1 child.

## Not supported, and why

| Candidate | Why |
|---|---|
| ArchiMate | Enterprise architecture across many systems; Requel's unit is the project |
| iStar 2.0, GRL | Their core is actor dependencies, which Requel doesn't model; research tooling |
| BPMN | Cross-use-case business processes with gateways; a different job from scenarios |
| DMN | Nothing in Requel feeds decision tables |
| UML state machines | Requel has no states or transitions |
| AsyncAPI | Nothing in Requel describes events |
| D2 | Adds nothing over Mermaid and PlantUML, and has no Java library |
| Code generation from models | Out of scope (ticket) |
| A hosted or paid Structurizr product | Out of scope (ticket) |

## The epic

Drafted in [383-modeling-epic.md](383-modeling-epic.md), filed by
`scripts/create-modeling-epic.sh`. Fourteen children in three phases, 46 points:

| Phase | Child | Size |
|---|---|---|
| 1 Derive and show | UML diagrams from use cases: generator, REST and MCP | 3 |
| 1 | Diagrams in the app: Mermaid rendering on use cases and the project | 3 |
| 1 | Goal graph diagram | 2 |
| 1 | Requirements spec (EARS) generator | 3 |
| 1 | Agent context (steering) generator | 2 |
| 1 | Lean model read for agents over MCP | 3 |
| 1 | Web Application domain v2: step roles and system steps | 2 |
| 2 Solution side | Solution elements (systems, containers, components) as entities | 5 |
| 2 | Relationships between actors and solution elements, with use case trace links | 5 |
| 2 | Editing solution elements and relationships in the app | 5 |
| 2 | C4 views in the app and Structurizr DSL export | 3 |
| 2 | Solution elements in traceability | 2 |
| 3 AI | Propose a C4 model from the requirements | 5 |
| 3 | Design and tasks generator | 3 |

## Sources

- Structurizr: [MCP server](https://docs.structurizr.com/ai/mcp), [DSL](https://docs.structurizr.com/dsl), [repository](https://github.com/structurizr/structurizr) (the `mcp` command and its tools read from source, main branch, 2026-12-08)
- [C4 model](https://c4model.com/) · [LikeC4](https://likec4.dev/) · [arc42](https://arc42.org/overview)
- [ArchiMate](https://www.opengroup.org/archimate-forum/archimate-overview) · [SysML v2 at the OMG](https://www.omg.org/spec/SysML) · [DMN](https://www.omg.org/spec/DMN)
- [iStar 2.0 language guide](https://arxiv.org/abs/1605.07767) · [piStar](https://cin.ufpe.br/~jhcp/pistar)
- [Kiro specs](https://kiro.dev/docs/specs/concepts) · [GitHub Spec Kit](https://github.com/github/spec-kit) · [Böckeler, SDD tools](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
- [OpenAPI](https://www.openapis.org/) · [AsyncAPI 3.0](https://www.asyncapi.com/blog/release-notes-3.0.0)
- [Mermaid C4 (experimental)](https://mermaid.js.org/syntax/c4.html) · [D2](https://d2lang.com)
- In this repository: `doc/work/backlog/SDD-review.md`, `doc/guides/emit-ticket-format.md`
