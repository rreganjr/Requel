/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
package com.rreganjr.requel.gateway;

import java.util.List;

/**
 * Caller-facing descriptions of the read surface (issue #296): the MCP read tools and the
 * {@code requel-cli} read commands say the same thing because both take their text from here.
 *
 * <p>The strings are compile-time constants so the CLI can use them in picocli annotations. Keep
 * {@code %} out of them: picocli formats description text. Write for someone reading without the
 * source: what comes back, in what order, and what is left out. Tool names are avoided where the
 * CLI shows the same text; the MCP-only {@link #DRAFT_ANNOTATION} names the write tools.
 *
 * @author ron
 */
public final class QueryDescriptions {

    /** The {@code entityType} values {@code getEntity} and {@code getEntityNeighbors} accept. */
    public static final List<String> READABLE_ENTITY_TYPES = List.of(
            "Goal", "Story", "Actor", "UseCase", "Scenario", "GlossaryTerm", "SolutionElement",
            "ModelRelationship");

    /**
     * The {@code entityType} values notes and issues attach to: {@code getAnnotations},
     * {@code draftAnnotation}, and the {@code EditNote}/{@code EditIssue} commands. They are the
     * keys {@code ProjectAnnotatableRegistryConfiguration} registers.
     */
    public static final List<String> ANNOTATABLE_ENTITY_TYPES = List.of(
            "Project", "ProjectTeam", "Goal", "GoalRelation", "UseCase", "Scenario", "Step",
            "Story", "Actor", "GlossaryTerm", "SolutionElement", "ModelRelationship", "NonUserStakeholder",
            "UserStakeholder", "ReportGenerator");

    // ---- tools / commands ----------------------------------------------------------------------

    public static final String GET_SERVER_INFO = "Reports which build of Requel this server is"
            + " running: its version, the short git commit it was built from, that commit's time"
            + " and the build time. Commit and times are absent when the build didn't record them."
            + " Takes no arguments.";

    public static final String LIST_PROJECTS = "Lists the projects you can read, sorted by name:"
            + " every project for a system administrator, otherwise the projects you are a"
            + " stakeholder on. Each entry has the project's description, status, organization, a"
            + " count of each kind of entity, and when someone last changed it (lastActivityAt)."
            + " Use an entry's name as the project name elsewhere.";

    /** #514. */
    public static final String LIST_DOMAINS = "Lists the domains loaded on this server, by name."
            + " A domain is a project starter: goals, actors, stories, use cases with scenarios,"
            + " glossary terms, stakeholders without accounts, solution elements and their"
            + " relationships, plus questions whose options each add some of them. Each entry has"
            + " the domain's key, name, description, version, how many entities and questions it"
            + " holds, and how many of them a project gets when the domain is added"
            + " (starterItemCount, initialQuestionCount). Takes no arguments; read one with"
            + " getDomain.";

    /** #514. */
    public static final String GET_DOMAIN = "Reads one domain by its key (from listDomains):"
            + " its base set (the entities no option adds, by type, each with its text and tags; a"
            + " goal tagged constraint is a constraint; a use case with its scenarios, the main one"
            + " first) and its questions as a tree, each option"
            + " with the entities it adds and the questions it raises. A question with openText has no"
            + " options: it is answered in writing, and fills names the field its answer can fill in a"
            + " new item (STAKEHOLDER_NAME). A domain is browse-only; no"
            + " project tool reads or changes it.";

    /** #514. */
    public static final String DOMAIN_KEY = "The domain's key, e.g. web-application.";

    public static final String GET_PROJECT = "Reads one project's summary: its description,"
            + " status, organization, creator, a count of each kind of entity, and when someone last"
            + " changed it (lastActivityAt). A project that"
            + " does not exist is not found, and one you are not a stakeholder on is refused unless you"
            + " are a system administrator.";

    public static final String GET_PROJECT_TREE = "Reads a project's contents as a tree of fixed"
            + " groups (Stakeholders, Goals, Stories, Actors, Use Cases, Glossary, Reports), each"
            + " listing its members by id and name, sorted by name. A member's type is its group"
            + " label, not an entity type. Scenarios and steps are not in the tree; read a use case"
            + " or scenario to see them.";

