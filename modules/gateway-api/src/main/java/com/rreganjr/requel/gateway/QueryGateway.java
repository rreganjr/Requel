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
import java.util.Map;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.service.api.dto.AnnotationsDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.ProjectSearchResultDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.EntitySourceLinkDto;
import com.rreganjr.requel.service.api.dto.ExternalSourceDto;
import com.rreganjr.requel.service.api.dto.ProjectContentDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import com.rreganjr.requel.service.api.dto.SourceEntitiesDto;

/**
 * Read side of the gateway: authorized, DTO-shaped project queries for external clients. This is
 * the canonical home for the read contract that {@code mcp-server}'s {@code ProjectQueryGateway}
 * is folded into (Slice 4); the in-process and REST-backed implementations satisfy the same
 * interface, mirroring the {@link CommandGateway} split on the write side.
 */
public interface QueryGateway {

    List<ProjectDto> listProjects();

    ProjectDto getProject(String projectName);

    List<ProjectTreeNodeDto> getProjectTree(String projectName);

    /** The project's glossary terms (summary form). */
    List<GlossaryTermDto> getGlossaryTerms(String projectName);

    /** Unresolved issues across all of the project's entities. */
    default List<OpenIssueDto> getOpenIssues(String projectName) {
        return getOpenIssues(projectName, null);
    }

    /**
     * Issue #338: unresolved issues across the project's entities at or above
     * {@code minSeverity}, highest severity first.
     *
     * @param minSeverity the lowest severity to list; null lists every issue
     */
    List<OpenIssueDto> getOpenIssues(String projectName, IssueSeverity minSeverity);

    /** Notes and issues attached to one annotatable entity in the project. */
    AnnotationsDto getAnnotations(String projectName, String entityType, long entityId);

    /**
     * Read one entity (Goal / Story / Actor / UseCase / Scenario / GlossaryTerm) by its
     * domain-interface simple name and id, returning the corresponding detail DTO.
     */
    Object getEntity(String projectName, String entityType, long entityId);

    /**
     * An entity's related entities grouped by relationship name. Each neighbour is an
     * {@link EntityReferenceDto} (type + id + name).
     */
    Map<String, List<EntityReferenceDto>> getEntityNeighbors(String projectName, String entityType,
            long entityId);

    /**
     * #504: a project's requirements and issues whose name or text contains {@code query}
     * (ignoring case, at least 2 characters), the first {@code ProjectSearchService.DEFAULT_LIMIT}
     * of them. See {@link #searchProjectEntities(String, String, String, Integer, Integer)}.
     */
    default List<ProjectSearchResultDto> searchProjectEntities(String projectName, String query) {
        return searchProjectEntities(projectName, query, null, null, null);
    }

    /**
     * #504: a project's goals, stories, actors, use cases, scenarios, steps, glossary terms and
     * stakeholders whose name or text contains {@code query}, and its issues whose text does:
     * name matches first, then by type, then creation; {@code offset} and {@code limit} (default
     * 200, at most 1000) page through them. {@code entityType} (optional) keeps one type.
     */
    List<ProjectSearchResultDto> searchProjectEntities(String projectName, String query,
            String entityType, Integer offset, Integer limit);

    /**
     * A composite context bundle for a project: its summary, content tree, glossary, and open
     * issues — keyed {@code project} / {@code tree} / {@code glossary} / {@code openIssues}.
     */
    default Map<String, Object> getProjectContext(String projectName) {
        return getProjectContext(projectName, null);
    }

    /**
     * Issue #338: {@link #getProjectContext(String)} with its {@code openIssues} narrowed to
     * {@code minSeverity} and above; the project, tree and glossary are unaffected.
     *
     * @param minSeverity the lowest severity to list; null lists every issue
     */
    Map<String, Object> getProjectContext(String projectName, IssueSeverity minSeverity);

