# #724 Domain: Gated Content Site: plan

- **Issue:** https://github.com/rreganjr/Requel/issues/724
- **Branch:** `724-gated-content-domain`, from `release/2.4`, which has #720 and #705
- **Epic:** #719. #725 comes after this and shares its names (see "Names for #725").
- **This ticket stops at an open PR.** Ron reads the content first. That is the next section.

## The content, for Ron to read

The file is `modules/requel-app/src/main/resources/domains/gated-content-site.xml`. Every owner below is a
stakeholder. **Bold** goals are constraints.

### What every project gets

| | Names | Owner |
|---|---|---|
| Goals | **Gated content stays gated** | Product Owner, Content Owner |
| | Visitors become registered users. The gate says what signing up gives. Signing in leads to what was asked for. | Product Owner |
| | Visitors can judge the content before signing up. New visitors land on content they can see. A gated page is never a dead end. | Marketing |
| | Every gated item has a teaser | Content Owner |
| Actors | Anonymous Visitor, Registered User | |
| Stakeholders | Product Owner, Marketing, Content Owner | |
| Stories | A visitor signs up after seeing enough. The first click hits a wall (failure). Gated content gets out by a side door (failure). | |
| Use cases | Look at what the site offers. Open a gated item, with four scenarios: sign up, sign in, turn away, and a registered user who is signed in already. | |
| Terms | Gate, Gated Content, Gated Item, Teaser | |

"Gated content stays gated" conflicts with "Visitors can judge the content before signing up". The questions
settle how.

### 1. How much can a visitor see without signing in? (High)

| Answer | What it adds | Owner |
|---|---|---|
| A teaser of every item, and nothing in full | **No item opens in full without an account** | Product Owner |
| Some items in full; the rest are gated | Some content is open to everyone. Every item is marked open or gated. | Product Owner |
| | The open content shows the range of the gated content | Marketing |
| | Actor Content Editor, use case "Set which content is open", term Open Content | |
| A set number of gated items in full, then the gate | A visitor can open a set number of gated items. A visitor is told how many free items are left. | Product Owner |
| | Use case "Open a free gated item" | |

### 2. Is any content only for people who qualify, such as members, students or staff? (High)

| Answer | What it adds | Owner |
|---|---|---|
| Yes | **Restricted content reaches only people who qualify**. The site says who restricted content is for. | Content Owner |
| | Use case "Ask for access to restricted content", with two scenarios: accepted, refused. Term Restricted Content. Asks 2a. | |
| No | Nothing | |

### 2a. How does the site know that a user qualifies? (Medium)

| Answer | What it adds | Owner |
|---|---|---|
| The user says so | A user states that they qualify | Content Owner |
| The site checks proof, such as a membership number | The site checks that a user qualifies | Content Owner |
| A person reviews each request | A person reviews each request to qualify | Content Owner |
| | Actor Site Administrator, use case "Review a request for access" | |

### 3. Is any gated content sold? (Medium)

| Answer | What it adds | Owner |
|---|---|---|
| Yes | **Paid content is for paying users**. The gate shows the price. | Product Owner |
| | Use case "Buy a gated item" | |
| No | Nothing | |

### 4. What does the site let a search engine read? (Medium)

| Answer | What it adds | Owner |
|---|---|---|
| What an anonymous visitor sees, and no more | **Search engines see what an anonymous visitor sees** | Content Owner |
| | Found through search engines | Marketing |
| | Actor Search Engine (a system), use case "Read the site's pages for a search index" | |
| Gated content too, so that it can be found | **A visitor from a search engine gets no special access** | Product Owner |
| | Found through search engines. Gated content can be found through search, which conflicts with four constraints (below). | Marketing |
| | Actor Search Engine, use case "Read gated items for a search index" | |
| Nothing; the site is not meant to be found through search | Kept out of search engines | Product Owner |

### 5. What does a shared link to a gated item open? (Low)