    public static final String GET_GLOSSARY = "Lists a project's glossary terms, sorted by name,"
            + " with each term's definition and, for an alternate term, its canonical term. Read a"
            + " single term to see its alternate terms, the entities that refer to it, and the ones"
            + " whose name or text uses the term's own name (nameUses) or an alternate's (synonymUses).";

    /**
     * #270: what {@code stale} and {@code source} on a note or issue mean, shared by the reads
     * that return them.
     */
    public static final String STALE_ANNOTATIONS = " Each note and issue carries its source"
            + " (ASSISTANT:<id> when an assistant raised it, otherwise empty) and a stale flag:"
            + " stale is true when an assistant raised it against text that has since changed, or"
            + " a later analysis no longer reports it, so it may no longer apply; weigh or skip"
            + " stale entries.";

    public static final String GET_TRACEABILITY = "Shows how a project's requirements trace to"
            + " each other. goals lists every goal in creation order with the stakeholders,"
            + " actors, stories and use cases that reference it; realized is true when a story or"
            + " a use case does. gaps lists the requirements nothing traces to or from, each with"
            + " its kind: GOAL_NOT_REALIZED (no story or use case), ACTOR_NOT_USED (in no story or"
            + " use case, not a primary actor, named by no step), STORY_WITHOUT_GOAL,"
            + " STORY_NOT_IN_USE_CASE, USE_CASE_WITHOUT_GOAL, SCENARIO_NOT_IN_USE_CASE (no use"
            + " case reaches it, directly or through the scenarios using it as a step),"
            + " STAKEHOLDER_WITHOUT_GOAL, and, once the project has a solution element,"
            + " USE_CASE_NOT_REALIZED (no relationship cites it) and ELEMENT_WITHOUT_USE_CASE (it,"
            + " and every element below it, is an end of no relationship citing a use case)."
            + " Each goal also lists the relationships citing its use cases and the solution"
            + " elements at their ends; modeled is true when the project has any solution element."
            + " Gaps are reported, not raised as issues.";

    /** #586: the {@code kinds} parameter of the traceability read. */
    public static final String TRACEABILITY_KINDS = "Optional comma-separated gap kinds to keep,"
            + " such as USE_CASE_NOT_REALIZED,ELEMENT_WITHOUT_USE_CASE; omit for every kind. The"
            + " goals always come back whole. An unknown kind is refused with the valid kinds.";

    /** #542. */
    public static final String GET_ENTITY_BY_KEY = "Finds the goal, story, actor, use case, scenario,"
            + " step, glossary term, solution element, relationship, stakeholder or report with a key,"
            + " such as GO-7Q2K9M. A key is a two-letter type"
            + " prefix (GO goal, ST story, AC actor, UC use case, SC scenario, SP step, GT glossary"
            + " term, SE solution element, RL relationship, SH stakeholder, RP report), a hyphen and six characters; it never changes, so it is the way to cite an"
            + " entity in a commit, test or task. Case doesn't matter, and O, I and L read as 0, 1"
            + " and 1. Returns the entity's type, id, name and key; pass the type and id to"
            + " getEntity for the rest, for the types it reads.";

    public static final String ENTITY_KEY = "The entity's key, such as GO-7Q2K9M.";