    /**
     * Issue #274: a project's whole normative content in one call — every stakeholder, goal,
     * story, actor, use case, scenario, step and glossary term with its text, relations and tags,
     * referring to one another by id. Never carries provenance (#272 P7).
     *
     * @param annotations none, open or all (ignoring case); null means all
     * @throws ProjectContentTooLargeException when the content is over the configured cap
     */
    default ProjectContentDto getProjectContent(String projectName, String annotations) {
        throw new UnsupportedOperationException(
                "getProjectContent is not supported by this gateway");
    }

    /**
     * Issue #580: a project in the compact shape an agent building a model from it needs: each
     * entity with its id, key, name, text and tags, relations by key and name, steps inside their
     * scenario with their role, and no annotations, versions or stakeholders.
     *
     * @param entityTypes a comma-separated subset of goals, actors, stories, useCases, scenarios
     *                    and glossary, any case; null for all
     * @throws ProjectContentTooLargeException when the read is over the configured cap
     */
    default com.rreganjr.requel.service.api.dto.ProjectModelDto getProjectModel(String projectName,
            String entityTypes) {
        throw new UnsupportedOperationException(
                "getProjectModel is not supported by this gateway");
    }

    /**
     * Issue #272: a project's external source by system and external id (exact), or null when the
     * project has none. Its {@code contentHash} is the version last recorded, so comparing it with
     * the source's current hash tells a changed source from an unchanged one without reading any
     * entity. One of the three provenance reads — the only reads that return a locator.
     */
    default ExternalSourceDto getSource(String projectName, String system, String externalId) {
        throw new UnsupportedOperationException("getSource is not supported by this gateway");
    }

    /**
     * Issue #272: the entities a source produced, with each link's fragment and derived state;
     * {@code fragment} narrows to one fragment (null for all). Null when there is no such source.
     */
    default SourceEntitiesDto findEntitiesBySource(String projectName, String system,
            String externalId, String fragment) {
        throw new UnsupportedOperationException(
                "findEntitiesBySource is not supported by this gateway");
    }

    /**
     * Issue #273: every source and reference of the project, with link counts and the precedence
     * between them.
     */
    /**
     * #497: what references each goal, and the requirements nothing traces to or from (stories
     * without goals, actors nothing uses, scenarios no use case reaches, and so on).
     */
    default com.rreganjr.requel.service.api.dto.TraceabilityDto getTraceability(String projectName) {
        return getTraceability(projectName, null);
    }

    /**
     * #586: the same, keeping only the gaps of the given kinds.
     *
     * @param kinds a comma-separated list of gap kinds, or null for every kind; an unknown kind
     *              is refused with the valid kinds
     */
    default com.rreganjr.requel.service.api.dto.TraceabilityDto getTraceability(String projectName,
            String kinds) {
        throw new UnsupportedOperationException("getTraceability is not supported by this gateway");
    }

    /**
     * #575: a UML diagram as Mermaid or PlantUML text: the project's use case diagram (type
     * {@code usecases}), or an {@code activity} or {@code sequence} diagram of a use case's
     * scenario. #577: type {@code goals} is the goal graph, of the whole project or around one
     * goal.
     *
     * @param useCase    the use case's id or key; required for activity and sequence
     * @param scenarioId one of the use case's scenarios; null for its primary scenario
     * @param goal       #577: the goal to draw the goal graph around, by id or key; null for
     *                   every goal
     * @param depth      #577: how many relations out from {@code goal} (1 to 3); null for 1
     * @param system     #585: for {@code context} and {@code container}, the system, by id or key
     * @param format     {@code mermaid} (the default when null), {@code plantuml}, or for the C4
     *                   views {@code c4plantuml}
     */
    default com.rreganjr.requel.service.api.dto.DiagramDto getDiagram(String projectName,
            String type, String useCase, Long scenarioId, String goal, Integer depth,
            String system, String format) {
        throw new UnsupportedOperationException("getDiagram is not supported by this gateway");
    }

