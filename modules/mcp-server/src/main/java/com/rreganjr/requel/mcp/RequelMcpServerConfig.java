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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.ai.mcp.customizer.McpServerCustomizer;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.modelcontextprotocol.server.McpServer;
import io.modelcontextprotocol.server.McpServerFeatures;
import io.modelcontextprotocol.spec.McpSchema;

import tools.jackson.databind.ObjectMapper;

/**
 * Registers Requel's MCP tools with the Spring AI MCP server (issue #69 Slice 4b). The Spring AI
 * MCP server boot starter auto-detects {@link ToolCallbackProvider} beans and serves them over the
 * Streamable HTTP transport (issue #98). We build the provider from the
 * {@link McpReadService#listTools()} surface so one tool implementation sits behind the transport.
 * <p>
 * Write tools appear only when {@code requel.gateway.write.enabled=true} (the descriptor list from
 * {@link McpReadService#listTools()} already reflects the flag). Per-stakeholder authorization and
 * the gateway allow/deny policy are enforced inside the gateways regardless of transport;
 * authentication is handled by the existing Spring Security/JWT chain because the MCP endpoints are
 * mounted under {@code /api/mcp/*}.
 */
@Configuration
public class RequelMcpServerConfig {

	@Bean
	public ToolCallbackProvider requelToolCallbackProvider(McpReadService toolService,
			McpCallAuditor auditor, ObjectMapper objectMapper) {
		List<ToolCallback> callbacks = new ArrayList<>();
		Object tools = toolService.listTools().get("tools");
		if (tools instanceof List<?> descriptors) {
			for (Object descriptor : descriptors) {
				if (descriptor instanceof McpToolDescriptor toolDescriptor) {
					callbacks.add(new RequelMcpToolCallback(toolDescriptor, toolService, auditor,
							objectMapper));
				}
			}
		}
		return ToolCallbackProvider.from(callbacks);
	}

	/**
	 * #705: since 2.0 the MCP SDK checks a call's arguments against the tool's schema by itself. It is
	 * switched off: {@link McpReadService} checks them, and its answer names the arguments that a tool
	 * does take, which a model corrects its call by.
	 */
	@Bean
	public McpServerCustomizer<McpServer.SyncSpecification<?>> requelMcpServerCustomizer() {
		return server -> server.validateToolInputs(false);
	}

	/** #508: the prompts, offered as slash commands. */
	@Bean
	public McpPromptService mcpPromptService(McpReadService readService) {
		return new McpPromptService(readService);
	}

	/** #508: the resources a client can attach. */
	@Bean
	public McpResourceService mcpResourceService(McpReadService readService,
			ObjectMapper objectMapper) {
		return new McpResourceService(readService, objectMapper);
	}

	/** #508: one spec per prompt, each fetch audited as {@code prompts/get}. */
	@Bean
	public List<McpServerFeatures.SyncPromptSpecification> requelPromptSpecifications(
			McpPromptService prompts, McpCallAuditor auditor) {
		List<McpServerFeatures.SyncPromptSpecification> specs = new ArrayList<>();
		for (McpSchema.Prompt prompt : prompts.prompts()) {
			specs.add(new McpServerFeatures.SyncPromptSpecification(prompt,
					(exchange, request) -> audited(auditor, "prompts/get", request.name(),
							() -> prompts.get(request.name(), request.arguments()))));
		}
		return specs;
	}

	/** #508: the per-project resource templates, each read audited as {@code resources/read}. */
	@Bean
	public List<McpServerFeatures.SyncResourceTemplateSpecification> requelResourceTemplateSpecifications(
			McpResourceService resources, McpCallAuditor auditor) {
		List<McpServerFeatures.SyncResourceTemplateSpecification> specs = new ArrayList<>();
		for (McpSchema.ResourceTemplate template : resources.templates()) {
			specs.add(new McpServerFeatures.SyncResourceTemplateSpecification(template,
					(exchange, request) -> audited(auditor, "resources/read", request.uri(),
							() -> resources.read(request.uri()))));
		}
		return specs;
	}

	/** #508: the projects index, the one concrete resource. */
	@Bean
	public List<McpServerFeatures.SyncResourceSpecification> requelResourceSpecifications(
			McpResourceService resources, McpCallAuditor auditor) {
		return List.of(new McpServerFeatures.SyncResourceSpecification(resources.index(),
				(exchange, request) -> audited(auditor, "resources/read", request.uri(),
						() -> resources.read(request.uri()))));
	}

	/** Run a prompt or resource call, recording it in the MCP audit as tool calls are. */
	static <T> T audited(McpCallAuditor auditor, String method, String name,
			java.util.function.Supplier<T> call) {
		long start = System.nanoTime();
		try {
			T result = call.get();
			auditor.recordCall(method, name, true, null, null, start);
			return result;
		} catch (RuntimeException e) {
			auditor.recordCall(method, name, false, null, e.getMessage(), start);
			throw e;
		}
	}
}