    // #575
    public static final String GET_DIAGRAM = "Draws part of a project as a UML diagram, returned as"
            + " Mermaid or PlantUML text (title and text). type usecases is the use case diagram:"
            + " every use case in a box named for the project, its primary actor, and as a"
            + " secondary actor each actor a step names. type activity or sequence draws one"
            + " scenario of a use case (its primary scenario unless scenarioId is given): steps"
            + " with an actor role (primary actor, system, a named actor) become swimlanes and"
            + " messages; a system step is addressed to the next step's named actor, or answers"
            + " the primary actor; steps with no role are drawn as the primary actor's. type"
            + " goals is the goal graph: each goal (constraints marked) and its relations, the"
            + " from goal beneath the to goal (a refining goal under the goal it refines),"
            + " conflicts dashed and red; give goal to draw only that goal and the goals within"
            + " depth relations of it. type context or container is a C4 view of one system of"
            + " the solution model (#585), given as system: its context view shows the people and"
            + " systems around it, its container view what it is built from; format c4plantuml"
            + " gives C4-PlantUML. Render the text with Mermaid or PlantUML to show it.";
    public static final java.util.List<String> DIAGRAM_TYPES = java.util.List.of("usecases",
            "activity", "sequence", "goals", "context", "container");
    public static final String DIAGRAM_TYPE = "usecases for the project's use case diagram;"
            + " activity or sequence for a use case's scenario; goals for the goal graph;"
            + " context or container for a C4 view of a system.";
    public static final String DIAGRAM_SYSTEM = "For context and container: the system, by id or"
            + " key (SE-...).";
    public static final String DIAGRAM_GOAL = "For goals: the goal to draw around, by id or key"
            + " (GO-...). Leave out for every goal of the project.";
    public static final String DIAGRAM_DEPTH = "For goals with a goal: how many relations out"
            + " to reach, 1 to 3 (default 1).";
    public static final String DIAGRAM_USE_CASE = "The use case, by id or key (UC-...). Required"
            + " for activity and sequence.";
    public static final String DIAGRAM_SCENARIO = "One of the use case's scenarios, by id."
            + " Leave out for its primary scenario.";
    public static final java.util.List<String> DIAGRAM_FORMATS = java.util.List.of("mermaid",
            "plantuml", "c4plantuml");
    public static final String DIAGRAM_FORMAT = "mermaid (the default) or plantuml; for context"
            + " and container also c4plantuml.";

    /** #496. */
    public static final String RUN_REPORT = "Runs one of the project's report generators and"
            + " returns its document as text, with its media type and file extension. The"
            + " built-in generators are gherkin (the use cases as a Gherkin .feature file: a Rule"
            + " per use case, a Scenario per scenario, tagged with their keys and tags, for"
            + " Cucumber, behave or Reqnroll), reqif (the project as a ReqIF 1.2 file for DOORS,"
            + " Polarion or codebeamer, each requirement identified by its key), requirements-ears"
            + " (a requirements.md for Kiro or Spec Kit: each story with its scenarios as EARS"
            + " acceptance criteria, citing keys), agents-md (an AGENTS.md: purpose, actors,"
            + " constraints, glossary and how to cite keys, for every agent session), structurizr-dsl"
            + " (the solution model as a Structurizr DSL workspace with its C4 views), design-md"
            + " (a design.md: each built system's C4 views as Mermaid, its containers and the use"
            + " cases each realizes, and the constraints), tasks-md (a tasks.md: one task per use"
            + " case per container, in dependency order, citing keys), ticket-markdown"
            + " (the project as a Markdown ticket to hand to a coding agent) and project-html (the"
            + " HTML specification). A"
            + " generator is named by its id, key (RP-...), built-in key or name. Running one changes nothing.";

    public static final String REPORT_GENERATOR = "The report generator: its id, key (RP-...), built-in key"
            + " (gherkin, reqif, requirements-ears, agents-md, structurizr-dsl, design-md, tasks-md,"
            + " ticket-markdown, project-html) or name.";

    public static final String REPORT_PARAMETERS = "The generator's own parameters, name to"
            + " value; gherkin takes tag, which keeps only the use cases with that tag (any case,"
            + " with or without its category). A generator lists its parameters in the project's"
            + " report list.";

    public static final String REPORT_TAG = "gherkin only: keep only the use cases with this tag"
            + " (any case, with or without its category).";

    /** #500. */
    public static final String LIST_BASELINES = "Lists a project's baselines, newest first. A"
            + " baseline is a stored copy of the project as it was: taken by hand with a name"
            + " (MANUAL, kept until deleted), by the daily job when the project changed (DAILY), or"
            + " before an import wrote over the project (PRE_IMPORT); unnamed ones are pruned to the"
            + " newest few. Each has its id, name, trigger, who took it, when, the Emit fingerprint"
            + " of the project at the time, and its size. Take one with CreateBaseline; compare with"
            + " diffBaselines.";

