# Domains: the file format

A **domain** is a starter for a kind of project, such as a web shop: the goals, actors, stories,
use cases and glossary terms most projects of that kind need, and questions whose answers each add
more of them. Domains are written as XML files and loaded into Requel; in the app they are
browse-only (Domains, in the sidebar). This guide is enough to write one, by hand or with an AI,
without reading the code.

The schema is [`doc/samples/domain.xsd`](../samples/domain.xsd), published at
`https://rreganjr.github.io/Requel/integration/2.1/domain.xsd`. It includes `project.xsd` and
reuses its entity elements unchanged, so a domain's goals and use cases are written exactly as in
a project export.

## Summary

1. Write the file: a `<domain>` with a key and a version, the entities, then the questions.
2. Check it: `requel domain validate my-domain.xml` (offline; no server or login).
3. Load it: a system administrator runs `requel domain load my-domain.xml`, or puts it in
   `domains/` on the server's classpath to load at startup.
4. To change it, raise its version and load it again: the new version replaces the old.

## The parts of a domain

- **The base set:** the entities no answer adds. Every project the domain is applied to gets them.
- **Questions:** each becomes an issue in the project (#515), with a severity.
- **Options:** the answers to a question. Each lists the entities it **adds** (its bundle) and the
  follow-on questions it raises. An entity can be in more than one option's bundle.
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
| `<goal>` | A goal. Tag it `constraint` to make it a constraint. |
| `<actor>` | An actor. |
| `<story>` | `storyType="Success"` or `"Exception"`. `<actors><actorRef>ID</actorRef></actors>` lists its actors (before `<name>`). |
| `<step>` | A step, in `<scenarios>`, with `scenarioType="Primary"` (or `PreCondition`, `Optional`, `Alternative`, `Exception`). It is only used through a scenario. |
| `<scenario>` | A scenario: `<name>`, then `<steps>` with a `<stepRef>ID</stepRef>` per step, in order. |
| `<usecase>` | A use case: `<text>`, `<name>`, then `<primaryActorRef>ID</primaryActorRef>` (required) and `<scenarioRef>ID</scenarioRef>`. |

A `createdBy`, `key` or review attribute on an entity is ignored: a domain's entities get their own
keys and start as drafts.

### `<tags>`

`<tagAssignment entityType="Goal" entityRef="ID" token="constraint"/>` tags an entity.
`entityType` is `Goal`, `Actor`, `Story`, `UseCase` or `Scenario`; `token` is a tag such as
`constraint` or `category:value`.

### `<question>`

| Part | Meaning |
|---|---|
| `severity` attribute | `LOW`, `MEDIUM` or `HIGH`: the severity of the issue it becomes. |
| `<text>` | The question. |
| `<option>` (one or more) | The answers. |

### `<option>`

| Part | Meaning |
|---|---|
| `<text>` | The answer. |
| `<adds>` (optional) | A `<ref id="ID"/>` for each entity the answer adds: a goal, actor, story, use case, scenario or term. Not a step: add its scenario, which brings its steps. |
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
        <actor id="a-provider" revision="1">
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
            <option>
                <text>A payment provider</text>
                <adds>
                    <ref id="g-no-card-data"/>
                    <ref id="a-provider"/>
                </adds>
                <question severity="MEDIUM">
                    <text>Does the payment provider host the checkout page?</text>
                    <option>
                        <text>Yes, the provider's hosted page</text>
                    </option>
                    <option>
                        <text>No, the provider's fields in our page</text>
                        <adds>
                            <ref id="g-pci"/>
                        </adds>
                    </option>
                </question>
            </option>
            <option>
                <text>The shop itself</text>
                <adds>
                    <ref id="g-pci"/>
                </adds>
            </option>
        </question>
        <question severity="MEDIUM">
            <text>Do customers need accounts?</text>
            <option>
                <text>No, guest checkout only</text>
            </option>
            <option>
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
| A ref to an id the file doesn't have | `the option "…" adds 'ID', which no goal, actor, story, use case, scenario or glossary term in the file has` (at the ref) |
| A ref to a step | `the option "…" adds the step 'ID'; add its scenario instead` |
| A use case with no primary actor | `the use case 'ID' has no primaryActorRef` |
| A question with no options | `the question "…" has no options` |
| A follow-on cycle | `the question "…" is raised again further down its own branch (first asked on line N)`: a question whose text an enclosing question on the same branch already asks. An interactive Q&A would ask it forever. The same question on another branch is fine. |

Loading checks two more things, which depend on what the server has: another domain can't have the
same name, and a version at or below the loaded one changes nothing.

## Loading

- **Bundled:** every `domains/*.xml` on the server's classpath loads at startup, in file-name order.
  A file that fails is logged and skipped; startup goes on.
- **Uploaded:** a system administrator loads a file with `requel domain load FILE`, or the
  `LoadDomain` command (REST `POST /api/commands/LoadDomain` with `content` or `contentBase64`, or
  a multipart file; the gateway and MCP take the same input). An invalid file is refused with every
  problem, and nothing is stored.
- **Versions:** the same key at the same version changes nothing (`UNCHANGED`); a higher version
  replaces the loaded one (`REPLACED`); a lower one changes nothing (`OLDER`).

Anyone signed in can list and read domains: Domains in the sidebar, `GET /api/domains` and
`/api/domains/{key}`, `requel domains` and `requel domain show KEY`, and the MCP tools
`listDomains` and `getDomain`. No project read or command returns a domain or its entities.