| Answer | What it adds | Owner |
|---|---|---|
| Only what any other visitor sees | **A shared link gives no special access** | Content Owner |
| The whole item, as a gift from the user who shares it | A registered user can give an item away, which conflicts with four constraints (below) | Marketing |
| | Use case "Give a gated item away" | |

### Goals that conflict

A project that has both goals of a row shows the conflict in its goal graph.

| Goal | Conflicts with |
|---|---|
| **Gated content stays gated** | Visitors can judge the content before signing up |
| A registered user can give an item away | **Gated content stays gated**, **No item opens in full without an account**, **Restricted content reaches only people who qualify**, **Paid content is for paying users** |
| Gated content can be found through search | **Gated content stays gated**, **No item opens in full without an account**, **Restricted content reaches only people who qualify**, **Paid content is for paying users** |

### What changed from the draft, and why

| In the draft | Now | Why |
|---|---|---|
| The question "Does a signed-in user see content chosen for them?", with its goal and its constraint | Dropped | Too specific for a general starter, and #725's subject: a project with both domains would be asked twice. |
| The goal "A refusal is never a dead end" | Replaced by "The site says who restricted content is for" | Too specific for a general starter. |
| The examples of who qualifies, and of the proof | Members, students or staff; a membership number | General examples. |
| The answer "Everything; an account adds features, not access", with its goal | Dropped | It contradicts the base set: a project got "All content is open" beside the constraint "Gated content stays gated". A site like that needs Web Application and not this domain. |
| The question "Can a signed-in user share a link to a gated item?", Yes or No | The question 5 above | A link can always be copied, so "No" asked for nothing, and "Yes" added what the base set says already. The choice is whether the link opens the item. |
| "Every gated item has a teaser", in three answers | In the base set | Every answer that is left added it. |
| The answer "A teaser of every item", with the use case "Preview a gated item" | The constraint "No item opens in full without an account". No use case | "Look at what the site offers" has the same steps, and a teaser is there with every answer. The answer needed the rule it stands for. |
| "Gated content stays gated": nothing beyond the teaser | No more than the site has chosen to show | A set number of free items broke the draft's rule. |
| No use case for a free item, a sale, a review of a request, or a search engine that reads gated items | "Open a free gated item", "Buy a gated item", "Review a request for access", "Read gated items for a search index" | Each of these answers gives somebody work that no use case said. The Search Engine was in the project and nothing used it. |
| The gate opens the item after a sign-up or a sign-in | It goes on to the item | An item can still need a payment or an accepted request. |
| Nothing for a user who is signed in already | The scenario "Open a gated item while signed in" | It is the everyday case. |
| "A gated page is never a dead end" leads on to content the visitor can open | Leads on to other content | With teasers only, there is none that they can open. |
| "Ask for access to restricted content" had no way to be refused | A second scenario, "Ask for access and be refused" | The constraint is about the ones who don't qualify. |
| "Someone", "may", "might", "could" | The actor's name, "can" | Requel's wording check. |
| Two terms used and not defined | Gated Item, Restricted Content | The same. |
| "Register" | "Sign up" | Web Application's word. See the next section. |

### What the domain doesn't ask

For Ron to say whether a later version should. None is needed by the acceptance criteria.

- **What does signing up ask for?** An email address only, or details about the person? It is the other half of
  the bargain at the gate.
- **What happens to access when an account or a membership ends?**
- **Is paying for one item or for a period?** Web Application asks about recurring payments.

## Names against Web Application