    /** #500. */
    public static final String DIFF_BASELINES = "Shows what changed in a project from baseline"
            + " from to baseline to, or to the project as it is now when to is left out or is"
            + " \"now\". entities lists each goal, story, actor, use case, scenario, step, glossary"
            + " term and stakeholder that was ADDED, REMOVED or CHANGED, by type then id; a changed"
            + " one has word-level name and text diffs (EQUAL, ADDED and REMOVED runs), the links"
            + " added and removed, and its review status before and after when that changed."
            + " issues lists the issues OPENED, RESOLVED, REOPENED or REMOVED, with the entities"
            + " they are on.";

    /** #503. */
    public static final String LIST_IMPORT_SESSIONS = "Lists a project's document imports in"
            + " progress, newest first: each session's id, source title, status (EXTRACTING while"
            + " the AI provider reads the document, READY for review, FAILED with an error, or"
            + " APPLIED with a candidate left to resolve) and how many candidates are accepted,"
            + " rejected, pending and applied. Start one with StartDocumentImport; read one with"
            + " getImportSession.";

    /** #503. */
    public static final String GET_IMPORT_SESSION = "Reads one document import session with its"
            + " candidates: for each, its entity type, the extracted payload (name, text and the"
            + " type's own fields) and any edit, the document excerpt it came from and whether that"
            + " excerpt is in the document, the existing entity it would update (matched by name)"
            + " with its text and its own fields, stepsKept when an update would leave that use"
            + " case's steps as they are and stepsNote saying what happens to them and why, the"
            + " decision (PENDING, ACCEPTED, REJECTED, or APPLIED once an apply that kept the"
            + " session finished with it) and, after an apply, its outcome. Decide"
            + " with DecideImportCandidates and apply with ApplyDocumentImport.";

    public static final String IMPORT_SESSION_ID = "The import session's id, from"
            + " listImportSessions or StartDocumentImport.";

    public static final String BASELINE_FROM = "The id of the older baseline, from listBaselines.";

    public static final String BASELINE_TO = "The id of the newer baseline, or \"now\" (the"
            + " default) for the project as it is now.";

    public static final String GET_OPEN_ISSUES = "Lists the unresolved issues on the entities of a"
            + " project, highest severity first (HIGH, MEDIUM, LOW). An issue is unresolved until a"
            + " position is chosen to resolve it, whether or not it must be resolved, and issues"
            + " the assistant raised, such as spelling, are included. Each entry names the entity"
            + " the issue is attached to. Issues on the project itself and on goal relations are"
            + " not listed. Within a severity, stale issues come after the others. Give a minimum"
            + " severity to list only the issues at or above it." + STALE_ANNOTATIONS;

    public static final String GET_ANNOTATIONS = "Reads the notes and issues attached to one"
            + " entity. Notes come in the order they were created, stale ones last. Issues, resolved ones included,"
            + " come highest severity first, stale ones after the others within a severity, and"
            + " carry their positions and each position's arguments." + STALE_ANNOTATIONS;

    public static final String GET_ENTITY = "Reads one entity's full detail by type and id,"
            + " including its relationships: a goal's relations and their types, a story's or use"
            + " case's primary actor, actors, goals and stories, an actor's uses (each use case and"
            + " story it is in, as primary or additional actor), a use case's scenarios, a"
            + " scenario's steps, a glossary term's alternate terms and referring entities, and a"
            + " solution element's kind, technology, parent and children, and a relationship's"
            + " from and to (each an actor or element), technology and cited use cases."
            + " A scenario and its steps carry actorRole and displayName: with a role the name is"
            + " only the action, and displayName reads it with the actor filled in for this"
            + " scenario's use cases."
            + " Steps, stakeholders and reports cannot be read this way.";

    public static final String GET_ENTITY_NEIGHBORS = "Lists the entities related to one entity as"
            + " type, id and name references, grouped by relationship: a goal's relations to and"
            + " from other goals and what refers to it; a story's goals and actors; an actor's"
            + " goals, use cases and stories; a use case's goals, actors, stories and scenarios"
            + " (primary first); a scenario's steps; a glossary term's canonical term, alternate"
            + " terms and referring entities; a solution element's parent and children; a"
            + " relationship's from, to and use cases. Goal relation types are left out; read the goal to"
            + " see them.";

