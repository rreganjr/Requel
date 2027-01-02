# Domains: the file format

A **domain** is a starter for a kind of project, such as a web shop: the goals, actors, stories,
use cases and glossary terms most projects of that kind need, the solution they usually have and the
people it concerns, and questions whose answers each add more of them. Domains are written as XML
files and loaded into Requel. Everyone can browse the loaded ones in the app (Domains, in the
sidebar), and a system administrator can change one there and publish it as its next version (see
"Editing a domain in the app"). This guide is enough to write a file, by hand or with an AI, without
reading the code.

The schema is [`doc/samples/domain.xsd`](../samples/domain.xsd), published at
`https://rreganjr.github.io/Requel/integration/2.1/domain.xsd`. It includes `project.xsd` and
reuses its entity elements unchanged, so a domain's goals and use cases are written exactly as in
a project export.

## Summary

1. Write the file: a `<domain>` with a key and a version, the entities, then the questions.
2. Check it: `requel domain validate my-domain.xml` (offline; no server or login).
3. Load it: a system administrator runs `requel domain load my-domain.xml`, or puts it in
   `domains/` on the server's classpath to load at startup.
4. To change it, raise its version and load it again: the new version replaces the old. Or edit it in
   the app and publish.
5. Use it: start from it in the New project wizard, or **Add a domain** on a project's overview
   (`AddDomain`).

## The parts of a domain

