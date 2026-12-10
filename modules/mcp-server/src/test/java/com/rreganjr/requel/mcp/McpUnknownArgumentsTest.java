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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.rreganjr.requel.gateway.AiReviewGateway;
import com.rreganjr.requel.gateway.GatewayResult;
import com.rreganjr.requel.service.api.dto.AiReviewDto;
import com.rreganjr.requel.service.api.dto.AiReviewRequestDto;

/**
 * Issue #580, a lockstep test over the whole tool catalog: the #383 spike called EditIssue with an
 * argument its schema doesn't have and got a NullPointerException message. Every tool now refuses
 * an argument not in its schema up front, naming it and listing the valid ones, and never refuses
 * one that is.
 */
class McpUnknownArgumentsTest {

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final McpReadService service = everyTool();

	@Test
	@SuppressWarnings("unchecked")
	void everyToolRefusesAnArgumentNotInItsSchema() {
		List<McpToolDescriptor> tools = tools();
		assertThat(tools).extracting(McpToolDescriptor::name)
				.contains("getProjectModel", "getProjectContent", "EditIssue", "runCommand",
						"getAiReview", "requestAiReview");
		for (McpToolDescriptor tool : tools) {
			Map<String, Object> properties = (Map<String, Object>) tool.inputSchema().get("properties");
			String valid = properties.isEmpty() ? "none"
					: String.join(", ", new TreeSet<>(properties.keySet()));
			ObjectNode params = call(tool.name());
			((ObjectNode) params.get("arguments")).put("notAnArgument", 1);
			assertThatThrownBy(() -> service.callTool(params)).as(tool.name())
					.isInstanceOf(McpInvalidParamsException.class)
					.hasMessage("Unknown argument \"notAnArgument\" for " + tool.name()
							+ ". Valid arguments: " + valid + ".");
		}
	}

	@Test
	@SuppressWarnings("unchecked")
	void noToolRefusesTheArgumentsItsSchemaNames() {
		List<String> refused = new ArrayList<>();
		for (McpToolDescriptor tool : tools()) {
			ObjectNode params = call(tool.name());
			Map<String, Object> properties = (Map<String, Object>) tool.inputSchema().get("properties");
			properties.keySet().forEach(name -> ((ObjectNode) params.get("arguments")).put(name, "x"));
			try {
				service.callTool(params);
			} catch (RuntimeException e) {
				// The values are nonsense, so the tool may fail; just never on the names.
				if (String.valueOf(e.getMessage()).startsWith("Unknown argument")) {
					refused.add(tool.name() + ": " + e.getMessage());
				}
			}
		}
		assertThat(refused).isEmpty();
	}

	@Test
	void severalUnknownArgumentsAreAllNamedSorted() {
		ObjectNode params = call("EditIssue");
		ObjectNode arguments = (ObjectNode) params.get("arguments");
		arguments.put("projectName", "Shop");
		arguments.put("annotatableEntityType", "Actor");
		arguments.put("annotatableEntityId", 3);
		assertThatThrownBy(() -> service.callTool(params))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageStartingWith("Unknown arguments \"annotatableEntityId\", \"annotatableEntityType\""
						+ " for EditIssue. Valid arguments: ")
				.hasMessageContaining("projectName");
	}

	@Test
	void anUnknownToolIsStillReportedAsUnknown() {
		ObjectNode params = call("notATool");
		((ObjectNode) params.get("arguments")).put("anything", 1);
		assertThatThrownBy(() -> service.callTool(params))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("notATool")
				.hasMessageNotContaining("Unknown argument");
	}

	private ObjectNode call(String name) {
		ObjectNode params = objectMapper.createObjectNode();
		params.put("name", name);
		params.putObject("arguments");
		return params;
	}

	@SuppressWarnings("unchecked")
	private List<McpToolDescriptor> tools() {
		return (List<McpToolDescriptor>) service.listTools().get("tools");
	}

	/** Reads, the sample write catalog and both AI review tools: every kind of tool there is. */
	private McpReadService everyTool() {
		McpWriteService writes = new McpWriteService(
				request -> new GatewayResult(request.commandType(), null), McpTestCatalog.sample(),
				objectMapper, true);
		McpReadService s = new McpReadService(new StubProjectQueryGateway(), writes,
				McpRateLimiter.NOOP, objectMapper);
		s.setAiReviewGateway(new AiReviewGateway() {
			@Override
			public AiReviewRequestDto requestReview(String projectName, String entityType,
					long entityId) {
				return new AiReviewRequestDto("run-1", null);
			}

			@Override
			public Optional<AiReviewDto> latestReview(String projectName, String entityType,
					long entityId, String taskType) {
				return Optional.empty();
			}
		});
		s.setAiEnabled(true);
		return s;
	}
}