| | Decision |
|---|---|
| Registered User, Content Editor, Site Administrator; "Found through search engines", "Kept out of search engines" | One each. The names, texts and kinds are Web Application's, word for word, so it doesn't matter which domain is added first. A test compares the two files. |
| Visitor and Anonymous Visitor | Both stay. They are not the same: a Visitor is anyone who uses the site, signed in or not, and the gate is about those who aren't. Anonymous Visitor's text now says so: "A visitor who has not signed in." |
| "Sign up" and "Register at the gate" | One word, Web Application's: sign up. Its use case "Sign up" says how an account is made. Here "Open a gated item" has the scenario "Sign up at the gate and go on to the item", which only says what the gate adds: the visitor lands on the item. The steps no longer create the account. |
| Both domains ask about search engines | Stays. A project with both answers two questions, and can answer them differently: then it has both goals. A conflict between the two goals was tried and taken out. Requel makes a relation from the file of the domain that is answered, so it only appeared when this domain's question came last. Links between domains are a later phase of #719. |
| Web Application's "Check out" and "Buy a gated item" | Both stay. A project with both domains can have two use cases for paying: for an order, and for a gated item. It can also answer "Does the site take payments?" and "Is any gated content sold?" differently. The same later phase. |
| Web Application's "Do people sign in?", answered "No, everything is public" | It contradicts this whole domain, and nothing says so. The same later phase. |

## Names for #725

Content Recommendations should use these where it means the same thing:

- **Actors:** Registered User (the one who gets recommendations), Anonymous Visitor (one with no history),
  Content Editor (who features an item). Site Administrator and Search Engine if it needs them.
- **Stakeholders:** Product Owner, Content Owner, Marketing. It adds its own for privacy.
- **Goals:** "Restricted content reaches only people who qualify" and "Paid content is for paying users", for
  what is never recommended. "Gated content stays gated", for what a recommendation shows a visitor.
- **Terms:** Gated Item, Restricted Content, Teaser.
- **Left to #725:** "Signed-in users see content chosen for them", and what a visitor who isn't signed in is
  recommended.

## What the code did (the review)

Read at 7e8af304.

- `BundledDomainInitializer` loads every `domains/*.xml` at startup. A file whose key and version are loaded
  already changes nothing. So a server that has the draft loaded as version 1 would never take a shipped
  version 1 (see "Decided without Ron", 1).
- #720's fixes are in: an answer's goal reaches the stakeholder that was there first, and a use case brings all
  its scenarios. So owners and the four scenarios of "Open a gated item" can be written in the file.
- The draft was put through the checks on six paths through its answers, with a scratch test:
  - **One issue from the step checks:** the scenario "Show that a user qualifies for restricted content" has the
    subject "a user", which is no actor.
  - **Five of its six constraints had no owner.**
  - The Search Engine or the Registered User was used by nothing on some paths, and its three stories were in
    no use case.
  - **71 findings in all,** 70 of them on the wording.
- The issue counts 7 questions in the draft. This has 6: five, and one that an answer raises. The seventh is the
  one left to #725 ("Decided without Ron", 4). Decision 5 takes out an answer, not a question.

## Scope

- `modules/requel-app/src/main/resources/domains/gated-content-site.xml`: the domain, version 2.
- `GatedContentSiteDomainIT`: the test below.
- `doc/guides/DOMAINS.md`, "Loading".

No change to code, the schema, a command, an endpoint, the database or a permission. The draft in
`doc/work/2.4/` stays as it is.

## Steps

1. This plan.
2. The domain file, run through the checks on every answer until only what is listed under "Wording" is left.
3. The test.
4. The guide.
5. The gates.

## Test plan

`GatedContentSiteDomainIT`, on H2, with the bundled file:

- The file passes the checker, and is loaded at startup.
- A new project gets the base set and the five questions.
- Five ways through the questions choose every answer between them. On each, the step checks find nothing, each
  goal has a stakeholder as owner, and the constraints and use cases are the ones in the tables above. The
  traceability page lists no gap, apart from "Kept out of search engines", which no use case realizes.
- The step checks did run: a check that is skipped fails the test, and a scenario whose subject is no actor is
  found.
- Goals that contradict each other conflict, on each way and whichever question is answered first. Every
  combination of answers would be 144 projects, so the fifth way has every pair in "Goals that conflict".
- "Open a gated item" has its scenarios.
- With Web Application on the same project, in both orders: one Registered User and one "Found through search
  engines". The names that both files have are the intended ones, and mean the same in both.

## Out of scope