    /**
     * #542: the entity with this key (any case, with Crockford's look-alikes), as its type, id,
     * name and key.
     */
    default com.rreganjr.requel.service.api.dto.EntityReferenceDto getEntityByKey(
            String projectName, String key) {
        throw new UnsupportedOperationException("getEntityByKey is not supported by this gateway");
    }

    /**
     * #496: run one of the project's report generators and return its document.
     *
     * @param generator  the generator's id, built-in key ({@code gherkin}, {@code ticket-markdown},
     *                   {@code project-html}, {@code reqif}, {@code requirements-ears}, {@code agents-md}, {@code structurizr-dsl}, {@code design-md}, {@code tasks-md}) or name, any
     *                   case
     * @param parameters the generator's own parameters, such as the Gherkin generator's
     *                   {@code tag}; null or empty for none
     */
    default com.rreganjr.requel.service.api.dto.ReportOutputDto runReport(String projectName,
            String generator, java.util.Map<String, String> parameters) {
        throw new UnsupportedOperationException("runReport is not supported by this gateway");
    }

    /** #500: the project's baselines, newest first. */
    default java.util.List<com.rreganjr.requel.service.api.dto.BaselineDto> listBaselines(
            String projectName) {
        throw new UnsupportedOperationException("listBaselines is not supported by this gateway");
    }

    /**
     * #500: what changed from baseline {@code from} to {@code to}, another baseline's id or
     * {@code "now"} (null means now).
     */
    default com.rreganjr.requel.service.api.dto.BaselineDiffDto diffBaselines(String projectName,
            Long from, String to) {
        throw new UnsupportedOperationException("diffBaselines is not supported by this gateway");
    }

    /**
     * #649: write the project's baseline history, every baseline and its metadata, to {@code out} as
     * one zip, which ImportBaselineHistory reads. Not an MCP tool: it is a file, not an answer.
     */
    default void exportBaselineHistory(String projectName, java.io.OutputStream out)
            throws java.io.IOException {
        throw new UnsupportedOperationException(
                "exportBaselineHistory is not supported by this gateway");
    }

    /** #503: the project's document import sessions, newest first, without candidates. */
    default java.util.List<com.rreganjr.requel.service.api.dto.ImportSessionDto> listImportSessions(
            String projectName) {
        throw new UnsupportedOperationException(
                "listImportSessions is not supported by this gateway");
    }

    /** #503: a document import session with its candidates. */
    default com.rreganjr.requel.service.api.dto.ImportSessionDto getImportSession(
            String projectName, Long sessionId) {
        throw new UnsupportedOperationException("getImportSession is not supported by this gateway");
    }

    default com.rreganjr.requel.service.api.dto.ProjectSourcesDto listSources(String projectName) {
        throw new UnsupportedOperationException("listSources is not supported by this gateway");
    }

    /** Issue #273: which of two recorded sources wins where they disagree. */
    default com.rreganjr.requel.service.api.dto.SourceComparisonDto compareSources(
            String projectName, String system, String externalId, String otherSystem,
            String otherExternalId) {
        throw new UnsupportedOperationException("compareSources is not supported by this gateway");
    }

    /** Issue #272: which sources, and which fragments of them, an entity came from. */
    default List<EntitySourceLinkDto> getEntitySources(String projectName, String entityType,
            long entityId) {
        throw new UnsupportedOperationException(
                "getEntitySources is not supported by this gateway");
    }

    /** Issue #449: the version (and commit and build time) of the Requel server answering. */
    /** #514: the domains loaded on the server, by name. */
    default List<com.rreganjr.requel.service.api.dto.DomainSummaryDto> listDomains() {
        throw new UnsupportedOperationException("listDomains is not supported by this gateway");
    }

    /** #514: one domain, by key, with its base set and question tree. */
    default com.rreganjr.requel.service.api.dto.DomainDto getDomain(String key) {
        throw new UnsupportedOperationException("getDomain is not supported by this gateway");
    }

    default ServerInfoDto getServerInfo() {
        throw new UnsupportedOperationException("getServerInfo is not supported by this gateway");
    }
}
