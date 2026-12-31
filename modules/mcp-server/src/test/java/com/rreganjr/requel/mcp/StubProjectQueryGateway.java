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
package com.rreganjr.requel.mcp;

import java.util.List;
import java.util.Map;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import com.rreganjr.requel.service.api.dto.AnnotationsDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.GoalDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;

class StubProjectQueryGateway implements QueryGateway {

	@Override
	public ServerInfoDto getServerInfo() {
		return new ServerInfoDto("2.2.0", "8f67ab9", null, null);
	}

	/** #514. */
	String lastDomainKey;

	@Override
	public List<com.rreganjr.requel.service.api.dto.DomainSummaryDto> listDomains() {
		return List.of(new com.rreganjr.requel.service.api.dto.DomainSummaryDto("web-application",
				"Web Application", "A starter for a website", 2, 12, 4, false, 5, 2));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.DomainDto getDomain(String key) {
		lastDomainKey = key;
		var none = new com.rreganjr.requel.service.api.dto.DomainDto.DomainEntitiesDto(List.of(),
				List.of(), List.of(), List.of(), List.of(), List.of());
		var goal = new com.rreganjr.requel.service.api.dto.DomainDto.DomainEntityDto(7L, "GOAL",
				"Live within the plan", null, List.of("constraint"), List.of());
		var adds = new com.rreganjr.requel.service.api.dto.DomainDto.DomainEntitiesDto(List.of(goal),
				List.of(), List.of(), List.of(), List.of(), List.of());
		var option = new com.rreganjr.requel.service.api.dto.DomainDto.DomainOptionDto(2L,
				"A site builder", adds, List.of());
		var question = new com.rreganjr.requel.service.api.dto.DomainDto.DomainQuestionDto(1L,
				"Self-hosted or a site builder?", "HIGH", List.of(option));
		return new com.rreganjr.requel.service.api.dto.DomainDto(key, "Web Application", null, 2,
				none, List.of(question));
	}

	@Override
	public List<ProjectDto> listProjects() {
		return List.of(project());
	}

	@Override
	public ProjectDto getProject(String projectName) {
		return project();
	}

	@Override
	public List<ProjectTreeNodeDto> getProjectTree(String projectName) {
		return List.of(new ProjectTreeNodeDto("Goals", "Goals",
				List.of(new ProjectTreeNodeDto(10L, "Goals", "Improve login"))));
	}

	@Override
	public List<GlossaryTermDto> getGlossaryTerms(String projectName) {
		return List.of();
	}

	/** #338: the last minimum severity asked for, so a test can see it passed through. */
	IssueSeverity minSeveritySeen;

	/** One MEDIUM issue; #338: filtered by the minimum like the real read. */
	@Override
	public List<OpenIssueDto> getOpenIssues(String projectName, IssueSeverity minSeverity) {
		minSeveritySeen = minSeverity;
		if (!IssueSeverity.atLeast(IssueSeverity.MEDIUM, minSeverity)) {
			return List.of();
		}
		return List.of(new OpenIssueDto(5L, "What is the SLA?", true, "MEDIUM", "Goal", 10L,
				"Improve login", null, false, "GO-7Q2K9M"));
	}

	@Override
	public AnnotationsDto getAnnotations(String projectName, String entityType, long entityId) {
		return new AnnotationsDto(List.of(), List.of());
	}

	@Override
	public Object getEntity(String projectName, String entityType, long entityId) {
		return new GoalDto(entityId, 1, "Improve login", "Make login faster", "admin",
				List.of(), List.of(), List.of());
	}

	@Override
	public Map<String, List<EntityReferenceDto>> getEntityNeighbors(String projectName,
			String entityType, long entityId) {
		return Map.of("referencedBy",
				List.of(new EntityReferenceDto("Story", 20L, "Login story")));
	}

	@Override
	public List<com.rreganjr.requel.service.api.dto.ProjectSearchResultDto> searchProjectEntities(
			String projectName, String query, String entityType, Integer offset, Integer limit) {
		lastSearch = java.util.Arrays.asList(projectName, query, entityType, offset, limit);
		return List.of(new com.rreganjr.requel.service.api.dto.ProjectSearchResultDto("Goal", 10L,
				"Improve login", "name", "Improve login", 8, 5, null, null, null, null));
	}

	/** #504: the arguments of the last search. */
	List<Object> lastSearch;

	/** #500: the arguments of the last diff. */
	List<Object> lastDiff;

	@Override
	public com.rreganjr.requel.service.api.dto.EntityReferenceDto getEntityByKey(String projectName,
			String key) {
		return new com.rreganjr.requel.service.api.dto.EntityReferenceDto("Goal", 10L, "Improve login",
				key.toUpperCase());
	}

	/** #575: echoes its arguments, so a test sees what reached the gateway. */
	@Override
	public com.rreganjr.requel.service.api.dto.DiagramDto getDiagram(String projectName, String type,
			String useCase, Long scenarioId, String goal, Integer depth, String system, String format) {
		return new com.rreganjr.requel.service.api.dto.DiagramDto(type, format, projectName,
				"useCase=" + useCase + " scenarioId=" + scenarioId + " goal=" + goal + " depth=" + depth
						+ (system == null ? "" : " system=" + system));
	}

	/** #496: echoes the generator and its parameters, so a test sees what reached the gateway. */
	@Override
	public com.rreganjr.requel.service.api.dto.ReportOutputDto runReport(String projectName,
			String generator, Map<String, String> parameters) {
		return new com.rreganjr.requel.service.api.dto.ReportOutputDto("Gherkin Features",
				"text/x-gherkin", ".feature", "# " + generator + " " + new java.util.TreeMap<>(parameters)
						+ "\nFeature: " + projectName + "\n");
	}

	@Override
	public List<com.rreganjr.requel.service.api.dto.BaselineDto> listBaselines(String projectName) {
		return List.of(new com.rreganjr.requel.service.api.dto.BaselineDto(3L, "Signed off", "MANUAL",
				"Ron", new java.util.Date(0), "abc123abc123", 900L, "ron", null));
	}

	@Override
	public List<com.rreganjr.requel.service.api.dto.ImportSessionDto> listImportSessions(
			String projectName) {
		return List.of(importSession(5L, List.of()));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.ImportSessionDto getImportSession(String projectName,
			Long sessionId) {
		return importSession(sessionId, List.of(new com.rreganjr.requel.service.api.dto.ImportCandidateDto(
				11L, 0, "Goal", "Loans end on time", Map.of("name", "Loans end on time"), null,
				"Goal:loans end on time", "Tools come back on time", true, null, null, null,
				"PENDING", null, null, null, null, false)));
	}

	private static com.rreganjr.requel.service.api.dto.ImportSessionDto importSession(Long id,
			List<com.rreganjr.requel.service.api.dto.ImportCandidateDto> candidates) {
		return new com.rreganjr.requel.service.api.dto.ImportSessionDto(id, "Sample", "Tool library",
				"library.md", "text/markdown", "READY", null, "Ron", new java.util.Date(0),
				new java.util.Date(0), 1, 0, 0, 1, List.of(), candidates, "EXTRACT");
	}

	@Override
	public com.rreganjr.requel.service.api.dto.BaselineDiffDto diffBaselines(String projectName,
			Long from, String to) {
		lastDiff = java.util.Arrays.asList(projectName, from, to);
		return new com.rreganjr.requel.service.api.dto.BaselineDiffDto(
				new com.rreganjr.requel.service.api.dto.BaselineDiffDto.BaselineRefDto(from, "Signed off",
						new java.util.Date(0)),
				null,
				List.of(new com.rreganjr.requel.service.api.dto.BaselineDiffDto.EntityChangeDto("Goal", 10L,
						"Improve login", "ADDED", List.of(), List.of(), List.of(), List.of(), null, null,
						"GO-7Q2K9M")),
				List.of());
	}

	/** #497: one goal no story or use case realizes, and its gap; #586 echoes kinds in the name. */
	@Override
	public com.rreganjr.requel.service.api.dto.TraceabilityDto getTraceability(String projectName,
			String kinds) {
		var goal = new com.rreganjr.requel.service.api.dto.EntityReferenceDto("Goal", 10L, "Improve login");
		return new com.rreganjr.requel.service.api.dto.TraceabilityDto(
				List.of(new com.rreganjr.requel.service.api.dto.GoalTraceDto(10L,
						"Improve login" + (kinds == null ? "" : " kinds=" + kinds), false,
						List.of(), List.of(), List.of(), List.of())),
				List.of(new com.rreganjr.requel.service.api.dto.TraceGapDto(
						com.rreganjr.requel.service.api.dto.TraceGapDto.GOAL_NOT_REALIZED, goal)));
	}

	/** Issue #272: no source has been recorded in the stub project. */
	@Override
	public com.rreganjr.requel.service.api.dto.SourceEntitiesDto findEntitiesBySource(
			String projectName, String system, String externalId, String fragment) {
		return null;
	}

	@Override
	public Map<String, Object> getProjectContext(String projectName, IssueSeverity minSeverity) {
		return Map.of("project", project(), "tree", getProjectTree(projectName),
				"glossary", getGlossaryTerms(projectName), "openIssues",
				getOpenIssues(projectName, minSeverity));
	}

	/** #580: one goal, so a test can see the read went through. */
	@Override
	public com.rreganjr.requel.service.api.dto.ProjectModelDto getProjectModel(String projectName,
			String entityTypes) {
		return new com.rreganjr.requel.service.api.dto.ProjectModelDto(
				new com.rreganjr.requel.service.api.dto.ProjectModelDto.ProjectModel(projectName, null),
				0, 400000, List.of(new com.rreganjr.requel.service.api.dto.ProjectModelDto.GoalModel(
						11L, "GO-STUB01", "Stub goal", "Stub goal text", List.of(), List.of())),
				null, null, null, null, null);
	}

	/** #274: echoes the mode it was asked for ("ALL" when absent) so a test can see it passed. */
	@Override
	public com.rreganjr.requel.service.api.dto.ProjectContentDto getProjectContent(
			String projectName, String annotations) {
		return new com.rreganjr.requel.service.api.dto.ProjectContentDto(project(),
				annotations == null ? "ALL" : annotations.toUpperCase(java.util.Locale.ROOT), 0,
				400000, List.of(), List.of(new com.rreganjr.requel.service.api.dto.GoalContentDto(
						11L, 0, "Stub goal", "Stub goal text", List.of(), List.of(),
						new com.rreganjr.requel.service.api.dto.AnnotationsDto(List.of(),
								List.of()))),
				List.of(), List.of(), List.of(), List.of(), List.of(), List.of());
	}

	private ProjectDto project() {
		return new ProjectDto(1L, 2, "Sample", "A sample project", "Requel", "admin",
				"ACTIVE", 1, 2, 3, 4, 5, 6, 9, 7, 8, 0, false);
	}
}