    public static final String SEARCH_PROJECT_ENTITIES = "Searches a project's goals, stories,"
            + " actors, use cases, scenarios, steps, glossary terms, solution elements, relationships"
            + " (by their ends, such as \"Customer → Web App\") and stakeholders by name and"
            + " text, and its issues (open and resolved) by text, for the query: at least 2"
            + " characters, ignoring case, taken literally (no wildcards). Positions,"
            + " arguments and notes are not searched. Each result has entityType, id, name (as it"
            + " reads; for an issue the start of its text), matchedField (name or text), a snippet"
            + " around the first match with matchStart and matchLength, and for an issue whether"
            + " it is resolved and the entity it is on (onEntityType, onEntityId, onEntityName)."
            + " Name matches come first, then by type, then creation order. entityType keeps one"
            + " type; offset and limit (default 200, at most 1000) page through the results.";

    /** #504: the entity types the project search covers, in result order. */
    public static final java.util.List<String> SEARCHABLE_ENTITY_TYPES = java.util.List.of(
            "Goal", "Story", "Actor", "UseCase", "Scenario", "Step", "GlossaryTerm",
            "SolutionElement", "ModelRelationship", "Stakeholder", "Issue");

    public static final String SEARCH_ENTITY_TYPE = "Only results of this type.";

    public static final String SEARCH_OFFSET = "How many results to skip, for paging; default 0.";

    public static final String SEARCH_LIMIT = "How many results to return: 1 to 1000, default 200.";

    public static final String GET_PROJECT_CONTEXT = "Reads a project's summary, content tree"
            + " (names only), glossary and open issues in one call, the same data as reading each"
            + " of them separately. For the text of every entity, scenarios with their steps, and"
            + " all annotations, read the project's content instead. A minimum severity narrows"
            + " the open issues only." + STALE_ANNOTATIONS;

    /** #274: the project content read. */
    public static final String GET_PROJECT_CONTENT = "Reads a project's whole content in one call:"
            + " the summary with its entity counts, then every stakeholder, goal, story, actor,"
            + " use case, scenario, step and glossary term with its name, text, type, tags and"
            + " annotations, each list sorted by id. Entities refer to one another by id (a goal's"
            + " relations, a story's goals and actors, a use case's primary actor, scenarios,"
            + " goals, actors and stories, a glossary term's canonical term). A scenario lists its"
            + " steps in order as Step or Scenario references; a step shared by several scenarios"
            + " has the same id in each and is listed once under steps. A step or scenario with"
            + " an actorRole (PRIMARY_ACTOR, SYSTEM or NAMED with actorName) stores only the action"
            + " as its name; displayName is how it reads with the actor filled in, using the"
            + " primary actor when every use case it is in has the same one. A user stakeholder's"
            + " account details are left out. Sources and references are not included; list"
            + " them separately. A project over the configured character cap is refused with a"
            + " message giving each section's size rather than cut short; the result also reports"
            + " the characters it counted and the cap. solutionElements lists the solution's"
            + " systems, containers, components and modules in tree order, each child after its"
            + " parent (parentId); relationships lists each arrow's ends by type and id and the use"
            + " cases it cites. A large result may still be truncated by"
            + " the client, so on a large project read with annotations open or none."
            + STALE_ANNOTATIONS;

    /** #580: the lean project model read. */
    public static final String GET_PROJECT_MODEL = "Reads a project in the compact shape for building"
            + " a model from it: every goal, actor, story, use case, scenario and glossary term with"
            + " its id (for the write tools), key, name, text and tags, each list in creation order."
            + " Relations name the related entity by key and name, never by id: a goal's relations"
            + " (type, key, name), an actor's goals, a story's goals, actors and scenarios, a use"
            + " case's primary actor, primary scenario, additional scenarios, goals, actors and"
            + " stories, a term's canonical term. A scenario lists its steps in order, each with its"
            + " key, name, role (PRIMARY_ACTOR, SYSTEM or NAMED), the actor a NAMED role names,"
            + " reads (a PRIMARY_ACTOR step with its use case's primary actor filled in) and, for a"
            + " scenario used as a step, that scenario. solutionElements lists the systems,"
            + " containers, components and modules in tree order, each with its kind, parent (key"
            + " and name), technology and external (true only). relationships lists each arrow"
            + " from an actor or element to another, both ends and the cited use cases by key and"
            + " name, with its technology. An actor has kind SYSTEM when it is another system or"
            + " organization; without a kind it is a person. No annotations, versions or stakeholders: read those with"
            + " getProjectContent, getAnnotations or getOpenIssues. A project over the configured"
            + " character cap is refused with each section's size; narrow it with entityTypes.";