- Web Application's own text. It says "Someone" in the shared actors. A change there is a new version of it.
- Solution elements and relationships, as the epic says.
- Links between domains.
- The user guide (`website/guide/`): a line for its ticket is in the PR text.

## Risks

- **Every new project is offered this domain** beside Web Application. Its wording is what people see.
- **The names are matched by text.** A later version of either domain that renames a shared item gives a
  project two. The test that compares the files fails then.
- **Two domains can be answered differently on the same point,** such as search engines, payment or whether
  people sign in at all. Nothing in Requel compares them yet.

## Wording: what is left and why

Requel's own checks (vague words, terms with no definition, long sentences, spelling) and the two step checks
were run on every text of projects that choose every answer between them. They ran in a test, on MySQL with the
dictionary that the app loads. On H2 with the dictionary that the tests load they found less: "someone" passed.
The draft had 71 findings. This has **12** in the last MySQL run, on the final file, and none from the step checks
(**Verified**).

The check for vague words doesn't find the same ones each time. Between two MySQL runs, with no change to the
checks or to these texts, "form" went, "message" came, and "content" and "group" were found in other places. The
cause was not looked into. So read the counts as give or take a few.

| What is left | Why |
|---|---|
| "Someone", in the texts of Registered User, Content Editor and Site Administrator | These are Web Application's texts, word for word, so the two domains agree. Requel keeps the text of the one that came first. |
| A long sentence, in "Found through search engines" | The same. |
| "Group" is vague, for restricted content: in a step, and in some runs in the term | It is the right word. The term says which groups it means: members, students or staff. |
| "Person" is vague, in "A person reviews each request to qualify" | That a person does it, and not the site, is the point of the answer. The text names the Site Administrator. |
| "Content" is vague, in four places such as "Gated content can be found through search". "Message" is, in "New visitors land on content they can see". In an earlier run "form" was, in the story of a sign-up form | The words are used in their plain sense, and "content" is what the domain is about. |
| "Engine" as a term with no definition, in Search Engine | The check reads a part of the actor's name as a name of its own. |

## Acceptance criteria

| Criterion | How it is met | Test | Mark |
|---|---|---|---|
| The domain loads at startup and passes `requel domain validate` | The file is in `domains/`, which the server loads at startup | `GatedContentSiteDomainIT.theBundledFileIsValidAndLoadedAtStartup`, and the command on the file | **Verified** |
| A project that adds it and answers every question has no issue from the step checks, and no goal tagged `constraint` without an owner | Each step says who does it, and each scenario's name is a command. Each goal is on a stakeholder in the file. | `aProjectThatAnswersEveryQuestionHasNothingLeftToFix`, on five ways through the questions. `thePathsChooseEveryAnswer` checks that they leave no answer out, and `theStepChecksFindAScenarioTheyShould` that the checks run. | **Verified** |
| A project with Web Application and this domain has one Registered User and one "Found through search engines" | Both files have the same names and texts | `aProjectWithBothDomainsHasOneOfEach`, in both orders. `whatBothDomainsNameIsTheSameInBoth` compares the files. | **Verified** |
| The content was reviewed in the ticket's plan, question by question | The first section of this plan | None | **Open** until Ron has read it |

The five ways are not every combination of answers. An answer adds the same items whatever the others are.

## What was checked

| Check | Result |
|---|---|
| `GatedContentSiteDomainIT` | **Verified:** 15 tests passed |
| The other domain tests (Web Application, adding, loading, drafts, answers, links, the API) | **Verified:** 129 tests passed, those of the links on MySQL too |
| The same test without the dictionary | **Verified:** 8 of the 15 fail, and name each check that was skipped |
| The same test on MySQL 8.4 | **Verified** in a scratch subclass that is not in the change: 15 tests passed, and no check was skipped. An earlier run there, of 11 tests, proved less than it seemed to: the dictionary wasn't loaded, and all 57 analyses by the step check were skipped. |
| `mvn clean verify`, the full gate on the final files | **Verified**: 3,980 tests, no failures, 30 skipped |
| The file against `doc/samples/domain.xsd`, and `requel domain validate` | **Verified:** valid (gated-content-site v2) |
| Coverage of changed backend lines | Not measured: no Java main code changes |
| Playwright and the Angular gates | Not run: nothing under `requel-angular/` changes. CI runs the full suite. |
| The Domains page and the New project wizard list the domain | **Traced:** the test reads it from `DomainQueryService.listDomains()`, `GET /api/domains` returns that list, and `domain-list.ts` and `new-project.ts` show all of it |

