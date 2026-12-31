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
package com.rreganjr.requel.service.gateway;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import com.rreganjr.requel.service.api.dto.AnnotationsDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.ProjectSearchResultDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST facade over the {@link QueryGateway} read contract, for out-of-process front-ends (the
 * REST-backed gateway client used by {@code requel-cli}). Exposes the whole {@link QueryGateway}
 * surface 1:1 under {@code /api/gateway/query/**} so the client maps straight onto it and stays
 * decoupled from the UI's query controllers.
 *
 * <p>It delegates to the injected in-process {@link QueryGateway} bean, which itself forwards to the
 * same query controllers the UI uses — so read authorization (project membership, per-entity gating)
 * is enforced exactly as elsewhere. Sits under {@code /api/**}, so the standard JWT/PAT/OAuth
 * security chain authenticates it.
 */
@RestController
@RequestMapping("/api/gateway/query")
public class GatewayQueryController {

    private final QueryGateway queryGateway;

    public GatewayQueryController(QueryGateway queryGateway) {
        this.queryGateway = queryGateway;
    }

    /** Issue #449: the server's version, commit and build time. */
    @GetMapping("/server-info")
    public ServerInfoDto getServerInfo() {
        return queryGateway.getServerInfo();
    }

    /** #514: the domains loaded on the server. */
    @GetMapping("/domains")
    public List<com.rreganjr.requel.service.api.dto.DomainSummaryDto> listDomains() {
        return queryGateway.listDomains();
    }

    /** #514: one domain, by key. */
    @GetMapping("/domains/{key}")
    public com.rreganjr.requel.service.api.dto.DomainDto getDomain(@PathVariable String key) {
        return queryGateway.getDomain(key);
    }

    @GetMapping("/projects")
    public List<ProjectDto> listProjects() {
        return queryGateway.listProjects();
    }

    @GetMapping("/projects/{name}")
    public ProjectDto getProject(@PathVariable String name) {
        return queryGateway.getProject(name);
    }

    @GetMapping("/projects/{name}/tree")
    public List<ProjectTreeNodeDto> getProjectTree(@PathVariable String name) {
        return queryGateway.getProjectTree(name);
    }

    @GetMapping("/projects/{name}/glossary")
    public List<GlossaryTermDto> getGlossaryTerms(@PathVariable String name) {
        return queryGateway.getGlossaryTerms(name);
    }

    /** Issue #338: {@code minSeverity} (optional, any case) lists only issues at or above it. */
    @GetMapping("/projects/{name}/open-issues")
    public List<OpenIssueDto> getOpenIssues(@PathVariable String name,
            @RequestParam(required = false) String minSeverity) {
        return queryGateway.getOpenIssues(name,
                IssueSeverity.parseMinimum("minSeverity", minSeverity));
    }

    @GetMapping("/projects/{name}/annotations")
    public AnnotationsDto getAnnotations(@PathVariable String name,
            @RequestParam String entityType, @RequestParam long entityId) {
        return queryGateway.getAnnotations(name, entityType, entityId);
    }

    @GetMapping("/projects/{name}/entity")
    public Object getEntity(@PathVariable String name,
            @RequestParam String entityType, @RequestParam long entityId) {
        return queryGateway.getEntity(name, entityType, entityId);
    }

    @GetMapping("/projects/{name}/entity/neighbors")
    public Map<String, List<EntityReferenceDto>> getEntityNeighbors(@PathVariable String name,
            @RequestParam String entityType, @RequestParam long entityId) {
        return queryGateway.getEntityNeighbors(name, entityType, entityId);
    }

    /** #504: a plain list; {@code type}, {@code offset} and {@code limit} are optional. */
    @GetMapping("/projects/{name}/search")
    public List<ProjectSearchResultDto> searchProjectEntities(@PathVariable String name,
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) Integer offset,
            @RequestParam(required = false) Integer limit) {
        return queryGateway.searchProjectEntities(name, query, type, offset, limit);
    }

    /** Issue #272: a source by system and external id; an empty body when there is none. */
    @GetMapping("/projects/{name}/source")
    public com.rreganjr.requel.service.api.dto.ExternalSourceDto getSource(
            @PathVariable String name, @RequestParam String system,
            @RequestParam String externalId) {
        return queryGateway.getSource(name, system, externalId);
    }

    /** Issue #272: the entities a source produced; an empty body when there is no such source. */
    @GetMapping("/projects/{name}/source/entities")
    public com.rreganjr.requel.service.api.dto.SourceEntitiesDto findEntitiesBySource(
            @PathVariable String name, @RequestParam String system,
            @RequestParam String externalId,
            @RequestParam(required = false) String fragment) {
        return queryGateway.findEntitiesBySource(name, system, externalId, fragment);
    }

    /** #497: the goal matrix and the gaps; #586 only the gaps of the given kinds. */
    @GetMapping("/projects/{name}/traceability")
    public com.rreganjr.requel.service.api.dto.TraceabilityDto getTraceability(
            @PathVariable String name, @RequestParam(required = false) String kinds) {
        return queryGateway.getTraceability(name, kinds);
    }

    /** #575: a UML diagram of the project, or of a use case's scenario; #577 the goal graph. */
    @GetMapping("/projects/{name}/diagrams/{type}")
    public com.rreganjr.requel.service.api.dto.DiagramDto getDiagram(@PathVariable String name,
            @PathVariable String type, @RequestParam(required = false) String useCase,
            @RequestParam(required = false) Long scenarioId,
            @RequestParam(required = false) String goal,
            @RequestParam(required = false) Integer depth,
            @RequestParam(required = false) String system,
            @RequestParam(required = false) String format) {
        return queryGateway.getDiagram(name, type, useCase, scenarioId, goal, depth, system, format);
    }

    /** #542: the entity with a key. */
    @GetMapping("/projects/{name}/entities/by-key/{key}")
    public com.rreganjr.requel.service.api.dto.EntityReferenceDto getEntityByKey(
            @PathVariable String name, @PathVariable String key) {
        return queryGateway.getEntityByKey(name, key);
    }

    /**
     * #496: run a report generator. The query parameters are the generator's own parameters; the
     * document comes back as JSON with its media type and extension.
     */
    @GetMapping("/projects/{name}/reports/{generator}/run")
    public com.rreganjr.requel.service.api.dto.ReportOutputDto runReport(
            @PathVariable String name, @PathVariable String generator,
            @RequestParam(required = false)
            org.springframework.util.MultiValueMap<String, String> params) {
        java.util.Map<String, String> given = new java.util.LinkedHashMap<>();
        if (params != null) {
            params.forEach((param, values) -> {
                if (values.size() != 1) {
                    throw new IllegalArgumentException("The parameter " + param
                            + " must be given once.");
                }
                given.put(param, values.get(0));
            });
        }
        return queryGateway.runReport(name, generator, given);
    }

    /** #500: the project's baselines, newest first. */
    @GetMapping("/projects/{name}/baselines")
    public java.util.List<com.rreganjr.requel.service.api.dto.BaselineDto> listBaselines(
            @PathVariable String name) {
        return queryGateway.listBaselines(name);
    }

    /** #500: what changed from one baseline to another, or to now. */
    @GetMapping("/projects/{name}/baselines/diff")
    public com.rreganjr.requel.service.api.dto.BaselineDiffDto diffBaselines(
            @PathVariable String name, @RequestParam Long from,
            @RequestParam(required = false) String to) {
        return queryGateway.diffBaselines(name, from, to);
    }

    /** #649: every baseline of the project, as one zip. */
    @GetMapping(value = "/projects/{name}/baselines/archive")
    public void exportBaselineHistory(@PathVariable String name,
            jakarta.servlet.http.HttpServletResponse response) throws java.io.IOException {
        response.setContentType("application/zip");
        try {
            queryGateway.exportBaselineHistory(name, response.getOutputStream());
        } catch (RuntimeException e) {
            // Nothing sent yet: a refusal is JSON, which can't be written as application/zip.
            if (!response.isCommitted()) {
                response.reset();
            }
            throw e;
        }
    }

    /** #503: the project's document import sessions, newest first. */
    @GetMapping("/projects/{name}/imports")
    public java.util.List<com.rreganjr.requel.service.api.dto.ImportSessionDto> listImportSessions(
            @PathVariable String name) {
        return queryGateway.listImportSessions(name);
    }

    /** #503: a document import session with its candidates. */
    @GetMapping("/projects/{name}/imports/{id}")
    public com.rreganjr.requel.service.api.dto.ImportSessionDto getImportSession(
            @PathVariable String name, @PathVariable Long id) {
        return queryGateway.getImportSession(name, id);
    }

    /** Issue #273: every source and reference of the project, with precedence. */
    @GetMapping("/projects/{name}/sources")
    public com.rreganjr.requel.service.api.dto.ProjectSourcesDto listSources(
            @PathVariable String name) {
        return queryGateway.listSources(name);
    }

    /** Issue #273: which of two sources wins. */
    @GetMapping("/projects/{name}/sources/compare")
    public com.rreganjr.requel.service.api.dto.SourceComparisonDto compareSources(
            @PathVariable String name, @RequestParam String system,
            @RequestParam String externalId, @RequestParam String otherSystem,
            @RequestParam String otherExternalId) {
        return queryGateway.compareSources(name, system, externalId, otherSystem,
                otherExternalId);
    }

    /** Issue #272: which sources an entity came from. */
    @GetMapping("/projects/{name}/entity/sources")
    public List<com.rreganjr.requel.service.api.dto.EntitySourceLinkDto> getEntitySources(
            @PathVariable String name, @RequestParam String entityType,
            @RequestParam long entityId) {
        return queryGateway.getEntitySources(name, entityType, entityId);
    }

    /** Issue #274: the project's whole normative content; {@code annotations} is none, open or all. */
    @GetMapping("/projects/{name}/content")
    public com.rreganjr.requel.service.api.dto.ProjectContentDto getProjectContent(
            @PathVariable String name, @RequestParam(required = false) String annotations) {
        return queryGateway.getProjectContent(name, annotations);
    }

    /** Issue #580: the project's lean model; {@code entityTypes} narrows it. */
    @GetMapping("/projects/{name}/model")
    public com.rreganjr.requel.service.api.dto.ProjectModelDto getProjectModel(
            @PathVariable String name, @RequestParam(required = false) String entityTypes) {
        return queryGateway.getProjectModel(name, entityTypes);
    }

    /** Issue #338: {@code minSeverity} narrows the context's open issues only. */
    @GetMapping("/projects/{name}/context")
    public Map<String, Object> getProjectContext(@PathVariable String name,
            @RequestParam(required = false) String minSeverity) {
        return queryGateway.getProjectContext(name,
                IssueSeverity.parseMinimum("minSeverity", minSeverity));
    }
}
