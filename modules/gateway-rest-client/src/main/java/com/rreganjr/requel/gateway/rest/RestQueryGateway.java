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
package com.rreganjr.requel.gateway.rest;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.ProjectContentTooLargeException;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import com.rreganjr.requel.service.api.dto.AnnotationsDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.ProjectSearchResultDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.ProjectContentDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import java.util.List;
import java.util.Map;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * REST-backed {@link QueryGateway}: the read side of {@code gateway-rest-client}, calling the
 * {@code /api/gateway/query/**} facade (which delegates to the in-process query gateway, so read
 * authorization is enforced server-side exactly as in the UI). Front-ends such as {@code requel-cli}
 * consume the same {@link QueryGateway} contract regardless of in-process vs. REST.
 *
 * <p>The interface declares no checked exceptions; on an HTTP error the underlying
 * {@link RestClient} throws {@link org.springframework.web.client.RestClientResponseException}
 * (unchecked), which a front-end can map to an exit code / message.
 */
public class RestQueryGateway implements QueryGateway {

    private static final String BASE = "/api/gateway/query";

    private final RestClient http;

    public RestQueryGateway(String baseUrl, BearerTokenSource tokenSource) {
        this(RestClients.bearer(baseUrl, tokenSource));
    }

    /** For tests: inject a preconfigured (e.g. MockRestServiceServer-bound) client. */
    RestQueryGateway(RestClient http) {
        this.http = http;
    }

    /** Issue #449. */
    @Override
    public ServerInfoDto getServerInfo() {
        return http.get().uri(BASE + "/server-info").retrieve().body(ServerInfoDto.class);
    }

    @Override
    public List<ProjectDto> listProjects() {
        return http.get().uri(BASE + "/projects")
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public ProjectDto getProject(String projectName) {
        return http.get().uri(BASE + "/projects/{name}", projectName)
                .retrieve().body(ProjectDto.class);
    }

    @Override
    public List<ProjectTreeNodeDto> getProjectTree(String projectName) {
        return http.get().uri(BASE + "/projects/{name}/tree", projectName)
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public List<GlossaryTermDto> getGlossaryTerms(String projectName) {
        return http.get().uri(BASE + "/projects/{name}/glossary", projectName)
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public List<OpenIssueDto> getOpenIssues(String projectName, IssueSeverity minSeverity) {
        return http.get().uri(withMinSeverity(BASE + "/projects/{name}/open-issues", minSeverity),
                        projectName, minSeverity == null ? null : minSeverity.name())
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public AnnotationsDto getAnnotations(String projectName, String entityType, long entityId) {
        return http.get()
                .uri(BASE + "/projects/{name}/annotations?entityType={type}&entityId={id}",
                        projectName, entityType, entityId)
                .retrieve().body(AnnotationsDto.class);
    }

    @Override
    public com.rreganjr.requel.service.api.dto.ExternalSourceDto getSource(String projectName,
            String system, String externalId) {
        return http.get()
                .uri(BASE + "/projects/{name}/source?system={system}&externalId={externalId}",
                        projectName, system, externalId)
                .retrieve().body(com.rreganjr.requel.service.api.dto.ExternalSourceDto.class);
    }

    @Override
    public com.rreganjr.requel.service.api.dto.SourceEntitiesDto findEntitiesBySource(
            String projectName, String system, String externalId, String fragment) {
        return http.get()
                .uri(fragment == null
                        ? BASE + "/projects/{name}/source/entities?system={system}"
                                + "&externalId={externalId}"
                        : BASE + "/projects/{name}/source/entities?system={system}"
                                + "&externalId={externalId}&fragment={fragment}",
                        projectName, system, externalId, fragment)
                .retrieve().body(com.rreganjr.requel.service.api.dto.SourceEntitiesDto.class);
    }

    @Override
    public com.rreganjr.requel.service.api.dto.TraceabilityDto getTraceability(String projectName,
            String kinds) {
        return http.get().uri(builder -> {
                    Map<String, Object> variables = new java.util.HashMap<>();
                    variables.put("name", projectName);
                    builder.path(BASE + "/projects/{name}/traceability");
                    if (kinds != null && !kinds.isBlank()) {
                        builder.queryParam("kinds", "{kinds}");
                        variables.put("kinds", kinds);
                    }
                    return builder.build(variables);
                })
                .retrieve().body(com.rreganjr.requel.service.api.dto.TraceabilityDto.class);
    }

    /** #575: optional arguments go on the query string only when given. */
    @Override
    public com.rreganjr.requel.service.api.dto.DiagramDto getDiagram(String projectName, String type,
            String useCase, Long scenarioId, String goal, Integer depth, String system, String format) {
        return http.get().uri(builder -> {
                    Map<String, Object> variables = new java.util.HashMap<>();
                    variables.put("name", projectName);
                    variables.put("type", type);
                    builder.path(BASE + "/projects/{name}/diagrams/{type}");
                    if (useCase != null) {
                        builder.queryParam("useCase", "{useCase}");
                        variables.put("useCase", useCase);
                    }
                    if (scenarioId != null) {
                        builder.queryParam("scenarioId", "{scenarioId}");
                        variables.put("scenarioId", scenarioId);
                    }
                    if (goal != null) {
                        builder.queryParam("goal", "{goal}");
                        variables.put("goal", goal);
                    }
                    if (depth != null) {
                        builder.queryParam("depth", "{depth}");
                        variables.put("depth", depth);
                    }
                    if (system != null) {
                        builder.queryParam("system", "{system}");
                        variables.put("system", system);
                    }
                    if (format != null) {
                        builder.queryParam("format", "{format}");
                        variables.put("format", format);
                    }
                    return builder.build(variables);
                })
                .retrieve().body(com.rreganjr.requel.service.api.dto.DiagramDto.class);
    }

    @Override
    public com.rreganjr.requel.service.api.dto.EntityReferenceDto getEntityByKey(
            String projectName, String key) {
        return http.get().uri(BASE + "/projects/{name}/entities/by-key/{key}", projectName, key)
                .retrieve().body(com.rreganjr.requel.service.api.dto.EntityReferenceDto.class);
    }

    /** #496: the generator's parameters go on the query string, encoded. */
    @Override
    public com.rreganjr.requel.service.api.dto.ReportOutputDto runReport(String projectName,
            String generator, Map<String, String> parameters) {
        return http.get().uri(builder -> {
                    // Names and values both go in as variables, so neither is read as a template.
                    Map<String, Object> variables = new java.util.HashMap<>();
                    variables.put("name", projectName);
                    variables.put("generator", generator);
                    builder.path(BASE + "/projects/{name}/reports/{generator}/run");
                    if (parameters != null) {
                        int i = 0;
                        for (Map.Entry<String, String> parameter : parameters.entrySet()) {
                            builder.queryParam("{n" + i + "}", "{v" + i + "}");
                            variables.put("n" + i, parameter.getKey());
                            variables.put("v" + i, parameter.getValue() == null ? "" : parameter.getValue());
                            i++;
                        }
                    }
                    return builder.build(variables);
                })
                .retrieve().body(com.rreganjr.requel.service.api.dto.ReportOutputDto.class);
    }

    @Override
    public java.util.List<com.rreganjr.requel.service.api.dto.DomainSummaryDto> listDomains() {
        return http.get().uri(BASE + "/domains")
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public com.rreganjr.requel.service.api.dto.DomainDto getDomain(String key) {
        return http.get().uri(BASE + "/domains/{key}", key)
                .retrieve().body(com.rreganjr.requel.service.api.dto.DomainDto.class);
    }

    @Override
    public java.util.List<com.rreganjr.requel.service.api.dto.BaselineDto> listBaselines(
            String projectName) {
        return http.get().uri(BASE + "/projects/{name}/baselines", projectName)
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public com.rreganjr.requel.service.api.dto.BaselineDiffDto diffBaselines(String projectName,
            Long from, String to) {
        if (to == null || to.isBlank()) {
            return http.get().uri(BASE + "/projects/{name}/baselines/diff?from={from}",
                            projectName, from)
                    .retrieve().body(com.rreganjr.requel.service.api.dto.BaselineDiffDto.class);
        }
        return http.get().uri(BASE + "/projects/{name}/baselines/diff?from={from}&to={to}",
                        projectName, from, to)
                .retrieve().body(com.rreganjr.requel.service.api.dto.BaselineDiffDto.class);
    }

    /**
     * #649: streamed, not read into memory. An IOException is {@code out}'s; losing the server is a
     * ResourceAccessException, as for the other reads.
     */
    @Override
    public void exportBaselineHistory(String projectName, java.io.OutputStream out)
            throws java.io.IOException {
        try {
            http.get().uri(BASE + "/projects/{name}/baselines/archive", projectName)
                    .exchange((request, response) -> {
                        if (response.getStatusCode().isError()) {
                            throw new RestClientResponseException(
                                    response.getStatusCode() + " " + response.getStatusText(),
                                    response.getStatusCode(), response.getStatusText(),
                                    response.getHeaders(), response.getBody().readAllBytes(), null);
                        }
                        byte[] buffer = new byte[8192];
                        for (int read; (read = response.getBody().read(buffer)) >= 0;) {
                            try {
                                out.write(buffer, 0, read);
                            } catch (java.io.IOException e) {
                                throw new java.io.UncheckedIOException(e);
                            }
                        }
                        return null;
                    });
        } catch (java.io.UncheckedIOException e) {
            throw e.getCause();
        }
    }

    @Override
    public java.util.List<com.rreganjr.requel.service.api.dto.ImportSessionDto> listImportSessions(
            String projectName) {
        return http.get().uri(BASE + "/projects/{name}/imports", projectName)
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public com.rreganjr.requel.service.api.dto.ImportSessionDto getImportSession(String projectName,
            Long sessionId) {
        return http.get().uri(BASE + "/projects/{name}/imports/{id}", projectName, sessionId)
                .retrieve().body(com.rreganjr.requel.service.api.dto.ImportSessionDto.class);
    }

    @Override
    public com.rreganjr.requel.service.api.dto.ProjectSourcesDto listSources(String projectName) {
        return http.get().uri(BASE + "/projects/{name}/sources", projectName)
                .retrieve().body(com.rreganjr.requel.service.api.dto.ProjectSourcesDto.class);
    }

    @Override
    public com.rreganjr.requel.service.api.dto.SourceComparisonDto compareSources(
            String projectName, String system, String externalId, String otherSystem,
            String otherExternalId) {
        return http.get()
                .uri(BASE + "/projects/{name}/sources/compare?system={system}"
                        + "&externalId={externalId}&otherSystem={otherSystem}"
                        + "&otherExternalId={otherExternalId}",
                        projectName, system, externalId, otherSystem, otherExternalId)
                .retrieve().body(com.rreganjr.requel.service.api.dto.SourceComparisonDto.class);
    }

    @Override
    public List<com.rreganjr.requel.service.api.dto.EntitySourceLinkDto> getEntitySources(
            String projectName, String entityType, long entityId) {
        return http.get()
                .uri(BASE + "/projects/{name}/entity/sources?entityType={type}&entityId={id}",
                        projectName, entityType, entityId)
                .retrieve().body(new org.springframework.core.ParameterizedTypeReference<
                        List<com.rreganjr.requel.service.api.dto.EntitySourceLinkDto>>() {
                });
    }

    @Override
    public Object getEntity(String projectName, String entityType, long entityId) {
        return http.get()
                .uri(BASE + "/projects/{name}/entity?entityType={type}&entityId={id}",
                        projectName, entityType, entityId)
                .retrieve().body(Object.class);
    }

    @Override
    public Map<String, List<EntityReferenceDto>> getEntityNeighbors(String projectName,
            String entityType, long entityId) {
        return http.get()
                .uri(BASE + "/projects/{name}/entity/neighbors?entityType={type}&entityId={id}",
                        projectName, entityType, entityId)
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    /** #504: only the parameters given go on the query string. */
    @Override
    public List<ProjectSearchResultDto> searchProjectEntities(String projectName, String query,
            String entityType, Integer offset, Integer limit) {
        StringBuilder uri = new StringBuilder(BASE + "/projects/{name}/search?q={q}");
        Map<String, Object> vars = new java.util.HashMap<>();
        vars.put("name", projectName);
        vars.put("q", query);
        if (entityType != null && !entityType.isBlank()) {
            uri.append("&type={type}");
            vars.put("type", entityType);
        }
        if (offset != null) {
            uri.append("&offset={offset}");
            vars.put("offset", offset);
        }
        if (limit != null) {
            uri.append("&limit={limit}");
            vars.put("limit", limit);
        }
        return http.get().uri(uri.toString(), vars)
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    @Override
    public Map<String, Object> getProjectContext(String projectName, IssueSeverity minSeverity) {
        return http.get().uri(withMinSeverity(BASE + "/projects/{name}/context", minSeverity),
                        projectName, minSeverity == null ? null : minSeverity.name())
                .retrieve().body(new ParameterizedTypeReference<>() { });
    }

    /** Issue #338: the filter goes on the query string only when there is one. */
    private static String withMinSeverity(String uri, IssueSeverity minSeverity) {
        return minSeverity == null ? uri : uri + "?minSeverity={minSeverity}";
    }

    /**
     * Issue #274. A 422 {@code CONTENT_TOO_LARGE} comes back as
     * {@link ProjectContentTooLargeException} with the server's message, which names the overflow.
     */
    @Override
    public ProjectContentDto getProjectContent(String projectName, String annotations) {
        try {
            return http.get()
                    .uri(annotations == null
                                    ? BASE + "/projects/{name}/content"
                                    : BASE + "/projects/{name}/content?annotations={annotations}",
                            projectName, annotations)
                    .retrieve().body(ProjectContentDto.class);
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 422) {
                String message = contentTooLargeMessage(e);
                if (message != null) {
                    throw new ProjectContentTooLargeException(message);
                }
            }
            throw e;
        }
    }

    /** Issue #580: as {@link #getProjectContent}, a 422 over the cap comes back as the exception. */
    @Override
    public com.rreganjr.requel.service.api.dto.ProjectModelDto getProjectModel(String projectName,
            String entityTypes) {
        try {
            return http.get()
                    .uri(entityTypes == null
                                    ? BASE + "/projects/{name}/model"
                                    : BASE + "/projects/{name}/model?entityTypes={entityTypes}",
                            projectName, entityTypes)
                    .retrieve().body(com.rreganjr.requel.service.api.dto.ProjectModelDto.class);
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 422) {
                String message = contentTooLargeMessage(e);
                if (message != null) {
                    throw new ProjectContentTooLargeException(message);
                }
            }
            throw e;
        }
    }

    /** The server's message when the body is a {@code CONTENT_TOO_LARGE} error, else null. */
    private static String contentTooLargeMessage(RestClientResponseException e) {
        try {
            Map<?, ?> body = e.getResponseBodyAs(Map.class);
            if (body != null && ProjectContentTooLargeException.CODE.equals(body.get("error"))
                    && body.get("message") instanceof String message) {
                return message;
            }
        } catch (RuntimeException unreadable) {
            // not the expected shape: fall through to the plain HTTP error
        }
        return null;
    }
}