The change was reviewed before the commit by a sub-agent that didn't write it: 6 Medium and 4 Low findings, no
High. Nine are fixed, and one wording is kept ("Decided without Ron", 9). What came of each is in the PR text.
The same reviewer looked again at the committed change: ready, with six Low findings. All six are fixed.

## Decided without Ron

| # | Question | Choice | Why | If Ron chooses otherwise |
|---|---|---|---|---|
| 1 | Which version does the shipped file have? | 2. The draft is version 1. | The draft is public, so a server can have it. That server would keep it, because the same version changes nothing. | Version 1 works on every server that never had the draft. Change the number, and the two lines of the test that check it. |
| 2 | "Sign up" or "register"? | Sign up, everywhere. "Registered" only in Registered User. | Web Application's use case is "Sign up". Two words for one thing read as two things. | Change the words here. Changing them in Web Application is a new version of it. |
| 3 | One actor or two for the visitor? | Two: Visitor and Anonymous Visitor | The gate is about the ones who have not signed in. Web Application's Visitor is both. | Use "Visitor" here. Then a project with both has one, and its text is Web Application's "Someone who uses the site." |
| 4 | Keep the question about content chosen for a signed-in user? | No, leave it to #725 | It is #725's subject, and it is too specific for a general starter. | Add the question back. Its goal needs a stakeholder. |
| 5 | Keep the answer "Everything; an account adds features, not access"? | No | It contradicts the constraint in the base set. | Move "Gated content stays gated", the gate and "Open a gated item" out of the base set and into the other three answers. |
| 6 | What does the question about shared links ask? | What the link opens: what any other visitor sees, or the whole item as a gift | The draft's "No" asked for nothing, and its "Yes" repeated the base set. | Drop the question. The base set already says that a shared link shows no more than the site has chosen to. |
| 7 | Add use cases the draft didn't have? | Five small ones: open a free item, buy an item, review a request, give an item away, read gated items for a search index | Each answer gives somebody work. Without them nobody ever paid, and an actor was in the project with nothing to do. | Delete a use case with its scenario. The goal it realizes then shows as a gap. |
| 8 | Who owns the constraints? | Product Owner: access, payment, the gate. Content Owner: the content's own rules. Marketing has no constraint. | The issue asks for owners. Two roles that want opposite things make the conflict visible. | Move the goal's line to another stakeholder in the file. |
| 9 | "Someone" in the texts of Registered User, Content Editor and Site Administrator? | Keep it | They are Web Application's texts, word for word. With other words here, a project would have the one or the other, by which domain came first. Requel's wording check reports the word on all three. | Change both files. That is version 5 of Web Application. |
| 10 | Does a search engine that reads gated items in full break the constraints on accounts, restricted content and paid content? | Yes, so the goals conflict | Those three open an item only to a user, and a search engine is none. It is the same contradiction as the gift's. | Delete the three relations. |
| 11 | Which items does a visitor's free count cover? | The site decides | Else the count would open restricted and paid items too. | Say that it covers every item, and add the two conflicts. |
| 12 | Where does a visitor see the price of an item that is sold? | At the gate: the step that shows the gate says "any price" | The goal "The gate shows the price" wants it there before the site asks for an account, and only "Buy a gated item" showed it, to a user who has one. "Any" because the step is there when nothing is sold too. | Take the two words out, and let the goal say that the price shows before the user pays. |
