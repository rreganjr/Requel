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

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import io.modelcontextprotocol.spec.McpSchema;

/**
 * Issue #508: the MCP prompts Requel offers, which clients show as slash commands. Each is
 * instructions naming the tools to use; the text is bundled at {@code mcp/prompts/<name>.md} so it
 * ships and versions with those tools. {@code {{argument}}} placeholders are filled in on get.
 */
public class McpPromptService {

	/**
	 * A prompt: its name, what it does, its arguments, whether it names the write tools, and the
	 * value an optional argument takes when it isn't given (issue #509).
	 */
	record PromptDef(String name, String description, List<McpSchema.PromptArgument> arguments,
			boolean needsWrites, Map<String, String> defaults) {

		PromptDef(String name, String description, List<McpSchema.PromptArgument> arguments,
				boolean needsWrites) {
			this(name, description, arguments, needsWrites, Map.of());
		}
	}

	private static final McpSchema.PromptArgument PROJECT = new McpSchema.PromptArgument(
			"projectName", "The project's name.", true);

	static final List<PromptDef> ALL = List.of(
			new PromptDef("review-project",
					"Review a project for problems Requel's assistants don't catch, and raise each"
							+ " as a draft annotation.",
					List.of(PROJECT), false),
			new PromptDef("ingest-document",
					"Turn a document the user provides into requirements in a project, recording"
							+ " the document as their source and reporting conflicts instead of"
							+ " overwriting.",
					List.of(PROJECT, new McpSchema.PromptArgument("sourceTitle",
							"The document's title, recorded as the requirements' source.", true)),
					true),
			new PromptDef("emit-ticket",
					"Draft a ticket for a coding agent from a project: Requel's ticket export,"
							+ " with a problem statement, blocking check and open questions above"
							+ " it.",
					List.of(PROJECT), false),
			new PromptDef("reverse-engineer-feature",
					"Build a feature's requirements into a project from its code and the issues"
							+ " and plans behind it, each entity tagged and linked to where it came"
							+ " from.",
					List.of(PROJECT,
							new McpSchema.PromptArgument("featureTag",
									"The tag every entity gets, for example \"feature: mcp\".", true),
							new McpSchema.PromptArgument("codePath",
									"The feature's code, relative to the checkout root.", true),
							new McpSchema.PromptArgument("issueSource",
									"How to read the issues the commits name: github (the default,"
											+ " through gh) or any tracker you can read.",
									false)),
					true, Map.of("issueSource", "github")));

	private final McpReadService readService;

	public McpPromptService(McpReadService readService) {
		this.readService = readService;
	}

	/** The prompts offered: all of them, less those that need the write tools when they are off. */
	public List<McpSchema.Prompt> prompts() {
		List<McpSchema.Prompt> prompts = new ArrayList<>();
		for (PromptDef def : offered()) {
			prompts.add(new McpSchema.Prompt(def.name(), def.description(), def.arguments()));
		}
		return prompts;
	}

	/**
	 * The prompt's text with its arguments filled in, as one user message.
	 *
	 * @throws McpInvalidParamsException for a prompt not offered or a required argument missing
	 */
	public McpSchema.GetPromptResult get(String name, Map<String, Object> arguments) {
		PromptDef def = offered().stream().filter(d -> d.name().equals(name)).findFirst()
				.orElseThrow(() -> new McpInvalidParamsException("No prompt " + name + "; there are "
						+ String.join(", ", offered().stream().map(PromptDef::name).toList()) + "."));
		String text = template(name);
		for (McpSchema.PromptArgument argument : def.arguments()) {
			Object value = arguments == null ? null : arguments.get(argument.name());
			String given = value == null ? "" : value.toString().trim();
			if (given.isEmpty()) {
				given = def.defaults().getOrDefault(argument.name(), "");
			}
			if (given.isEmpty() && Boolean.TRUE.equals(argument.required())) {
				throw new McpInvalidParamsException("The prompt " + name + " needs "
						+ argument.name() + ".");
			}
			text = text.replace("{{" + argument.name() + "}}", given);
		}
		return new McpSchema.GetPromptResult(def.description(), List.of(new McpSchema.PromptMessage(
				McpSchema.Role.USER, new McpSchema.TextContent(text))));
	}

	private List<PromptDef> offered() {
		boolean writes = readService.writeToolsOffered();
		return ALL.stream().filter(d -> writes || !d.needsWrites()).toList();
	}

	private static String template(String name) {
		String path = "mcp/prompts/" + name + ".md";
		try (InputStream in = McpPromptService.class.getClassLoader().getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException(path + " is not bundled with the MCP server");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new IllegalStateException("Could not read " + path, e);
		}
	}
}