    /** #580: the {@code entityTypes} parameter of the lean project model read. */
    public static final String MODEL_ENTITY_TYPES = "Optional comma-separated list of the sections to"
            + " read, any case: goals, actors, stories, useCases, scenarios, glossary,"
            + " solutionElements, relationships. Absent: all."
            + " A section left out is absent, as are empty lists and null values.";

    /** #274: the {@code annotations} parameter of the project content read. */
    public static final String CONTENT_ANNOTATIONS = "Which annotations to include, ignoring case:"
            + " all (the default) for every note and issue with its positions and arguments, open"
            + " for notes and unresolved issues only, none for no annotations.";

    /** #274: the values {@link #CONTENT_ANNOTATIONS} accepts. */
    public static final List<String> CONTENT_ANNOTATION_MODES = List.of("none", "open", "all");

    public static final String DRAFT_ANNOTATION = "Builds a note or issue for an entity and returns"
            + " it as a draft. Nothing is saved, and neither the entity nor the project is checked."
            + " To save it, call EditNote or EditIssue (write tools, offered when the server allows"
            + " writes) with projectName and the draft's targetRef.entityType, targetRef.entityId,"
            + " text and severity, and for an issue its metadata.mustResolve as mustBeResolved.";

    // ---- AI review (#387) -----------------------------------------------------------------------

    /** The entity types an AI review can be requested for. */
    public static final List<String> REVIEWABLE_ENTITY_TYPES = List.of(
            "Goal", "Story", "Actor", "UseCase", "Scenario", "Step", "GlossaryTerm");

    public static final String REVIEWABLE_ENTITY_TYPE = "The kind of entity to review: Goal,"
            + " Story, Actor, UseCase, Scenario, Step or GlossaryTerm.";

    public static final String REQUEST_AI_REVIEW = "Asks the server's AI assistant to review one"
            + " entity's text. The review runs in the background and its findings are added to the"
            + " entity as issues and notes, as when a person presses Review with AI in the editor."
            + " Returns runId (and policyRunId when a project policy also applies); read the result"
            + " with getAiReview, polling until its status is SUCCEEDED or FAILED. Asking again"
            + " while a review is queued or running returns that run rather than starting another."
            + " Refused, with the reason, when AI review is off on the server, the project is not"
            + " allowed to use it, or the review of that type is switched off in the project. Needs"
            + " access to the project (a stakeholder, or a system administrator).";

    public static final String GET_AI_REVIEW = "Reads the latest AI review of one entity: its"
            + " status (QUEUED, RUNNING, SUCCEEDED or FAILED), errorSummary when it failed, the"
            + " model's summary and the findings it reported (type, kind ISSUE or NOTE, severity,"
            + " text and the annotationId of the issue or note it became). Returns null when the"
            + " entity has never been reviewed. taskType POLICY_REVIEW reads the project policies'"
            + " pass instead.";

    public static final String AI_REVIEW_TASK_TYPE = "REQUIREMENTS_REVIEW (the default) for the"
            + " entity's review, POLICY_REVIEW for the project policies' pass.";

    /** The values {@link #AI_REVIEW_TASK_TYPE} accepts. */
    public static final List<String> AI_REVIEW_TASK_TYPES = List.of("REQUIREMENTS_REVIEW",
            "POLICY_REVIEW");

    // ---- provenance (#272): the only reads that return a source or its locator ----------------

    /** The entity types a source link can be recorded on. */
    public static final List<String> PROVENANCE_ENTITY_TYPES = List.of(
            "Goal", "Story", "Actor", "UseCase", "Scenario", "Step", "GlossaryTerm",
            "NonUserStakeholder");

    public static final String GET_SOURCE = "Reads one external source recorded in a project — a"
            + " ticket, a guide, a review the project's entities were built from — by system and"
            + " externalId (exact, case-sensitive). Returns null when the project has none. Its"
            + " contentHash is the version last recorded: compare it with the hash of the source as"
            + " it is now to tell whether the source changed, without reading any entity.";

