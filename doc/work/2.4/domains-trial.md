# Domains trial: a draft domain, used on a real document

Written on January 1, 2027, on Requel 2.3.0. It is the evidence behind the domains epic, #719 ([719-domains-epic.md](719-domains-epic.md)).

The document is a product requirements document from outside this project: twelve user stories with 59 acceptance criteria. Only counts from it are given here.

## Summary

- **A draft domain, Gated Content Site, loads and works.** In a new project it made 24 items and raised 6 questions. The file, `gated-content-site-domain.xml`, comes into the repository with #724.
- **With the domain in the project, the import matched the document to it.** It matched 4 goals and 3 actors to the domain's, from their names alone. A story that states a product rule, which had served no goal, now served the domain's constraint for that rule.
- **The domain's unanswered questions are the list of what the document leaves out.** The document answered four of seven. Three stayed open on the project.
- **Two things a domain file says are dropped when it is used,** with no warning: a use case's other scenarios, and a stakeholder's or an actor's link to a goal that an answer adds.
- **Two domains on one project combine by item name,** as documented. Both asked about search engines.
- **One domain covered about a sixth of the document.** The rest needs other domains.

## What was tried

Everything below was run through the MCP server.

### The domain alone

| Step | Result |
|---|---|
| `LoadDomain` | LOADED, version 1 |
| `AddDomain` to a new project | 24 created, 0 linked, 6 questions raised |
| The four answers the document supports | 7 goals became 14, 4 of them constraints. Search Engine was added as a system actor. 2 use cases became 4. |
| Questions left open | Two of the first six, and a follow-on raised by one of the answers |

Requel's wording checks then raised 42 issues on the domain's own text, all but one of them low: "someone" as a vague word 11 times, two phrases used as terms with no definition 11 times between them, and 9 long sentences. Putting a draft domain into a project is a cheap review of it.

### The document imported on top

The document was imported into the same project, with the extraction as it is in 2.3.0.

| | Into an empty project | Into the project with the domain |
|---|---|---|
| Goals | 3 | 13 candidates: 4 matched to the domain's goals, 9 new |
| Actors | 10, all of them people | 4 new. The rest were matched to two of the domain's actors, and the search engine is the domain's system actor. |
| Stories | 12 | 13, one of them a failure story |
| Use cases | 0 | 1 |
| The story that states a product rule | Serves no goal | Serves the domain's constraint for that rule |

The extraction said in a warning which goals it had matched, and that accepting them would replace the existing goals' texts.

After the 32 new candidates were applied, every one of the document's 12 stories served a goal, and 8 of them served a goal from the domain.

Read the comparison with care:

- It is one run each, and a model doesn't give the same answer twice.
- The first run was on 2.3.0-rc2, with the whole file. The second was on 2.3.0, with the body text.
- The four matched goals were left undecided. Accepting one would replace the domain's general wording with the document's, and #718 says the update fails.
- The failure story was left undecided, because a failure story can't be applied (#711).

### Dropped without a warning

| What the file says | What happened | Why |
|---|---|---|
| A use case has a main scenario and two others | All three scenarios are in the project. The two others are in no use case, and their steps read "Primary actor ...". | `DomainBundleCopier` sets a use case's primary scenario and never reads its other scenarios. |
| A stakeholder and an actor in the base set each list a goal that an answer adds | After the answer, the goal is in the project, and neither has it. | `DomainBundleCopier.links()` links a container to its goals for the items copied in that step, and skips a goal the project doesn't have yet. Nothing goes back to the container when the goal arrives. |

Both files pass the schema and `requel domain validate`. The second was tested with this domain:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<domain xmlns="http://www.rreganjr.com/requel" key="owner-link-test" version="1">
    <name>Owner link test</name>
    <goals>
        <goal id="g-base" revision="1"><text>A goal in the base set.</text><name>Base goal</name></goal>
        <goal id="g-answer" revision="1"><text>A goal that an answer adds.</text><name>Answer goal</name></goal>
    </goals>
    <actors>
        <actor id="a-base" revision="1">
            <text>An actor in the base set.</text>
            <goals><goalRef>g-base</goalRef><goalRef>g-answer</goalRef></goals>
            <name>Base Actor</name>
        </actor>
    </actors>
    <stakeholders>
        <nonuser-stakeholder id="st-base" revision="1">
            <goals><goalRef>g-base</goalRef><goalRef>g-answer</goalRef></goals>
            <name>Base Owner</name>
            <text>A stakeholder in the base set.</text>
        </nonuser-stakeholder>
    </stakeholders>
    <questions>
        <question id="q-add" severity="LOW">
            <text>Add the answer goal?</text>
            <option id="o-add-yes"><text>Yes</text><adds><ref id="g-answer"/></adds></option>
            <option id="o-add-no"><text>No</text></option>
        </question>
    </questions>
</domain>
```

After `AddDomain` and the answer "Yes", the project has both goals, and Base Owner and Base Actor each have only "Base goal".

### Two domains on one project

- Gated Content Site first, then Web Application: 24 and 15 items, and 15 questions.
- Answering Web Application's "Do people sign in?" linked its use cases to the Registered User that Gated Content Site had made. The project has one Registered User.
- Answering both domains' questions about search engines left one "Found through search engines". Both had to be answered.
- Visitor and Anonymous Visitor are two actors, and "Sign up" and "Register at the gate" describe the same thing twice.

## What the domain holds

| | In all | In the base set |
|---|---|---|
| Goals | 29 (6 constraints, 24 relations) | 7 |
| Actors | 4 | 2 |
| Stakeholders | 3 | 3 |
| Stories | 3 | 3 |
| Use cases | 6, with 8 scenarios and 24 steps | 2 |
| Glossary terms | 4 | 3 |
| Questions | 7 (6 asked first, 1 follow-on), 18 answers | |

The base set is the two sides of the gate:

- **Anonymous Visitor** wants to judge the quality and variety of the content before registering.
- **Product Owner** and **Content Owner** want gated content to stay gated. **Product Owner** wants registrations. **Marketing** wants new visitors to land on something they can see.
- "Gated content stays gated" conflicts with "Visitors can judge the content before registering". The first question settles how: teasers only, some items open, a metered number, or everything open.

One goal in it came from the document: "A refusal is never a dead end".

## What the format couldn't say

1. **The owner of a goal that an answer adds.** The file can say it, and the copier drops it (above).
2. **More than one answer.** A question takes one answer, so a choice that isn't exclusive became separate yes-or-no questions.
3. **That this domain builds on Web Application.** The only link is shared names. That works (above), and it breaks without notice if a name changes in either file.
4. **What kind of domain it is.** A domain has a key, a name and a description, and no category or tag of its own.

## A caution for a gap check

The document is about one feature of a product that already exists. Most of what it leaves unanswered, such as what the gate says, is outside its scope and not forgotten. A gap check has to let the author say "decided elsewhere", which the answer **This question doesn't apply to this project** already does.

## What was checked

- **Verified** (run through the MCP server on 2.3.0): everything under "What was tried". The counts come from `getProjectContent`, the import session and the apply result.
- **Verified** (offline): the domain file validates against `doc/samples/domain.xsd` with `xmllint`, and with `requel domain validate` from a 2.3.0-rc1 build of the CLI.
- **Traced** (read in the code): the two causes under "Dropped without a warning".
- **Not run:** accepting a matched goal, a second import run to see how much the result varies, and a rename in one domain to see the name link break.
