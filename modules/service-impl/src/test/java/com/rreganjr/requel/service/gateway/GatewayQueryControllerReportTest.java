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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.AnnotationsDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.ProjectContentDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import com.rreganjr.requel.service.api.dto.ReportOutputDto;
import com.rreganjr.requel.service.config.ApiExceptionHandler;
import com.rreganjr.requel.service.query.ProjectQueryController;

/** #496: the gateway's report-run read passes the parameters on and maps the failures. */
class GatewayQueryControllerReportTest {

	private String generatorSeen;
	private Map<String, String> parametersSeen;
	private RuntimeException failWith;

	private final QueryGateway gateway = new QueryGateway() {
		@Override
		public ReportOutputDto runReport(String n, String generator, Map<String, String> parameters) {
			generatorSeen = generator;
			parametersSeen = parameters;
			if (failWith != null) {
				throw failWith;
			}
			return new ReportOutputDto("Gherkin Features", "text/x-gherkin", ".feature",
					"Feature: " + n + "\n");
		}

		@Override public List<ProjectDto> listProjects() { return List.of(); }
		@Override public ProjectDto getProject(String n) { return null; }
		@Override public List<ProjectTreeNodeDto> getProjectTree(String n) { return List.of(); }
		@Override public List<GlossaryTermDto> getGlossaryTerms(String n) { return List.of(); }
		@Override public List<com.rreganjr.requel.service.api.dto.OpenIssueDto> getOpenIssues(
				String n, com.rreganjr.requel.annotation.IssueSeverity min) { return List.of(); }
		@Override public AnnotationsDto getAnnotations(String n, String t, long id) { return null; }
		@Override public Object getEntity(String n, String t, long id) { return null; }
		@Override public Map<String, List<EntityReferenceDto>> getEntityNeighbors(String n,
				String t, long id) { return Map.of(); }
		@Override public List<com.rreganjr.requel.service.api.dto.ProjectSearchResultDto>
				searchProjectEntities(String n, String q, String t, Integer o, Integer l) {
			return List.of(); }
		@Override public Map<String, Object> getProjectContext(String n,
				com.rreganjr.requel.annotation.IssueSeverity min) { return Map.of(); }
		@Override public ProjectContentDto getProjectContent(String n, String a) { return null; }
	};

	private final MockMvc mvc = MockMvcBuilders
			.standaloneSetup(new GatewayQueryController(gateway))
			.setControllerAdvice(new ApiExceptionHandler())
			.build();

	@Test
	void theParametersReachTheGateway() throws Exception {
		mvc.perform(get("/api/gateway/query/projects/Demo/reports/gherkin/run").param("tag", "smoke"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fileExtension").value(".feature"))
				.andExpect(jsonPath("$.content").value("Feature: Demo\n"));
		assertThat(generatorSeen).isEqualTo("gherkin");
		assertThat(parametersSeen).containsExactly(Map.entry("tag", "smoke"));
	}

	@Test
	void aParameterGivenTwiceIsA400() throws Exception {
		mvc.perform(get("/api/gateway/query/projects/Demo/reports/gherkin/run")
						.param("tag", "a").param("tag", "b"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.message").value("The parameter tag must be given once."));
		assertThat(generatorSeen).isNull();
	}

	@Test
	void aMissingGeneratorIsA404NamingTheOnesThereAre() throws Exception {
		failWith = new ProjectQueryController.NoSuchReportGeneratorException(
				"The project Demo has no report generator cucumber; it has Gherkin Features.");
		mvc.perform(get("/api/gateway/query/projects/Demo/reports/cucumber/run"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.message").value(
						"The project Demo has no report generator cucumber; it has Gherkin Features."));
	}

	@Test
	void aFailedReportIsA422WithItsReason() throws Exception {
		failWith = new com.rreganjr.requel.project.exception.ReportGenerationException(
				"Report \"Gherkin Features\" failed: no such step.");
		mvc.perform(get("/api/gateway/query/projects/Demo/reports/gherkin/run"))
				.andExpect(status().isUnprocessableEntity())
				.andExpect(jsonPath("$.error").value("REPORT_FAILED"));
	}
}