    public static final String FIND_ENTITIES_BY_SOURCE = "Lists the entities built from an external"
            + " source, each with the fragment it came from (an acceptance criterion, a page),"
            + " notInLatestSource (the fragment was not part of the latest ingest — it may have been"
            + " removed upstream) and editedSinceIngest (it changed in Requel since). Pass fragment"
            + " to narrow to one fragment. Returns null when the project has no such source.";

    public static final String GET_ENTITY_SOURCES = "Lists the external sources one entity was built"
            + " from, and which fragment of each — the answer to \"says who?\" for a requirement —"
            + " and the documents it cites (relation CITES).";

    // ---- references and precedence (#273) -----------------------------------------------------

    public static final String LIST_SOURCES = "Lists every source and reference recorded in a"
            + " project — tickets, guides, reviews, runbooks, matrices — whether or not an entity"
            + " was built from it, each with its kind, note, how many entities were derived from"
            + " it (derivedItemCount) and cite it (citingItemCount), and which sources it defers to"
            + " and outranks directly. derivedCount and citedByCount count links, of which an entity"
            + " has one for each fragment. authority lists every defers-to edge: where the two"
            + " disagree the superior wins, and both remain current.";

    public static final String COMPARE_SOURCES = "Says which of two recorded sources wins where they"
            + " disagree: A (the first), B (the second) or NONE when no chain of defers-to edges"
            + " joins them. Precedence is transitive; chain lists the sources from the loser up to"
            + " the winner.";

    public static final String OTHER_SOURCE_SYSTEM = "The second source's system, ignoring case.";

    public static final String OTHER_SOURCE_EXTERNAL_ID = "The second source's external id, exactly"
            + " as recorded.";

    public static final String SOURCE_SYSTEM = "The source family, e.g. jira, github or doc,"
            + " ignoring case.";

    public static final String SOURCE_EXTERNAL_ID = "The source's own identifier, e.g. PROJ-1234,"
            + " exactly as recorded.";

    public static final String SOURCE_FRAGMENT = "Optional: one fragment of the source, e.g. AC-4,"
            + " exactly as recorded.";

    public static final String PROVENANCE_ENTITY_TYPE = "The entity's type, case-sensitive: Goal,"
            + " Story, Actor, UseCase, Scenario, Step, GlossaryTerm or NonUserStakeholder.";

    // ---- properties / parameters ---------------------------------------------------------------

    public static final String PROJECT_NAME = "The project's name, exactly as it is listed.";

    public static final String READABLE_ENTITY_TYPE = "The entity's type, case-sensitive: Goal,"
            + " Story, Actor, UseCase, Scenario, GlossaryTerm, SolutionElement or ModelRelationship.";

    public static final String ANNOTATABLE_ENTITY_TYPE = "The entity's type, case-sensitive:"
            + " Project, ProjectTeam, Goal, GoalRelation, UseCase, Scenario, Step, Story, Actor,"
            + " GlossaryTerm, SolutionElement, ModelRelationship, NonUserStakeholder, UserStakeholder or"
            + " ReportGenerator.";

    public static final String ENTITY_ID = "The entity's numeric id, as the project tree, a search"
            + " or another read returns it.";

    public static final String SEARCH_QUERY = "Text to find in names and text, ignoring case: at"
            + " least 2 characters.";

    public static final String ANNOTATION_KIND = "NOTE for a remark, ISSUE for a problem that can"
            + " be discussed through positions and resolved.";

    public static final String ANNOTATION_TEXT = "The note's or issue's text.";

    public static final String ANNOTATION_SEVERITY = "Issues only: LOW, MEDIUM or HIGH, ignoring"
            + " case. Left out, a saved issue gets MEDIUM.";

    /** #338: the open-issues filter. */
    public static final String MIN_SEVERITY = "Only list open issues at or above this severity:"
            + " LOW, MEDIUM or HIGH, ignoring case. Left out, every open issue is listed, the same"
            + " as LOW.";

    public static final String ANNOTATION_MUST_RESOLVE = "Issues only: whether the issue must be"
            + " resolved. Defaults to false, as it does when EditIssue creates an issue.";

    private QueryDescriptions() {
    }
}
