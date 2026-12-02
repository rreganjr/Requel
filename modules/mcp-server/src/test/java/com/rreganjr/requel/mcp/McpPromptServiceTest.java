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
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.gateway.GatewayResult;

import io.modelcontextprotocol.spec.McpSchema;

/** Issue #508: the MCP prompts. */
class McpPromptServiceTest {

	private final ObjectMapper objectMapper = new ObjectMapper();

	private McpPromptService readOnly() {
		return new McpPromptService(new McpReadService(new StubProjectQueryGateway(), objectMapper));
	}

	private McpPromptService withWrites() {
		McpWriteService writes = new McpWriteService(
				request -> new GatewayResult(request.commandType(), null),
				McpTestCatalog.sample(), objectMapper, true);
		return new McpPromptService(new McpReadService(new StubProjectQueryGateway(), writes,
				McpRateLimiter.NOOP, objectMapper));
	}

	@Test
	void ingestDocumentAndReverseEngineerAreOfferedOnlyWithTheWriteTools() {
		assertThat(withWrites().prompts()).extracting(McpSchema.Prompt::name)
				.containsExactly("review-project", "ingest-document", "emit-ticket",
						"reverse-engineer-feature");
		assertThat(readOnly().prompts()).extracting(McpSchema.Prompt::name)
				.containsExactly("review-project", "emit-ticket");
	}

	@Test
	void everyPromptTakesTheProjectAndDescribesItself() {
		for (McpSchema.Prompt prompt : withWrites().prompts()) {
			assertThat(prompt.description()).isNotBlank();
			assertThat(prompt.arguments()).anySatisfy(a -> {
				assertThat(a.name()).isEqualTo("projectName");
				assertThat(a.required()).isTrue();
			});
		}
		assertThat(withWrites().prompts().get(1).arguments()).extracting(McpSchema.PromptArgument::name)
				.containsExactly("projectName", "sourceTitle");
	}

	@Test
	void getFillsInTheArgumentsAndNamesTheTools() {
		String review = text(readOnly().get("review-project", Map.of("projectName", "Live rooms")));
		assertThat(review).contains("\"Live rooms\"").contains("getProjectContent")
				.contains("getOpenIssues").contains("draftAnnotation").doesNotContain("{{");

		String ingest = text(withWrites().get("ingest-document",
				Map.of("projectName", "Live rooms", "sourceTitle", "RFP v3")));
		assertThat(ingest).contains("\"RFP v3\"").contains("upsertGoalFromRequirement")
				.contains("UpsertFromSource").contains("CONFLICT").doesNotContain("{{");

		String ticket = text(readOnly().get("emit-ticket", Map.of("projectName", "Live rooms")));
		assertThat(ticket).contains("runReport").contains("ticket-markdown")
				.contains("getOpenIssues").doesNotContain("{{");
	}

	@Test
	void reverseEngineerFeatureFillsInItsArgumentsAndNamesTheToolsAndRules() {
		McpSchema.Prompt prompt = withWrites().prompts().get(3);
		assertThat(prompt.arguments()).extracting(McpSchema.PromptArgument::name)
				.containsExactly("projectName", "featureTag", "codePath", "issueSource");
		assertThat(prompt.arguments()).extracting(McpSchema.PromptArgument::required)
				.containsExactly(true, true, true, false);

		String text = text(withWrites().get("reverse-engineer-feature", Map.of("projectName",
				"Requel MCP", "featureTag", "feature: mcp", "codePath", "modules/mcp-server")));
		assertThat(text).contains("\"Requel MCP\"").contains("\"feature: mcp\"")
				.contains("git log --format=%B -- modules/mcp-server").contains("Closes #n")
				.contains("getProjectContent").contains("UpsertFromSource").contains("`PATH`")
				.contains("`URL`").contains("AssignTag").contains("EditGoalRelation")
				.contains("ResolveIssue").contains("AddSourceAuthority").contains("`CITES`")
				.contains("\"constraint\"").contains("through github")
				.doesNotContain("{{");
	}

	@Test
	void issueSourceDefaultsToGithubAndTakesAGivenValue() {
		Map<String, Object> args = new java.util.HashMap<>(Map.of("projectName", "P",
				"featureTag", "feature: x", "codePath", "src", "issueSource", "  "));
		assertThat(text(withWrites().get("reverse-engineer-feature", args))).contains("through github");
		args.put("issueSource", "the Jira connector");
		assertThat(text(withWrites().get("reverse-engineer-feature", args)))
				.contains("through the Jira connector").doesNotContain("through github");
	}

	@Test
	void aMissingArgumentOrUnknownPromptIsRefused() {
		assertThatThrownBy(() -> readOnly().get("review-project", Map.of()))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("The prompt review-project needs projectName.");
		assertThatThrownBy(() -> readOnly().get("ingest-document", Map.of("projectName", "P",
				"sourceTitle", "S"))).isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("No prompt ingest-document; there are review-project, emit-ticket.");
		assertThatThrownBy(() -> withWrites().get("ingest-document", Map.of("projectName", "P",
				"sourceTitle", " "))).isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("The prompt ingest-document needs sourceTitle.");
		assertThatThrownBy(() -> withWrites().get("reverse-engineer-feature",
				Map.of("projectName", "P", "featureTag", "t"))).isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("The prompt reverse-engineer-feature needs codePath.");
	}

	private static String text(McpSchema.GetPromptResult result) {
		assertThat(result.messages()).hasSize(1);
		assertThat(result.messages().get(0).role()).isEqualTo(McpSchema.Role.USER);
		return ((McpSchema.TextContent) result.messages().get(0).content()).text();
	}

}
