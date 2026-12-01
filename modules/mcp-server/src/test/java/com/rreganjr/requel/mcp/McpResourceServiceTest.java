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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import io.modelcontextprotocol.spec.McpSchema;

/** Issue #508: the MCP resources, each the same data as its tool. */
class McpResourceServiceTest {

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final McpReadService readService = new McpReadService(new StubProjectQueryGateway(),
			objectMapper);
	private final McpResourceService resources = new McpResourceService(readService, objectMapper);

	@Test
	void theTemplatesAreThePerProjectResources() {
		assertThat(resources.templates()).extracting(McpSchema.ResourceTemplate::uriTemplate)
				.containsExactly("requel://projects/{projectName}/content",
						"requel://projects/{projectName}/glossary",
						"requel://projects/{projectName}/open-issues",
						"requel://projects/{projectName}/reports/{generator}");
		assertThat(resources.templates()).allSatisfy(t -> assertThat(t.description()).isNotBlank());
		assertThat(resources.index().uri()).isEqualTo("requel://projects");
	}

	@Test
	void eachResourceIsTheSameDataAsItsTool() {
		assertThat(read("requel://projects/Sample/content"))
				.isEqualTo(tool("getProjectContent", "{\"projectName\":\"Sample\"}"));
		assertThat(read("requel://projects/Sample/glossary"))
				.isEqualTo(tool("getGlossary", "{\"projectName\":\"Sample\"}"));
		assertThat(read("requel://projects/Sample/open-issues"))
				.isEqualTo(tool("getOpenIssues", "{\"projectName\":\"Sample\"}"));
		assertThat(contents("requel://projects/Sample/content").mimeType()).isEqualTo("application/json");
	}

	@Test
	void aReportIsItsTextWithItsMediaType() {
		McpSchema.TextResourceContents report = contents("requel://projects/Live%20rooms/reports/gherkin");
		assertThat(report.mimeType()).isEqualTo("text/x-gherkin");
		assertThat(report.text()).isEqualTo("# gherkin {}\nFeature: Live rooms\n");
		assertThat(report.uri()).isEqualTo("requel://projects/Live%20rooms/reports/gherkin");
	}

	@Test
	void aPlusInAProjectNameIsAPlusNotASpace() {
		assertThat(contents("requel://projects/C%2B%2B%20tools/reports/reqif").text())
				.contains("Feature: C++ tools");
		assertThat(contents("requel://projects/a+b/reports/reqif").text()).contains("Feature: a+b");
	}

	@Test
	void theIndexListsTheCallersProjectsWithTheirUris() throws Exception {
		JsonNode index = objectMapper.readTree(read("requel://projects"));
		JsonNode sample = index.path("projects").get(0);
		assertThat(sample.path("name").asText()).isEqualTo("Sample");
		assertThat(sample.path("content").asText()).isEqualTo("requel://projects/Sample/content");
		assertThat(sample.path("openIssues").asText()).isEqualTo("requel://projects/Sample/open-issues");
		assertThat(sample.path("reports").path("reqif").asText())
				.isEqualTo("requel://projects/Sample/reports/reqif");
		assertThat(index.path("projects")).hasSize(1);
	}

	@Test
	void anUnknownUriIsRefused() {
		for (String uri : List.of("requel://projects/Sample/goals", "requel://elsewhere",
				"requel://projects/Sample/reports/")) {
			assertThatThrownBy(() -> resources.read(uri)).isInstanceOf(McpInvalidParamsException.class)
					.hasMessageStartingWith("No resource " + uri);
		}
	}

	private String read(String uri) {
		return contents(uri).text();
	}

	private McpSchema.TextResourceContents contents(String uri) {
		McpSchema.ReadResourceResult result = resources.read(uri);
		assertThat(result.contents()).hasSize(1);
		return (McpSchema.TextResourceContents) result.contents().get(0);
	}

	private String tool(String name, String arguments) {
		try {
			com.fasterxml.jackson.databind.node.ObjectNode params = objectMapper.createObjectNode()
					.put("name", name);
			params.set("arguments", objectMapper.readTree(arguments));
			return ((McpTextContent) ((List<?>) readService.callTool(params).get("content")).get(0)).text();
		} catch (Exception e) {
			throw new AssertionError(e);
		}
	}
}
