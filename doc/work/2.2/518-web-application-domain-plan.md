# #518 — Domains: starter domain "Web application"

https://github.com/rreganjr/Requel/issues/518

Branch `518-web-application-domain` from `release/2.2`, PR to `release/2.2`. Size 5 (re-estimated
from 3 at review). Fifth child
of the domains epic (#513), after #516.

## Summary

The first bundled domain: `domains/web-application.xml`, a starter for a website or web app. A
project that adds it gets a small base set and nine questions: team, hosting, accounts, payments,
traffic, content, privacy, accessibility and SEO. Each answer adds its goals (constraints tagged
`constraint`), and use cases with scenarios where the flow is clear. Some answers raise
follow-on questions. Little or no code: the loader (#514), checker (#517), option answering (#515)
and Add domain (#516) are in place. The work is the content, tests that the real file loads and
walks, and docs.

The content below is the review copy; the XML follows it word for word.

## Review decisions (2026-12-08)

- **All the questions are raised when the domain is added**, graded by severity: High for
  team, hosting, accounts and payments; Medium for traffic, content and privacy; Low for
  accessibility and SEO.
  Each can be answered with Ignore.
- **Privacy is a yes/no per rule.** One top-level "personal data?" question; Yes raises a yes/no
  follow-on for each of GDPR, US state laws and HIPAA, since one site can be under all three.
- **Content review:** three quality goals in the base set (*Secure and trustworthy*, *Fast and
  reliable*, *Easy to run and keep current*), refined by the concrete goals, including HTTPS with
  a valid TLS certificate and a page-load target in the base set. Two more questions: **Team**
  (who builds and looks after the site, with a technology-constraint follow-on), and **Traffic**.
  "No one technical" conflicts with the self-hosted servers goal. Nine questions in all, raised
  together. Re-estimated from 3 to 5: the content nearly doubled, and goal relations in a domain
  file are new ground (nothing has loaded or copied one yet).

## What the tree has

- `BundledDomainInitializer` loads every `classpath*:domains/*.xml` at startup, as the assistant
  user, in file-name order. A file in `modules/requel-app/src/main/resources/domains/` is bundled.
  It also loads in the integration tests, beside the test fixture `domains/fixture-domain.xml`.
- `DomainFileChecker` (#517) validates a file against `domain.xsd` plus the rules XSD can't check.
- Loading a later version of the same key replaces it; loading the same version is `UNCHANGED`.

## Locked decisions

- **File:** `modules/requel-app/src/main/resources/domains/web-application.xml`, key
  `web-application`, version 1, name "Web Application".
- **Registered User is not in the base set.** The ticket lists it with the core actors, but a site
  with no sign-in has no registered users, so the two sign-in answers add it.
- **Entity names are unique per type**, so a shared entity (Payment Provider, Check out, the data
  request use case) is defined once and listed in each answer that adds it.
- **Duplicate follow-ons.** "Recurring payments?" applies to both payment answers, and the
  technology question to both the agency and our own developers, so each appears under both,
  with its own option ids.
- **Goal relations** are written on the goal, as in a project file (`<goalRelations>` with
  `relationType` and `toGoal`). `Refines` goes from the concrete goal to its quality goal. The
  conflict is written on *Runs without technical staff*, to *Someone looks after the servers*.

## Content

### Base set

Three quality goals frame the rest. Each concrete goal below names the quality goal it
**refines** (a `Refines` goal relation), so a project's goal tree groups them under it.

| Type | Name | Text |
|---|---|---|
| Actor | Visitor | Someone who uses the site. |
| Actor | Site Administrator | Someone who manages the site's settings, pages and users. |
| Goal | Secure and trustworthy | Visitors can trust the site with what they share, and it resists common attacks. |
| Goal | Fast and reliable | Pages load quickly and the site stays up. |
| Goal | Easy to run and keep current | The people who own the site can keep it running and up to date. |
| Goal | Visitors find what they came for | A visitor can reach the page they need within a few clicks of the home page. |
| Goal | Works on phones and desktops | Every page works on a phone, a tablet and a desktop browser. |
| Goal (constraint) | Served over HTTPS with a valid TLS certificate | Every page is served over HTTPS, with a TLS certificate from a trusted authority that renews before it expires. Refines *Secure and trustworthy*. |
| Goal (constraint) | Pages load quickly | A page shows its main content within 2.5 seconds on a typical mobile connection. Refines *Fast and reliable*. |
| Term | Visitor | Someone who uses the site, signed in or not. |
| Term | Hosting | Where the site runs and who keeps it running. |
| Term | Domain Name | The address people type to reach the site, such as example.com. |

Refines, for the goals the answers add: **Secure and trustworthy** ← Servers stay patched,
Passwords stored as hashes, Two-factor sign-in, The site stores no passwords, Card data never
touches the site, Meet PCI DSS, Collect only what is needed, Meet GDPR, Meet US state privacy
laws, Protect health information as HIPAA requires. **Fast and reliable** ← Capacity covers peak
traffic, Handles traffic spikes, Static files come from a CDN, Backups can be restored. **Easy to
run and keep current** ← Runs without technical staff, The site can be handed over, Changes deploy
from source control, Pages can be changed and republished, Editors publish without a developer.

### 1. Team — High: "Who will build and look after the site?"

First, because it shapes the hosting answer.

- **No one technical** (`o-team-none`): *Runs without technical staff* (constraint: "Building and
  updating the site needs no programming or server work, as with a site builder or a fully
  managed service."). It **conflicts** with *Someone looks after the servers* (hosting, below),
  so a project that answers both shows the clash.
- **An agency or a freelancer** (`o-team-agency`): *The site can be handed over* ("The agency
  hands over the accounts, access and documentation someone else needs to take the site over.").
  Follow-on, Medium: the technology question below (`o-agency-tech-yes` / `o-agency-tech-no`).
- **Our own developers** (`o-team-own`): Follow-on, Medium: the technology question below
  (`o-own-tech-yes` / `o-own-tech-no`).
- Technology follow-on: "Must the site use particular technology, such as a language, framework
  or company standard?" Yes: *Uses the required technology* (constraint: "The site is built with
  the languages, frameworks and services the organization requires."; the project edits it to
  name them). No: nothing.

### 2. Hosting — High: "Where will the site run?"

- **On servers or a cloud account we run** (`o-host-self`): Goals: *Someone looks after the
  servers* ("Someone on the team keeps the servers running, patched and backed up."), *Backups
  can be restored* ("The site's data and files are backed up daily, and a restore is tested."),
  *Servers stay patched* (constraint: "Operating systems and server software get security updates
  within a month of release."). Follow-on, Medium: "Who runs the servers?"
  - **A cloud provider (AWS, Azure, Google Cloud)** (`o-host-cloud`): *Hosting stays within
    budget* ("Cloud costs are watched against a monthly budget, with an alert before it is
    reached.")
  - **Our own hardware** (`o-host-own`): *Capacity covers peak traffic* ("The servers handle the
    busiest expected day without slowing down.")
- **A site builder (Wix, GoDaddy, Squarespace)** (`o-host-builder`): *Stays within the site
  builder's features* (constraint: "The site uses what the site builder offers; anything else
  comes from its app market or an embedded service."). Follow-on, Medium: "Does the site need
  something the builder doesn't offer?"
  - **No** (`o-builder-enough`): nothing.
  - **Yes** (`o-builder-extend`): *Missing features come from add-ons* ("Each feature the builder
    lacks has a chosen add-on or embedded service, and its cost is known.")
- **A managed platform (Netlify, Vercel, Heroku)** (`o-host-managed`): *Stays within the
  platform's limits* (constraint: "The site fits the platform's limits on build time, requests
  and storage."), *Changes deploy from source control* ("A change merged to the main branch
  reaches the live site without manual steps.")

### 3. Accounts — High: "Do people sign in?"

- **No, everything is public** (`o-acct-none`): nothing.
- **Yes, with an email and a password** (`o-acct-password`): Actor *Registered User* ("Someone
  with an account on the site."). Goals: *People can have an account* ("A visitor can create an
  account and sign in to it."), *Passwords stored as hashes* (constraint: "Passwords are stored
  only as salted, slow hashes, never as text."). Use cases with scenarios: *Sign up*, *Sign in*,
  *Reset a forgotten password*. Follow-on, Medium: "Is a second sign-in step (two-factor)
  required?"
  - **Yes** (`o-2fa-yes`): *Two-factor sign-in* ("Signing in needs a code from an app or a
    message as well as the password.")
  - **No** (`o-2fa-no`): nothing.
- **Yes, with single sign-on (Google, Microsoft, a company's identity provider)**
  (`o-acct-sso`): Actors *Registered User*, *Identity Provider* ("The service that checks who
  someone is and tells the site."). Goals: *People can have an account*, *The site stores no
  passwords* (constraint: "Sign-in is left to the identity provider; the site never sees or
  stores a password."). Use case with scenario: *Sign in with single sign-on*.

| Use case | Primary actor | Scenario steps |
|---|---|---|
| Sign up | Visitor | The visitor opens the sign-up page · enters an email and a password · confirms the email from a link sent to it |
| Sign in | Registered User | The user opens the sign-in page · enters their email and password · lands on their account page |
| Reset a forgotten password | Registered User | The user asks for a reset on the sign-in page · opens the link sent to their email · sets a new password |
| Sign in with single sign-on | Registered User | The user picks the identity provider on the sign-in page · signs in with the identity provider · returns to the site signed in |

### 4. Payments — High: "Does the site take payments?"

- **No** (`o-pay-none`): nothing.
- **Yes, through a hosted checkout (Stripe Checkout, PayPal, the site builder's store)**
  (`o-pay-hosted`): Actor *Payment Provider* ("The company that takes the payments."). Goals:
  *Take payments online* ("A visitor can pay for what they chose without leaving the purchase
  flow."), *Card data never touches the site* (constraint: "Card details go straight to the
  payment provider and are never sent to or stored by the site."). Use case with scenario: *Check
  out*. Follow-on, Medium: "Are there subscriptions or other recurring payments?"
  (`o-hosted-recurring` / `o-hosted-one-off`)
- **Yes, the site takes card details itself** (`o-pay-inhouse`): Actor *Payment Provider*. Goals:
  *Take payments online*, *Meet PCI DSS* (constraint: "The site meets PCI DSS for the card data
  it handles."). Use case with scenario: *Check out*. The same follow-on
  (`o-inhouse-recurring` / `o-inhouse-one-off`).
- Recurring, either way: Goal *Recurring payments* ("A customer can start, change and cancel a
  subscription, and is told before each charge."); use case with scenario *Cancel a
  subscription*. One-off: nothing.

| Use case | Primary actor | Scenario steps |
|---|---|---|
| Check out | Visitor | The visitor reviews what they chose · pays through the payment form · gets a confirmation on screen and by email |
| Cancel a subscription | Registered User | The user opens their subscription · chooses to cancel · gets a confirmation of the end date |

### 5. Traffic — Medium: "How busy will the site be?"

- **Light: up to a few thousand visits a day** (`o-traffic-light`): nothing beyond the base set.
- **Steady and heavy** (`o-traffic-heavy`): *Static files come from a CDN* ("Images, styles and
  scripts are served from a content delivery network near the visitor."), *Capacity covers peak
  traffic*.
- **Spiky: launches, campaigns or news bring sudden rushes** (`o-traffic-spiky`): *Handles
  traffic spikes* ("The site stays fast when traffic jumps tenfold within minutes."), *Static
  files come from a CDN*.

### 6. Content — Medium: "Where does the site's content come from?"

- **Fixed pages the team edits and publishes** (`o-content-static`): *Pages can be changed and
  republished* ("The team can change a page and publish it the same day.")
- **A content management system** (`o-content-cms`): Actor *Content Editor* ("Someone who writes
  and publishes the site's pages."). Goal *Editors publish without a developer* ("An editor can
  write, preview and publish a page without help from a developer."). Use case with scenario
  *Publish a page*. Follow-on, Low: "Does a page need approval before it's published?"
  - **Yes** (`o-approval-yes`): *Pages are approved before publishing* ("A page goes live only
    after someone other than its author approves it.")
  - **No** (`o-approval-no`): nothing.
- **Posts from the people who use the site** (`o-content-ugc`): Actor *Moderator* ("Someone who
  reviews what people post and removes what breaks the rules."). Goals: *Posts that break the
  rules come down quickly* ("A reported post is reviewed within a day."), *Posting needs accepted
  terms* (constraint: "Someone must accept the terms of use before their first post."). Use case
  with scenario *Report a post*.

| Use case | Primary actor | Scenario steps |
|---|---|---|
| Publish a page | Content Editor | The editor writes the page · previews it · publishes it |
| Report a post | Visitor | The visitor reports a post and says why · a moderator reviews the report · the moderator removes the post or keeps it |

### 7. Privacy — Medium: "Does the site collect personal data (names, emails, addresses, analytics)?"

- **No** (`o-privacy-no`): nothing.
- **Yes** (`o-privacy-yes`): Goals: *A privacy policy says what is collected* ("A privacy policy,
  linked from every page, says what personal data is collected, why, and for how long."),
  *Collect only what is needed* (constraint: "The site collects only the personal data it
  uses."). Three follow-ons, Medium, each Yes/No:
  - "Will people in the EU or the UK use it?" Yes (`o-gdpr-yes`): *Meet GDPR* (constraint:
    "Personal data has a lawful basis, and people can see, correct and delete theirs."),
    *Non-essential cookies wait for consent* (constraint: "Analytics and advertising cookies are
    set only after the visitor agrees."); use case with scenario *Ask for my personal data or its
    deletion*. No (`o-gdpr-no`): nothing.
  - "Will people in US states with privacy laws, such as California, use it?" Yes (`o-ccpa-yes`):
    *Meet US state privacy laws* (constraint: "People are told what is collected and can opt out
    of its sale or sharing, as the CCPA and similar state laws require."); the same use case.
    No (`o-ccpa-no`): nothing.
  - "Does the site handle health information covered by HIPAA?" Yes (`o-hipaa-yes`): *Protect
    health information as HIPAA requires* (constraint: "Health information is encrypted, access
    to it is logged, and each vendor that handles it has signed a business associate
    agreement."). No (`o-hipaa-no`): nothing.

| Use case | Primary actor | Scenario steps |
|---|---|---|
| Ask for my personal data or its deletion | Visitor | The visitor asks for their data or its deletion · the site confirms who they are · the site sends the data or confirms the deletion |

### 8. Accessibility — Low: "What accessibility standard must the site meet?"

- **WCAG 2.2 level AA** (`o-a11y-aa`): *Meet WCAG 2.2 AA* (constraint: "Every page meets WCAG 2.2
  level AA.")
- **WCAG 2.2 level AAA** (`o-a11y-aaa`): *Meet WCAG 2.2 AAA* (constraint: "Every page meets WCAG
  2.2 level AAA.")
- **No formal target** (`o-a11y-none`): nothing.

### 9. SEO — Low: "Should people find the site through search engines?"

- **Yes** (`o-seo-yes`): *Found through search engines* ("Public pages show up in search results
  for the words people use to look for them."), *Every page has a title and description* ("Each
  public page has its own title, description and readable address.")
- **No, it's internal or members-only** (`o-seo-no`): *Kept out of search engines* ("Search
  engines are told not to list the site's pages.")

## Steps

1. Write `web-application.xml` from the content above.
2. Validate it with the CLI checker (`requel domain validate`) and fix what it reports.
3. `WebApplicationDomainIT`: the startup load, the add, and the walk (test plan).
4. Run the domain ITs, which now see a second bundled domain, and fix any that counted domains.
5. `DOMAINS.md` "Loading": name the bundled Web application domain; `website/guide/projects.html`
   mentions it in the wizard's Domains step.
6. Release plan: #518 re-estimated to 5.
7. Run the whole e2e suite locally on a fresh MySQL, since every project wizard now has a Domains
   step.

## Test plan

- **`WebApplicationDomainIT`** (H2, the real bundled file):
  - At startup the domain is loaded: key `web-application`, version 1, not hidden.
  - The file passes `DomainFileChecker` with no problems.
  - `AddDomain` on a new project copies the base set (2 actors, 7 goals, 3 terms; the HTTPS and
    page-load goals tagged `constraint` and refining their quality goals) and raises the nine
    questions, with their severities.
  - **The walk:** no one technical → site builder → no accounts → hosted checkout → one-off
    payments, answering the builder's follow-on "No". The project gains exactly that path's entities (Stays within the
    site builder's features; Payment Provider, Take payments online, Card data never touches the
    site, Check out with its scenario and steps; Runs without technical staff) and none of the
    others: no Registered User, Meet PCI DSS, Recurring payments or Sign in. The path's goals
    refine their quality goals (*Card data never touches the site* refines *Secure and
    trustworthy*).
  - **The conflict, both ways round:** "No one technical" then self-hosted, and self-hosted then
    "No one technical", each leave one `Conflicts` relation between the two goals. If the copier
    only copies relations from the goal it is copying, the second order misses it; the fix then
    is to copy relations to the copied goal too (`DomainBundleCopier`), folded in here.
- **e2e:** no new test (#516 covers the wizard and the overview); the full suite runs locally
  before the PR.

## Out of scope

- More starter domains (mobile app, API, internal tool): later tickets.
- Translating the domain's text.
- Questions about analytics, email delivery, search inside the site, or multiple languages.
  Easy to add in a version 2 once the first is in use.

## Risks

- **Content is opinionated.** Every new project now offers this domain, so its wording is the
  first thing people see of domains. Hence the review of the content above before the XML.
- **Goal relations in a domain are untested.** The loader reads goals through the project
  importer, which handles `<goalRelations>`, and the copier copies relations from each copied
  goal, but no domain file has had one. The walk and conflict tests prove both; a gap is fixed in
  this ticket.
- **Nine must-resolve issues on a new project.** That's the decided trade-off; each can be
  ignored, and the severities say which come first.
- **A second bundled domain in the ITs.** A test that assumed one domain loaded would break;
  step 4 finds them.
- **The wizard always has a Domains step now.** The e2e wizard driver steps through whatever
  steps there are, and CI already loads domains before later wizard tests, so this is expected to
  be safe; the local full run confirms it.

## Acceptance criteria → where

| AC | Where |
|---|---|
| The file validates and loads at startup | `WebApplicationDomainIT` (load, checker) |
| A new project with "Web application" checked gets the base set and the first questions | `WebApplicationDomainIT` (add); the wizard path itself is #516's e2e |
| Walking one full path adds that path's entities and no others | `WebApplicationDomainIT` (walk) |
| The content gets the maintainer's review | This plan's Content section, then the PR |
