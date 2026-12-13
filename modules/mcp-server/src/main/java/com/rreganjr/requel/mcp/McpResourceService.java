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

import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import io.modelcontextprotocol.spec.McpSchema;

/**
 * Issue #508: the MCP resources Requel offers, which a client can attach to a conversation. Each
 * per-project resource is read through {@link McpReadService#callTool} as its matching tool, so
 * it gets the same data, access check and rate limit:
 * <ul>
 * <li>{@code requel://projects/{projectName}/content}: {@code getProjectContent}</li>
 * <li>{@code requel://projects/{projectName}/glossary}: {@code getGlossary}</li>
 * <li>{@code requel://projects/{projectName}/open-issues}: {@code getOpenIssues}</li>
 * <li>{@code requel://projects/{projectName}/reports/{generator}}: {@code runReport}</li>
 * </ul>
 * {@code requel://projects} is an index: the projects the caller can read, with their resource
 * URIs. The MCP resource list is the same for every caller, so it holds only the index and the
 * templates, never the projects themselves.
 */
public class McpResourceService {

	public static final String INDEX = "requel://projects";
	private static final String JSON = "application/json";
	/**
	 * The built-in report generators' keys (BuiltinReportGenerators in project-jpa), listed in the
	 * index. A project's own generators are reachable by id or name through the template.
	 */
	static final List<String> BUILTIN_REPORTS = List.of("gherkin", "reqif", "requirements-ears",
			"agents-md", "structurizr-dsl", "design-md", "tasks-md", "ticket-markdown", "project-html");
	private static final Pattern PROJECT_URI = Pattern.compile(
			"requel://projects/([^/]+)/(content|glossary|open-issues|reports/([^/]+))");

	private final McpReadService readService;
	private final ObjectMapper objectMapper;

	public McpResourceService(McpReadService readService, ObjectMapper objectMapper) {
		this.readService = readService;
		this.objectMapper = objectMapper;
	}

	/** The per-project resource templates. */
	public List<McpSchema.ResourceTemplate> templates() {
		return List.of(
				template("content", "Project content", "The project's whole content: every"
						+ " requirement with its text, tags and annotations, as getProjectContent"
						+ " returns it.", JSON),
				template("glossary", "Project glossary", "The project's glossary terms.", JSON),
				template("open-issues", "Project open issues", "The project's open issues, most"
						+ " severe first.", JSON),
				McpSchema.ResourceTemplate.builder()
						.uriTemplate(INDEX + "/{projectName}/reports/{generator}")
						.name("project-report")
						.title("Project report")
						.description("One of the project's reports, run now: gherkin (a .feature"
								+ " file), reqif (ReqIF 1.2), requirements-ears (EARS requirements.md),"
								+ " agents-md (AGENTS.md), structurizr-dsl (C4 model as Structurizr DSL),"
								+ " design-md (design.md), tasks-md (tasks.md),"
								+ " ticket-markdown or project-html, or a"
								+ " report generator's id or name. Its media type is the report's.")
						.build());
	}

	/** The index resource: the projects the caller can read, with their resource URIs. */
	public McpSchema.Resource index() {
		return McpSchema.Resource.builder()
				.uri(INDEX)
				.name("projects")
				.title("Requel projects")
				.description("The projects you can read, each with the URIs of its content,"
						+ " glossary, open issues and reports.")
				.mimeType(JSON)
				.build();
	}

	/**
	 * Read a resource.
	 *
	 * @throws McpInvalidParamsException for a URI that is not one of Requel's resources
	 */
	public McpSchema.ReadResourceResult read(String uri) {
		if (INDEX.equals(uri)) {
			return text(uri, JSON, indexJson());
		}
		Matcher m = uri == null ? null : PROJECT_URI.matcher(uri);
		if (m == null || !m.matches()) {
			throw new McpInvalidParamsException("No resource " + uri + "; Requel's resources are "
					+ INDEX + " and " + INDEX + "/{projectName}/content, /glossary, /open-issues"
					+ " and /reports/{generator}.");
		}
		String project = decode(m.group(1));
		ObjectNode arguments = objectMapper.createObjectNode().put("projectName", project);
		return switch (m.group(2)) {
			case "content" -> text(uri, JSON, call("getProjectContent", arguments));
			case "glossary" -> text(uri, JSON, call("getGlossary", arguments));
			case "open-issues" -> text(uri, JSON, call("getOpenIssues", arguments));
			default -> report(uri, arguments.put("generator", decode(m.group(3))));
		};
	}

	/** The URI of one of a project's resources: {@code content}, {@code glossary}, ... */
	static String uri(String projectName, String path) {
		return INDEX + "/" + encode(projectName) + "/" + path;
	}

	private McpSchema.ResourceTemplate template(String path, String title, String description,
			String mimeType) {
		return McpSchema.ResourceTemplate.builder()
				.uriTemplate(INDEX + "/{projectName}/" + path)
				.name("project-" + path)
				.title(title)
				.description(description)
				.mimeType(mimeType)
				.build();
	}

	private McpSchema.ReadResourceResult report(String uri, ObjectNode arguments) {
		JsonNode report = parse(call("runReport", arguments));
		return text(uri, report.path("mediaType").asText("text/plain"), report.path("content").asText(""));
	}

	/** The projects listProjects returns for the caller, each with its resource URIs. */
	private String indexJson() {
		List<Map<String, Object>> projects = new ArrayList<>();
		for (JsonNode project : parse(call("listProjects", objectMapper.createObjectNode()))) {
			String name = project.path("name").asText();
			Map<String, Object> entry = new LinkedHashMap<>();
			entry.put("name", name);
			entry.put("content", uri(name, "content"));
			entry.put("glossary", uri(name, "glossary"));
			entry.put("openIssues", uri(name, "open-issues"));
			Map<String, String> reports = new LinkedHashMap<>();
			for (String key : BUILTIN_REPORTS) {
				reports.put(key, uri(name, "reports/" + encode(key)));
			}
			entry.put("reports", reports);
			projects.add(entry);
		}
		try {
			return objectMapper.writeValueAsString(Map.of("projects", projects));
		} catch (Exception e) {
			throw new IllegalStateException("Could not write the projects index", e);
		}
	}

	/** Run a tool through the read service and return its text: the same data the tool gives. */
	private String call(String tool, ObjectNode arguments) {
		ObjectNode params = objectMapper.createObjectNode().put("name", tool);
		params.set("arguments", arguments);
		Object content = readService.callTool(params).get("content");
		if (content instanceof List<?> blocks && !blocks.isEmpty()
				&& blocks.get(0) instanceof McpTextContent text) {
			return text.text();
		}
		throw new IllegalStateException(tool + " returned no text");
	}

	private JsonNode parse(String json) {
		try {
			return objectMapper.readTree(json);
		} catch (Exception e) {
			throw new IllegalStateException("Could not read a tool result: " + e.getMessage(), e);
		}
	}

	private static McpSchema.ReadResourceResult text(String uri, String mimeType, String text) {
		return new McpSchema.ReadResourceResult(List.of(
				new McpSchema.TextResourceContents(uri, mimeType, text)));
	}

	private static String decode(String part) {
		return URLDecoder.decode(part.replace("+", "%2B"), StandardCharsets.UTF_8);
	}

	private static String encode(String part) {
		return URLEncoder.encode(part, StandardCharsets.UTF_8).replace("+", "%20");
	}
}