- **The base set:** the entities no answer adds. Every project the domain is applied to gets them.
- **Questions:** each becomes an issue in the project, with a severity (see "Answering a
  question").
- **Options:** the answers to a question. Each lists the entities it **adds** (its bundle) and the
  follow-on questions it raises. An entity can be in more than one option's bundle.
- **Open text:** a question can be answered in writing instead of with an option (2.3).
- **Constraints:** a goal tagged `constraint`. There is no separate constraint element.

## The format, element by element

All elements are in the namespace `http://www.rreganjr.com/requel`.

### `<domain>`

The root. Its children come in this order, and all but `name` are optional.

| Attribute | Required | Meaning |
|---|---|---|
| `key` | yes | The domain's identity, unique among domains: lowercase words joined by hyphens, at most 100 characters, e.g. `web-shop`. |
| `version` | yes | A positive whole number. Loading a file whose key is loaded replaces it only if this is higher. |

| Child | Meaning |
|---|---|
| `<name>` | The name shown in the app, unique among domains (a project may share it). |
| `<description>` | A sentence or two shown under the name. |
| `<glossary>` | `<term>` elements. |
| `<goals>` | `<goal>` elements. |
| `<actors>` | `<actor>` elements. |
| `<stories>` | `<story>` elements. |
| `<scenarios>` | `<step>` and `<scenario>` elements; a scenario lists its steps. |
| `<usecases>` | `<usecase>` elements. |
| `<stakeholders>` | `<nonuser-stakeholder>` elements: people and organizations without an account. (2.3) |
| `<solutionElements>` | `<solutionElement>` elements for the systems, each with what is in it nested. (2.3) |
| `<relationships>` | `<relationship>` elements between actors and solution elements. (2.3) |
| `<tags>` | `<tagAssignment>` elements, for the constraint tag and any other tags. |
| `<questions>` | The top-level `<question>` elements. |

### Entities

Each entity element is the one a project file uses. What a domain needs:

- `id`: any XML name, unique in the file. Options, scenarios, use cases and stories refer to
  entities by it.
- `revision="1"`: required by `project.xsd`; its value isn't used.
- `<text>` (optional) and then `<name>`, in that order.

By type:

| Element | Notes |
|---|---|
| `<term>` | A glossary term. `canonicalTerm="ID"` makes it a synonym of another term. |
| `<goal>` | A goal. Tag it `constraint` to make it a constraint. `<goalRelations>` (after `<name>`) holds a `<goalRelation relationType="Refines" toGoal="ID"/>` for each relation from it (`Supports`, `Conflicts`, `Refines` and the rest, as in a project file). A relation reaches a project once it has both goals, whichever arrived first. |
| `<actor>` | An actor. `kind="SYSTEM"` makes it another system or organization, such as a payment provider, which the C4 views draw as an external software system; `kind="PERSON"` or no `kind` is a person. (#611) |
| `<story>` | `storyType="Success"` or `"Exception"`. `<actors><actorRef>ID</actorRef></actors>` lists its actors (before `<name>`). |
| `<step>` | A step, in `<scenarios>`, with `scenarioType="Primary"` (or `PreCondition`, `Optional`, `Alternative`, `Exception`). It is only used through a scenario. |
| `<scenario>` | A scenario: `<name>`, then `<steps>` with a `<stepRef>ID</stepRef>` per step, in order. |
| `<usecase>` | A use case: `<text>`, `<name>`, then `<primaryActorRef>ID</primaryActorRef>` (required) and `<scenarioRef>ID</scenarioRef>`, its main scenario. Its other scenarios, such as an alternative or an exception, go in `<additionalScenarios><scenarioRef>ID</scenarioRef></additionalScenarios>`, before `<name>`. A project gets the use case with all of them. (#720) |
| `<nonuser-stakeholder>` | Someone with an interest in the project who has no account. Unlike the others, `<name>` (required) comes before `<text>`. `<goals><goalRef>ID</goalRef></goals>`, before the name, links it to goals. Adding one never creates a user or grants a permission; a domain can't hold a user. No two share a name. |
| `<solutionElement>` | A part of the solution. `kind` is `SYSTEM`, `CONTAINER` (in a system), `COMPONENT` (in a container) or `MODULE` (in a component or a module); what is in an element is written inside it, after its `<name>` and `<technology>`. `external="true"` marks a system someone else runs. No two elements in the same place share a name. |
| `<relationship>` | An arrow: `from` and `to` are the ids of an actor or solution element each, not two actors, and not an element and one inside it. `<text>` says what it does ("Sends the payment to"), `<technology>` how, and `<useCases><useCaseRef>ID</useCaseRef></useCases>` which use cases it realizes: a use case the project doesn't have when the relationship is added is left out. It has no name, and there is one per direction. One that no answer adds needs both its ends to be in no answer either. |

For example, a payment provider and the shop's side of it:

```xml
<stakeholders>
    <nonuser-stakeholder id="st-finance" revision="1">
        <name>Finance Team</name>
        <text>Reconciles the payments.</text>
    </nonuser-stakeholder>
</stakeholders>
<solutionElements>
    <solutionElement id="e-shop" kind="SYSTEM" revision="1">
        <name>Shop</name>
        <solutionElement id="e-web" kind="CONTAINER" revision="1">
            <text>What customers use.</text>
            <name>Web App</name>
            <technology>Angular</technology>
        </solutionElement>
    </solutionElement>
    <solutionElement id="e-provider" kind="SYSTEM" external="true" revision="1">
        <name>Payment Provider</name>
    </solutionElement>
</solutionElements>
<relationships>
    <relationship id="r-pay" from="e-web" to="e-provider" revision="1">
        <text>Sends the payment to</text>
        <technology>HTTPS</technology>
    </relationship>
</relationships>
```

An answer that brings the provider lists both `e-provider` and `r-pay` in its `<adds>`, in any order.

A `createdBy`, `key` or review attribute on an entity is ignored: a domain's entities get their own
keys and start as drafts.

### `<tags>`

`<tagAssignment entityType="Goal" entityRef="ID" token="constraint"/>` tags an entity.
`entityType` is `Goal`, `Actor`, `Story`, `UseCase`, `Scenario`, `NonUserStakeholder`, `SolutionElement` or
`ModelRelationship`; `token` is a tag such as
`constraint` or `category:value`.

### `<question>`

| Part | Meaning |
|---|---|
| `severity` attribute | `LOW`, `MEDIUM` or `HIGH`: the severity of the issue it becomes. |
| `id` attribute (optional) | Names the question across versions, as an option's `id` names it: unique in the file, and at most 100 characters. The app's editor gives every question one. (#646) |
| `<text>` | The question. |
| `<option>` (one or more) | The answers. |
| `<openText>` instead of options (2.3) | The question is answered in writing. The `id` is then required: it is what projects know the question by. |

### `<openText>`

The answer is always kept with the question in the project. With `fills` it can also fill a field of
a project item, which whoever answers sees before it is added:

| Part | Meaning |
|---|---|
| `fills` attribute (optional) | `STAKEHOLDER_NAME`: the answer is the name of a stakeholder without an account. There are no other values yet. |

```xml
<question id="q-refunds" severity="MEDIUM">
    <text>Who approves refunds?</text>
    <openText fills="STAKEHOLDER_NAME"/>
</question>
```

It raises no follow-on questions, but an option can raise it as one.

### `<option>`

| Part | Meaning |
|---|---|
| `id` attribute (optional) | Names the option across versions: unique in the file, and not an entity's id. A question raised from version 1 can still be answered after version 2 loads when an option there has the same `id` (#515). Without one, the option is named by its place in the file, and a later version must keep that place and the question's and the option's text. Give options ids. |
| `<text>` | The answer. |
| `<adds>` (optional) | A `<ref id="ID"/>` for each entity the answer adds: a goal, actor, story, use case, scenario, term, stakeholder, solution element or relationship. Not a step: add its scenario, which brings its steps. A solution element brings the ones it sits in, but not the ones inside it: list those too. A relationship brings neither end: list any end the project won't already have. List a use case's scenarios with it, the other ones too: the use case brings its scenarios when it is copied, but a scenario no option lists is in the base set. And a scenario that another option lists still comes with the use case, whether or not that option is chosen. |
| `<question>` (any number) | The follow-on questions this answer raises, written here, inside it. |

Because a follow-on question is written inside the option that raises it, the questions form a
tree.

## An example

A small web shop. The base set is a goal, an actor, a story and a term. The first question
branches: taking payments through a provider adds a constraint and raises a follow-on question,
one of whose answers adds a second constraint. The second question's "Yes" adds a use case and its
scenario.

<!-- example: doc/samples/web-shop-domain.xml -->
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!--
  #517: the example domain in doc/guides/DOMAINS.md, which shows this file verbatim. A small shop
  that sells online: a base set every shop gets, and two questions; the first branches into a
  follow-on question, and one answer brings a constraint.
-->
<domain xmlns="http://www.rreganjr.com/requel" key="web-shop" version="1">
    <name>Web Shop</name>
    <description>A starter for a small shop that sells products online.</description>

    <glossary>
        <term id="t-customer" revision="1">
            <text>Someone who buys from the shop.</text>
            <name>Customer</name>
        </term>
    </glossary>

    <goals>
        <goal id="g-sell" revision="1">
            <text>Customers can find a product and pay for it online.</text>
            <name>Sell products online</name>
        </goal>
        <goal id="g-no-card-data" revision="1">
            <text>Card numbers go to the payment provider and are never sent to or stored by the shop.</text>
            <name>Card data never touches the shop</name>
        </goal>
        <goal id="g-pci" revision="1">
            <text>The shop meets PCI DSS for the card data it handles.</text>
            <name>Meet PCI DSS</name>
        </goal>
    </goals>

    <actors>
        <actor id="a-customer" revision="1">
            <text>Someone who buys from the shop.</text>
            <name>Customer</name>
        </actor>
        <actor id="a-provider" revision="1" kind="SYSTEM">
            <text>The company that takes the card payments.</text>
            <name>Payment Provider</name>
        </actor>
    </actors>

    <stories>
        <story id="s-checkout" storyType="Success" revision="1">
            <text>A customer puts a product in the cart and pays for it in under a minute.</text>
            <actors>
                <actorRef>a-customer</actorRef>
            </actors>
            <name>Quick checkout</name>
        </story>
    </stories>

    <scenarios>
        <step id="p-open" scenarioType="Primary" revision="1">
            <name>The customer opens the sign-in page</name>
        </step>
        <step id="p-sign-in" scenarioType="Primary" revision="1">
            <name>The customer signs in with an email and a password</name>
        </step>
        <scenario id="sc-sign-in" scenarioType="Primary" revision="1">
            <name>Sign in with a password</name>
            <steps>
                <stepRef>p-open</stepRef>
                <stepRef>p-sign-in</stepRef>
            </steps>
        </scenario>
    </scenarios>

    <usecases>
        <usecase id="uc-sign-in" revision="1">
            <text>A customer signs in to see past orders and check out faster.</text>
            <name>Sign in</name>
            <primaryActorRef>a-customer</primaryActorRef>
            <scenarioRef>sc-sign-in</scenarioRef>
        </usecase>
    </usecases>

    <tags>
        <tagAssignment entityType="Goal" entityRef="g-no-card-data" token="constraint"/>
        <tagAssignment entityType="Goal" entityRef="g-pci" token="constraint"/>
    </tags>

    <questions>
        <question severity="HIGH">
            <text>Who takes the card payments: a payment provider, or the shop itself?</text>
            <option id="o-provider">
                <text>A payment provider</text>
                <adds>
                    <ref id="g-no-card-data"/>
                    <ref id="a-provider"/>
                </adds>
                <question severity="MEDIUM">
                    <text>Does the payment provider host the checkout page?</text>
                    <option id="o-provider-hosted">
                        <text>Yes, the provider's hosted page</text>
                    </option>
                    <option id="o-provider-fields">
                        <text>No, the provider's fields in our page</text>
                        <adds>
                            <ref id="g-pci"/>
                        </adds>
                    </option>
                </question>
            </option>
            <option id="o-shop">
                <text>The shop itself</text>
                <adds>
                    <ref id="g-pci"/>
                </adds>
            </option>
        </question>
        <question severity="MEDIUM">
            <text>Do customers need accounts?</text>
            <option id="o-guest">
                <text>No, guest checkout only</text>
            </option>
            <option id="o-accounts">
                <text>Yes</text>
                <adds>
                    <ref id="uc-sign-in"/>
                    <ref id="sc-sign-in"/>
                </adds>
            </option>
        </question>
    </questions>
</domain>
```

The same file is [`doc/samples/web-shop-domain.xml`](../samples/web-shop-domain.xml); the tests
validate and load it, so the example can't drift from the format.

## Checking a file

`requel domain validate FILE` checks a file against the schema and the rules the server's loader
applies, without a server, and prints `FILE:LINE: message` for each problem (exit code 5), or
`FILE is a valid domain file (KEY vN).` (exit code 0). `--output json` prints the problems as JSON.

| Check | Message, in short |
|---|---|
| The schema | The parser's message, e.g. a missing `revision`, a severity that isn't `LOW`, `MEDIUM` or `HIGH`, or elements out of order. |
| A ref to an id the file doesn't have | `the option "…" adds 'ID', which no goal, actor, story, use case, scenario, glossary term, stakeholder, solution element or relationship in the file has` (at the ref) |
| A relationship with an end the file doesn't have, or that is a goal, say | `the relationship 'ID' has the end 'ID', which no actor or solution element in the file has` |
| A relationship in the base set with an end an answer adds | `the relationship 'ID' is in the base set, but an answer adds its end 'ID'; …` |
| A relationship between two actors, an element and itself or one inside it, or a second one in the same direction | `the relationship 'ID' joins two actors`, `… to itself`, `… one of which is inside the other`, `… there is one per direction` |
| A solution element in the wrong place, with a name beside it already, or external but not a system | `the solution element "…" is a CONTAINER, which sits in a SYSTEM` and the like |
| An entity with no name (a relationship has none to give) | `the stakeholder 'ID' has no name` |
| Two entities of one type with the same name, whatever its case; a step and a scenario count as one type | `there is already a stakeholder named "…" in the domain` |
| A `<technology>` over 255 characters | `the solution element "…": its technology is longer than 255 characters` |
| A ref to a step | `the option "…" adds the step 'ID'; add its scenario instead` |
| A ref to an option's `id` | `the option "…" adds the option 'ID'` |
| A use case with no primary actor | `the use case 'ID' has no primaryActorRef` |
| A use case with a scenario, its main one or another, that the file doesn't have or that is something else | `the use case 'ID' lists the scenario 'ID', which no scenario in the file has`, `… lists the goal 'ID' as a scenario` (at the `scenarioRef`) |
| A step with a named actor that its use case doesn't have | `the step 'ID' names the actor 'ID', which the use case 'ID' … neither has as its primary actor nor lists in its actors` (at the step's `actorRef`). A step whose `actorRole` is `NAMED` must name the primary actor or one of the `<actors>` of every use case that reaches its scenario; otherwise a project started from the domain gets an "actor … is not associated to the use case" issue on the step. (#609) |
| A question with neither options nor `<openText>` | `the question "…" has no options` |
| An open-text question with no `id` | `the open-text question "…" has no id` |
| A question or an option with no text | `a question has no text`, `an option of the question "…" has no text` |
| A question's or an option's `id` over 100 characters | `an option has an id longer than 100 characters` |
| A follow-on cycle | `the question "…" is raised again further down its own branch (first asked on line N)`: a question whose text an enclosing question on the same branch already asks. An interactive Q&A would ask it forever. The same question on another branch is fine. |

Loading checks two more things, which depend on what the server has: another domain can't have the
same name, and a version at or below the loaded one changes nothing.

## Answering a question

A question raised on a project is an issue on the project itself. It has one position for each
option, labelled **Choose**, and an Ignore position ("This question doesn't apply to this
project."). It is raised once per project: if an issue on the project already offers one of its
options, it isn't raised again.

Choosing an option resolves the issue and:

1. **Copies the option's bundle into the project.** This includes what each entity needs: a use
   case's primary actor and scenarios, a scenario's steps, a story's primary actor, and the elements a
   solution element sits in. A relationship's ends must be in the bundle or already in the project;
   if one isn't, the whole answer is refused with its name, and nothing changes.
2. **Matches by name.** An entity whose name the project already has (of the same type) is linked,
   not copied, and its gaps are filled. Filling only adds: a blank description, an actor's kind when
   nobody has set one, the actors, goals and stories it lacks (not for an item that only comes along,
   see 3), goal relations between goals the project has, the domain's steps for a scenario that has
   none, and the domain entity's tags.
   Nothing is overwritten, reordered or removed, and a use case's primary actor never changes.
   A use case gets the domain's scenarios it lacks as other scenarios, and keeps its own and its main
   one. Two goals that have a relation, from the one to the other, keep it, whatever type the domain
   gives it. (#720)
   An item that was renamed in the project is no longer matched, and arrives again under the domain's
   name: a use case whose scenario was renamed then has both.
   A scenario that already has other steps keeps them (other means a different name, role or
   named actor, or a different order). Instead the project gets an issue on that scenario: "The
   <domain> domain's version N has different steps for this scenario.", with the answers **Use
   version N's steps** and **Keep this scenario's steps**. It is raised once per scenario and
   domain version. Using the domain's steps gives the scenario the domain's steps in order, with
   their roles; steps that drop out stay in the project. (#581)
   A solution element is matched by its name inside the element it sits in, so moving one in the
   project means it is no longer matched. A stakeholder is matched by name among those without an
   account. A relationship has no name, and a project has one per direction, so it is matched by its two
   ends: one that goes the same way is the match whatever its text says, and it keeps that text. Their
   gaps are a blank description or technology, and use cases the relationship doesn't list. (#645)
3. **Links both ways.** An item that the option adds reaches the items that list it in the domain,
   whichever came first. A goal is added to each stakeholder, actor, story and use case that the project
   has and that lists it, whether that came with this answer, with an earlier one or with the base set.
   Actors, stories and a story's scenarios work the same way. What the project doesn't have yet is linked
   when it arrives. An item that only comes along, such as a use case's primary actor, and that the
   project had already, gets no links of its own from this. So an actor you made by hand gets its goals
   when you choose the answer that adds it, or with the domain's next version. A scenario is left off a story or a use case
   that was there before when you have no `Edit` on stories or on use cases, and nothing tells you
   so. (#720)
4. **Keeps tags.** A goal tagged `constraint` in the domain is tagged `constraint` in the project.
5. **Records the source.** Each entity it creates records the domain as its source (provenance
   system `requel-domain`, the domain's key, and the fragment `<version>/<option id or place>`).
   A linked entity records none: it was the project's.
6. **Raises the option's follow-on questions** as new issues.

Choosing the same option again adds no item that the project still has. It fills gaps and makes the links
that are missing, also one that somebody took out of an item the option adds (#720). Choosing an option
needs `Edit` on each kind of entity it adds, as well as on annotations, and without it nothing changes.

### In writing

An open-text question has one position for the answer, and the Ignore position. It is answered in the
project's Open Issues, where the question opens to a box for it (#647), or with the `ResolveIssue`
command's `answer` (at most 4000 characters). The answer becomes the position's text, and the issue is
resolved with it.

When the question's answer fills a stakeholder's name, **Save answer & add stakeholder** also adds that
stakeholder, and **Save answer only** doesn't. If the project already has a stakeholder without an account of that
name, it is shown and linked instead, so there is never a second. In the command that is `answerItem`:
`ADD`, `LINK`, or nothing. Adding or linking needs `Edit` on stakeholders as well as on annotations; without
it only the answer can be saved. It all happens or none of it does: if the stakeholder can't be added, the question
stays open.

The question is raised once per project, known by the domain's key and the question's `id`. It keeps the
words and the use it had in the version it was raised from, so it can still be answered after a later
version changes or drops it. A project's export has the answer and the key of the stakeholder it named.

### After a new version

If a later version of the domain has been loaded since the question was raised, the option is
taken from the loaded version: by its `id`, or, for an option without one, by its place in the
file, provided the question's and the option's text are unchanged. Otherwise choosing it is
refused, with a message naming both versions.

## Adding a domain to a project

`AddDomain` (**Domain** as the wizard's starting point, **Add a domain** in the overview's Project tools, or
`requel add-domain --project-name ... --domain-key ...` with the CLI) adds a loaded domain to a project:

1. **Copies the base set** (the entities in no option's bundle), matching by name and filling gaps
   as choosing an option does. Each entity it creates records the domain as its source, with the
   fragment `<version>/base`.
2. **Raises the domain's first questions** as issues on the project (see "Answering a question").
   They are listed in the project's open issues and under **Annotations** on the overview,
   where each answer's **Choose** applies it.
3. **Records the domain on the project**, with its name and version. **Project Domains** lists it.

In the app you preview the domain first, and what you add is the version you previewed. The command
takes that as an optional `expectedVersion`: if the server has another version by then, it answers 409
(`DOMAIN_VERSION_CHANGED`) and the project stays as it was. Without it, the loaded version is added.

Adding the version the project has changes nothing (`UNCHANGED`). When a later version is
loaded, adding it again applies that version (`UPDATED`): its base set is copied, any new first
questions are raised, and the recorded version moves. Every scenario the project has with the name
of one of the domain's is checked too, since the answers the project chose aren't copied again:
one whose steps changed gets the "different steps" issue above. That is how a project on the Web
Application domain's version 1 gets version 2's steps with actor roles. In the same way, every actor
the project has with the name of one of the domain's gets the domain's kind if nobody has set one, so
version 4 makes an existing Payment Provider a system (#611). And what the project has is linked as the
later version links it, answers' items included: a goal to the stakeholder that now lists it, a scenario
to its use case. That adds no item (#720).

- **A link you took out comes back** if the later version still has it. Nothing records that it was taken
  out.
- **A link you have no `Edit` for is left out,** and the result doesn't say so. Adding the same version
  again doesn't make it. The domain's next version does, or choosing the answer again, when somebody who
  may make the link does it.

Adding a domain needs `Edit` on annotations and on each kind of entity the base set adds.

The project's domains are part of its XML export (`<appliedDomains>`). A project imported into a
server that doesn't have one of its domains keeps the record and shows the domain as not loaded;
its questions with options can be answered once an administrator loads the domain.

### Hiding a domain

A system administrator can hide a domain (`HideDomain`, or **Hide** on the Domains page). A hidden
domain isn't listed for other users or offered in the wizard or under **Add a domain**, and `AddDomain`
refuses it. Projects that have it, and their questions, keep working, and it can still be read by
its key. Loading a later version keeps it hidden. **Show** offers it again.

## Editing a domain in the app

A system administrator opens a domain and chooses **Edit domain** (#646). What is edited is a draft,
kept on the server from the first save. There is one per domain, and the administrators share it. The
published version stays in use, and nobody else sees the draft.

- **Details** holds the name and description. The key can't change.
- **Starter items** are the base set: what every project gets.
- **Questions** holds the question tree. A question is **Yes / No**, which is a question with exactly
  the two options "Yes" and "No", **Multiple choice**, or **Open text** (#647), whose answer is saved
  as context or fills a field. Each answer to choose from has its own items and follow-up questions. An
  item belongs to the starter items until an answer adds it. When the last answer that adds it lets it
  go, the editor asks whether to delete it or make it a starter item.

**Save draft** takes an unfinished draft. **Preview** shows it as **Add a domain** would, and **Review &
publish** lists what changed and what has to be fixed first, by the same checks as `requel domain
validate`. Publishing loads the draft as the next version, as an uploaded file is loaded, and removes it.
What the editor doesn't show, such as a use case's other actors, is kept as it was.

Two things stop one person's work from overwriting another's:

- **Another administrator saved the draft first.** The save is refused (409, `STALE_VERSION`), and the
  editor offers their draft or yours.
- **A newer version was loaded since the draft was started,** with the CLI, say. Publishing is refused
  (409, `DOMAIN_DRAFT_OUTDATED`) until you start again from that version or say to keep the draft.

If a project still has an open question with an answer the draft removes or rewords, the review names the
answer and asks what to do with it. Publishing is refused (409, `DOMAIN_DRAFT_UNDECIDED`) until each has a
choice:

- **Reworded, and it means the same:** the open questions take the new version's items for it.
- **Reworded, and it is a different answer now:** it gets a new `id`, so an open question can't
  apply it by mistake.
- **Removed:** the open questions can't use it any more, and choosing it there is refused, with both versions named.

An open-text question needs no choice: a project that was asked it can still answer it.

The draft commands (`SaveDomainDraft`, `RebaseDomainDraft`, `DiscardDomainDraft`, `PublishDomainDraft`)
are the app's own. The gateway doesn't offer them to the CLI or MCP clients: those load a whole file with
`LoadDomain`.

## Loading

- **Bundled:** every `domains/*.xml` on the server's classpath loads at startup, in file-name order.
  A file that fails is logged and skipped; startup goes on. Requel ships two, in
  `modules/requel-app/src/main/resources/domains/`:
  - **Web Application** (`web-application`), a starter for a website or web app. Its base set is three
    quality goals (secure and trustworthy, fast and reliable, easy to run and keep current) and what
    every site needs; nine questions cover who builds it, hosting, sign-in, payments, traffic, content,
    privacy, accessibility and search engines.
  - **Gated Content Site** (`gated-content-site`), for a site where some content needs an account (#724).
    Its base set is the two sides of the gate, the visitor who wants to judge the content first and the
    people who want sign-ups and protected content; five questions cover how much is open, content for
    one group only, content that is sold, search engines and shared links. It goes beside Web
    Application: what both name, such as Registered User, a project gets once.
- **Uploaded:** a system administrator loads a file with `requel domain load FILE`, or the
  `LoadDomain` command (REST `POST /api/commands/LoadDomain` with `content` or `contentBase64`, or
  a multipart file; the gateway and MCP take the same input). An invalid file is refused with every
  problem, and nothing is stored.
- **Versions:** the same key at the same version changes nothing (`UNCHANGED`); a higher version
  replaces the loaded one (`REPLACED`); a lower one changes nothing (`OLDER`).

Anyone signed in can list and read domains: Domains in the sidebar, `GET /api/domains` and
`/api/domains/{key}`, `requel domains` and `requel domain show KEY`, and the MCP tools
`listDomains` and `getDomain`. For a use case they list its scenarios, the main one first (#720). No
project read or command returns a domain or its entities.
