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
import java.util.Collections;
import java.util.HashMap;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.gateway.AiReviewGateway;
import com.rreganjr.requel.gateway.GatewayCommandCatalog;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;

@Service
public class McpReadService {

	private final QueryGateway projectQueryGateway;
	private final McpWriteService writeService;
	private final McpRateLimiter rateLimiter;
	private final ObjectMapper objectMapper;
	/** #387: the AI review tools' backend; absent, the tools are not offered. */
	private AiReviewGateway aiReviewGateway;
	/** #387: requel.ai.enabled - the AI review tools are offered only when AI is on. */
	private boolean aiEnabled;

	@Autowired
	public McpReadService(QueryGateway projectQueryGateway, McpWriteService writeService,
			McpRateLimiter rateLimiter, ObjectMapper objectMapper) {
		this.projectQueryGateway = projectQueryGateway;
		this.writeService = writeService;
		this.rateLimiter = rateLimiter;
		this.objectMapper = objectMapper;
	}

	/**
	 * Convenience constructor for read-only deployments and tests: no write tools are exposed
	 * (a disabled {@link McpWriteService} with no command gateway and an empty catalog) and the
	 * no-op rate limiter.
	 */
	public McpReadService(QueryGateway projectQueryGateway, ObjectMapper objectMapper) {
		this(projectQueryGateway,
				new McpWriteService(null, GatewayCommandCatalog.empty(), objectMapper, false),
				McpRateLimiter.NOOP, objectMapper);
	}

	/** #387: the AI review backend (requel-app); without it the AI review tools are not offered. */
	@Autowired(required = false)
	public void setAiReviewGateway(AiReviewGateway aiReviewGateway) {
		this.aiReviewGateway = aiReviewGateway;
		this.argumentNames = null; // the tool list changed
	}

	/** #387: whether AI is on for the server; the AI review tools are offered only then. */
	@Value("${requel.ai.enabled:false}")
	public void setAiEnabled(boolean aiEnabled) {
		this.aiEnabled = aiEnabled;
		this.argumentNames = null; // the tool list changed
	}

	/** #387: getAiReview is offered when AI is on and the backend is present. */
	private boolean aiReviewReadOffered() {
		return aiEnabled && aiReviewGateway != null;
	}

	/**
	 * #387: requestAiReview writes its findings to the project and spends provider money, so it
	 * is offered only when the write tools are as well.
	 */
	private boolean aiReviewRequestOffered() {
		return aiReviewReadOffered() && writeService.isWriteEnabled();
	}

	/** #508: whether the write tools are offered, so a prompt that names them can be offered too. */
	public boolean writeToolsOffered() {
		return writeService.isWriteEnabled();
	}

	public Map<String, Object> listTools() {
		List<McpToolDescriptor> tools = new ArrayList<>(List.of(
				new McpToolDescriptor("getServerInfo", QueryDescriptions.GET_SERVER_INFO,
						Map.of("type", "object", "properties", Map.of(), "additionalProperties",
								false)),
				new McpToolDescriptor("listProjects", QueryDescriptions.LIST_PROJECTS,
						Map.of("type", "object", "properties", Map.of(), "additionalProperties",
								false)),
				new McpToolDescriptor("listDomains", QueryDescriptions.LIST_DOMAINS,
						Map.of("type", "object", "properties", Map.of(), "additionalProperties",
								false)),
				new McpToolDescriptor("getDomain", QueryDescriptions.GET_DOMAIN, domainKeySchema()),
				new McpToolDescriptor("getProject", QueryDescriptions.GET_PROJECT,
						projectNameSchema()),
				new McpToolDescriptor("getProjectTree", QueryDescriptions.GET_PROJECT_TREE,
						projectNameSchema()),
				new McpToolDescriptor("getGlossary", QueryDescriptions.GET_GLOSSARY,
						projectNameSchema()),
				new McpToolDescriptor("getOpenIssues", QueryDescriptions.GET_OPEN_ISSUES,
						minSeveritySchema()),
				new McpToolDescriptor("getTraceability", QueryDescriptions.GET_TRACEABILITY,
						traceabilitySchema()),
				new McpToolDescriptor("getEntityByKey", QueryDescriptions.GET_ENTITY_BY_KEY,
						entityKeySchema()),
				new McpToolDescriptor("getDiagram", QueryDescriptions.GET_DIAGRAM,
						diagramSchema()),
				new McpToolDescriptor("runReport", QueryDescriptions.RUN_REPORT,
						runReportSchema()),
				new McpToolDescriptor("listBaselines", QueryDescriptions.LIST_BASELINES,
						projectNameSchema()),
				new McpToolDescriptor("diffBaselines", QueryDescriptions.DIFF_BASELINES,
						diffBaselinesSchema()),
				new McpToolDescriptor("listImportSessions", QueryDescriptions.LIST_IMPORT_SESSIONS,
						projectNameSchema()),
				new McpToolDescriptor("getImportSession", QueryDescriptions.GET_IMPORT_SESSION,
						importSessionSchema()),
				new McpToolDescriptor("getAnnotations", QueryDescriptions.GET_ANNOTATIONS,
						entityRefSchema(QueryDescriptions.ANNOTATABLE_ENTITY_TYPES,
								QueryDescriptions.ANNOTATABLE_ENTITY_TYPE)),
				new McpToolDescriptor("getEntity", QueryDescriptions.GET_ENTITY,
						entityRefSchema(QueryDescriptions.READABLE_ENTITY_TYPES,
								QueryDescriptions.READABLE_ENTITY_TYPE)),
				new McpToolDescriptor("getEntityNeighbors", QueryDescriptions.GET_ENTITY_NEIGHBORS,
						entityRefSchema(QueryDescriptions.READABLE_ENTITY_TYPES,
								QueryDescriptions.READABLE_ENTITY_TYPE)),
				new McpToolDescriptor("searchProjectEntities",
						QueryDescriptions.SEARCH_PROJECT_ENTITIES, searchSchema()),
				new McpToolDescriptor("getProjectContext", QueryDescriptions.GET_PROJECT_CONTEXT,
						minSeveritySchema()),
				new McpToolDescriptor("getProjectContent", QueryDescriptions.GET_PROJECT_CONTENT,
						projectContentSchema()),
				new McpToolDescriptor("getProjectModel", QueryDescriptions.GET_PROJECT_MODEL,
						projectModelSchema()),
				new McpToolDescriptor("draftAnnotation", QueryDescriptions.DRAFT_ANNOTATION,
						draftAnnotationSchema()),
				new McpToolDescriptor("getSource", QueryDescriptions.GET_SOURCE,
						sourceSchema(false)),
				new McpToolDescriptor("findEntitiesBySource",
						QueryDescriptions.FIND_ENTITIES_BY_SOURCE, sourceSchema(true)),
				new McpToolDescriptor("getEntitySources", QueryDescriptions.GET_ENTITY_SOURCES,
						entityRefSchema(QueryDescriptions.PROVENANCE_ENTITY_TYPES,
								QueryDescriptions.PROVENANCE_ENTITY_TYPE)),
				new McpToolDescriptor("listSources", QueryDescriptions.LIST_SOURCES,
						projectNameSchema()),
				new McpToolDescriptor("compareSources", QueryDescriptions.COMPARE_SOURCES,
						compareSourcesSchema())));
		if (aiReviewReadOffered()) {
			tools.add(new McpToolDescriptor("getAiReview", QueryDescriptions.GET_AI_REVIEW,
					aiReviewSchema(true)));
		}
		if (aiReviewRequestOffered()) {
			tools.add(new McpToolDescriptor("requestAiReview", QueryDescriptions.REQUEST_AI_REVIEW,
					aiReviewSchema(false)));
		}
		// Append opt-in write tools (empty unless requel.gateway.write.enabled=true).
		tools.addAll(writeService.toolDescriptors());
		return Map.of("tools", tools);
	}

	/**
	 * #580: the #383 spike called a tool with argument names its schema doesn't have and got a
	 * NullPointerException from deep in the call. Every tool whose schema closes its properties
	 * ({@code additionalProperties: false}) now refuses an argument not among them up front, as
	 * invalid params naming it and listing the valid ones. An unknown tool is left to the dispatch,
	 * which reports it.
	 */
	void rejectUnknownArguments(String toolName, JsonNode arguments) {
		if (arguments == null || !arguments.isObject() || arguments.isEmpty()) {
			return;
		}
		Set<String> valid = argumentNames().get(toolName);
		if (valid == null) {
			return;
		}
		List<String> unknown = new ArrayList<>();
		arguments.fieldNames().forEachRemaining(field -> {
			if (!valid.contains(field)) {
				unknown.add(field);
			}
		});
		if (!unknown.isEmpty()) {
			Collections.sort(unknown);
			throw new McpInvalidParamsException((unknown.size() == 1 ? "Unknown argument " : "Unknown arguments ")
					+ unknown.stream().map(u -> "\"" + u + "\"").collect(Collectors.joining(", "))
					+ " for " + toolName + ". Valid arguments: "
					+ (valid.isEmpty() ? "none" : String.join(", ", new TreeSet<>(valid))) + ".");
		}
	}

	/** Each closed tool's property names, built once from {@link #listTools()}. */
	private Map<String, Set<String>> argumentNames() {
		Map<String, Set<String>> names = this.argumentNames;
		if (names == null) {
			Map<String, Set<String>> built = new HashMap<>();
			@SuppressWarnings("unchecked")
			List<McpToolDescriptor> tools = (List<McpToolDescriptor>) listTools().get("tools");
			for (McpToolDescriptor tool : tools) {
				Map<String, Object> schema = tool.inputSchema();
				if (schema == null || !Boolean.FALSE.equals(schema.get("additionalProperties"))) {
					continue;
				}
				Object properties = schema.get("properties");
				built.put(tool.name(), properties instanceof Map<?, ?> map
						? map.keySet().stream().map(String::valueOf).collect(Collectors.toSet())
						: Set.of());
			}
			names = Map.copyOf(built);
			this.argumentNames = names;
		}
		return names;
	}

	private volatile Map<String, Set<String>> argumentNames;

	public Map<String, Object> callTool(JsonNode params) {
		String name = requiredText(params, "name");
		JsonNode arguments = params != null ? params.get("arguments") : null;
		// Single rate-limit chokepoint: every tool call and resource read routes here.
		rateLimiter.check(McpClientContext.clientId(), name);
		rejectUnknownArguments(name, arguments);
		if (writeService.handles(name)) {
			Object writeResult = writeService.call(name, arguments);
			return Map.of("content", List.of(new McpTextContent("text", toJson(writeResult))),
					"isError", false);
		}
		Object result = switch (name) {
			case "getServerInfo" -> projectQueryGateway.getServerInfo();
			case "listProjects" -> projectQueryGateway.listProjects();
			case "listDomains" -> projectQueryGateway.listDomains();
			case "getDomain" -> projectQueryGateway.getDomain(requiredText(arguments, "key"));
			case "getProject" -> projectQueryGateway.getProject(requiredText(arguments,
					"projectName"));
			case "getProjectTree" -> projectQueryGateway.getProjectTree(requiredText(
					arguments, "projectName"));
			case "getGlossary" -> projectQueryGateway.getGlossaryTerms(requiredText(
					arguments, "projectName"));
			case "getOpenIssues" -> projectQueryGateway.getOpenIssues(requiredText(
					arguments, "projectName"), minSeverity(arguments));
			case "getAnnotations" -> projectQueryGateway.getAnnotations(
					requiredText(arguments, "projectName"), requiredText(arguments, "entityType"),
					requiredLong(arguments, "entityId"));
			case "getEntity" -> projectQueryGateway.getEntity(
					requiredText(arguments, "projectName"), requiredText(arguments, "entityType"),
					requiredLong(arguments, "entityId"));
			case "getEntityNeighbors" -> projectQueryGateway.getEntityNeighbors(
					requiredText(arguments, "projectName"), requiredText(arguments, "entityType"),
					requiredLong(arguments, "entityId"));
			case "searchProjectEntities" -> projectQueryGateway.searchProjectEntities(
					requiredText(arguments, "projectName"), requiredText(arguments, "query"),
					optionalText(arguments, "entityType"), optionalInteger(arguments, "offset"),
					optionalInteger(arguments, "limit"));
			case "getProjectContext" -> projectQueryGateway.getProjectContext(
					requiredText(arguments, "projectName"), minSeverity(arguments));
			case "getProjectContent" -> projectQueryGateway.getProjectContent(
					requiredText(arguments, "projectName"), optionalText(arguments, "annotations"));
			case "getProjectModel" -> projectQueryGateway.getProjectModel(
					requiredText(arguments, "projectName"), optionalText(arguments, "entityTypes"));
			case "draftAnnotation" -> draftAnnotation(arguments);
			case "getSource" -> projectQueryGateway.getSource(
					requiredText(arguments, "projectName"), requiredText(arguments, "system"),
					requiredText(arguments, "externalId"));
			case "findEntitiesBySource" -> projectQueryGateway.findEntitiesBySource(
					requiredText(arguments, "projectName"), requiredText(arguments, "system"),
					requiredText(arguments, "externalId"), optionalText(arguments, "fragment"));
			case "getEntitySources" -> projectQueryGateway.getEntitySources(
					requiredText(arguments, "projectName"), requiredText(arguments, "entityType"),
					requiredLong(arguments, "entityId"));
			case "listSources" -> projectQueryGateway.listSources(
					requiredText(arguments, "projectName"));
			case "getTraceability" -> projectQueryGateway.getTraceability(
					requiredText(arguments, "projectName"), optionalText(arguments, "kinds"));
			case "getEntityByKey" -> projectQueryGateway.getEntityByKey(
					requiredText(arguments, "projectName"), requiredText(arguments, "key"));
			case "getDiagram" -> projectQueryGateway.getDiagram(
					requiredText(arguments, "projectName"), requiredText(arguments, "type"),
					idOrKey(arguments, "useCase"), optionalLongValue(arguments, "scenarioId"),
					idOrKey(arguments, "goal"), optionalInteger(arguments, "depth"),
					idOrKey(arguments, "system"), optionalText(arguments, "format"));
			case "runReport" -> projectQueryGateway.runReport(
					requiredText(arguments, "projectName"), requiredText(arguments, "generator"),
					reportParameters(arguments));
			case "listBaselines" -> projectQueryGateway.listBaselines(
					requiredText(arguments, "projectName"));
			case "diffBaselines" -> projectQueryGateway.diffBaselines(
					requiredText(arguments, "projectName"), requiredLong(arguments, "from"),
					optionalText(arguments, "to"));
			case "listImportSessions" -> projectQueryGateway.listImportSessions(
					requiredText(arguments, "projectName"));
			case "getImportSession" -> projectQueryGateway.getImportSession(
					requiredText(arguments, "projectName"), requiredLong(arguments, "sessionId"));
			case "compareSources" -> projectQueryGateway.compareSources(
					requiredText(arguments, "projectName"), requiredText(arguments, "system"),
					requiredText(arguments, "externalId"), requiredText(arguments, "otherSystem"),
					requiredText(arguments, "otherExternalId"));
			case "getAiReview" -> getAiReview(arguments);
			case "requestAiReview" -> requestAiReview(arguments);
			default -> throw new McpInvalidParamsException("Unknown MCP tool: " + name);
		};
		return Map.of("content", List.of(new McpTextContent("text", toJson(result))),
				"isError", false);
	}

	// ---- AI review (#387) -------------------------------------------------------------------------

	private Object requestAiReview(JsonNode arguments) {
		if (!aiReviewRequestOffered()) {
			throw new McpInvalidParamsException(aiReviewReadOffered()
					? "requestAiReview writes its findings to the project; set"
							+ " requel.gateway.write.enabled=true to enable it"
					: "AI review is off on this server");
		}
		try {
			return aiReviewGateway.requestReview(requiredText(arguments, "projectName"),
					requiredText(arguments, "entityType"), requiredLong(arguments, "entityId"));
		} catch (GatewayException e) {
			throw mapGatewayException(e);
		}
	}

	/** The latest run, or null (JSON null) when the entity has never been reviewed. */
	private Object getAiReview(JsonNode arguments) {
		if (!aiReviewReadOffered()) {
			throw new McpInvalidParamsException("AI review is off on this server");
		}
		try {
			return aiReviewGateway.latestReview(requiredText(arguments, "projectName"),
					requiredText(arguments, "entityType"), requiredLong(arguments, "entityId"),
					optionalText(arguments, "taskType")).orElse(null);
		} catch (GatewayException e) {
			throw mapGatewayException(e);
		}
	}

	/**
	 * As the write tools map them: anything the caller can correct (unavailable included) is
	 * invalid params carrying the message; a server-side failure is an internal error.
	 */
	private static RuntimeException mapGatewayException(GatewayException e) {
		return switch (e.getKind()) {
			case NOT_ALLOWED, NOT_FOUND, INVALID_INPUT, UNAUTHORIZED, CONFLICT ->
					new McpInvalidParamsException(e.getMessage());
			case EXECUTION_ERROR -> new IllegalStateException(e.getMessage(), e);
		};
	}

	/** The entity to review; the read also takes the optional task type. */
	private Map<String, Object> aiReviewSchema(boolean withTaskType) {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("entityType", enumProperty(QueryDescriptions.REVIEWABLE_ENTITY_TYPES,
				QueryDescriptions.REVIEWABLE_ENTITY_TYPE));
		properties.put("entityId", property("integer", QueryDescriptions.ENTITY_ID));
		if (withTaskType) {
			properties.put("taskType", enumProperty(QueryDescriptions.AI_REVIEW_TASK_TYPES,
					QueryDescriptions.AI_REVIEW_TASK_TYPE));
		}
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "entityType", "entityId"),
				"additionalProperties", false);
	}

	// ---- schemas: every property carries a description (issue #296, McpReadServiceTest) ----

	private static Map<String, Object> property(String type, String description) {
		return Map.of("type", type, "description", description);
	}

	private static Map<String, Object> enumProperty(List<String> values, String description) {
		return Map.of("type", "string", "enum", values, "description", description);
	}

	/** #514: a domain's key. */
	private Map<String, Object> domainKeySchema() {
		return Map.of("type", "object",
				"properties", Map.of("key", property("string", QueryDescriptions.DOMAIN_KEY)),
				"required", List.of("key"), "additionalProperties", false);
	}

	private Map<String, Object> projectNameSchema() {
		return Map.of("type", "object",
				"properties", Map.of("projectName",
						property("string", QueryDescriptions.PROJECT_NAME)),
				"required", List.of("projectName"), "additionalProperties", false);
	}

	/** #338: the project name plus the optional minimum severity of the open issues listed. */
	private Map<String, Object> minSeveritySchema() {
		return Map.of("type", "object",
				"properties", Map.of(
						"projectName", property("string", QueryDescriptions.PROJECT_NAME),
						"minSeverity", enumProperty(SEVERITIES, QueryDescriptions.MIN_SEVERITY)),
				"required", List.of("projectName"), "additionalProperties", false);
	}

	/**
	 * #338: the optional {@code minSeverity} argument, null when absent. An unknown value is an
	 * invalid-params error naming it; the read path has nothing else that would turn the
	 * gateway's refusal into one.
	 */
	private static IssueSeverity minSeverity(JsonNode arguments) {
		try {
			return IssueSeverity.parseMinimum("minSeverity", optionalText(arguments, "minSeverity"));
		} catch (IllegalArgumentException e) {
			throw new McpInvalidParamsException(e.getMessage());
		}
	}

	/** #274: the project name plus the optional annotation mode. */
	/** #586: the project name plus the optional gap kinds to keep. */
	private Map<String, Object> traceabilitySchema() {
		return Map.of("type", "object",
				"properties", Map.of(
						"projectName", property("string", QueryDescriptions.PROJECT_NAME),
						"kinds", property("string", QueryDescriptions.TRACEABILITY_KINDS)),
				"required", List.of("projectName"), "additionalProperties", false);
	}

	private Map<String, Object> projectModelSchema() {
		return Map.of("type", "object",
				"properties", Map.of(
						"projectName", property("string", QueryDescriptions.PROJECT_NAME),
						"entityTypes", property("string", QueryDescriptions.MODEL_ENTITY_TYPES)),
				"required", List.of("projectName"), "additionalProperties", false);
	}

	private Map<String, Object> projectContentSchema() {
		return Map.of("type", "object",
				"properties", Map.of(
						"projectName", property("string", QueryDescriptions.PROJECT_NAME),
						"annotations", enumProperty(QueryDescriptions.CONTENT_ANNOTATION_MODES,
								QueryDescriptions.CONTENT_ANNOTATIONS)),
				"required", List.of("projectName"), "additionalProperties", false);
	}

	/**
	 * An entity reference within a project. {@code entityTypes} differs by tool: the annotation
	 * reads accept every annotatable type, while {@code getEntity} and {@code getEntityNeighbors}
	 * accept only the types they have a detail read for.
	 */
	private Map<String, Object> entityRefSchema(List<String> entityTypes, String typeDescription) {
		return Map.of("type", "object",
				"properties", Map.of(
						"projectName", property("string", QueryDescriptions.PROJECT_NAME),
						"entityType", enumProperty(entityTypes, typeDescription),
						"entityId", property("integer", QueryDescriptions.ENTITY_ID)),
				"required", List.of("projectName", "entityType", "entityId"),
				"additionalProperties", false);
	}

	/**
	 * Build an {@link AnnotationAction} draft from the tool arguments. Read-only: the draft is
	 * returned to the caller, never persisted; the caller saves it with {@code EditNote} or
	 * {@code EditIssue}, as {@link QueryDescriptions#DRAFT_ANNOTATION} tells it.
	 */
	private AnnotationAction draftAnnotation(JsonNode arguments) {
		String entityType = requiredText(arguments, "entityType");
		long entityId = requiredLong(arguments, "entityId");
		String kind = requiredText(arguments, "kind");
		String text = requiredText(arguments, "text");
		AnnotationAction.ActionType actionType = switch (kind.toUpperCase(Locale.ROOT)) {
			case "NOTE" -> AnnotationAction.ActionType.CREATE_OR_UPDATE_NOTE;
			case "ISSUE" -> AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE;
			default -> throw new McpInvalidParamsException(
					"Unsupported annotation kind: " + kind + " (expected NOTE or ISSUE)");
		};
		EntityRef targetRef = EntityRef.of(entityType, entityId);
		String severity = severity(optionalText(arguments, "severity"));
		Map<String, Object> metadata = actionType == AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE
				// #296: false when absent, as EditIssue defaults mustBeResolved, so saving a draft
				// as-is gives the issue the draft describes.
				? Map.<String, Object>of("mustResolve", optionalBoolean(arguments, "mustResolve", false))
				: Map.of();
		String actionKey = "mcp-draft:" + entityType + ":" + entityId + ":"
				+ kind.toLowerCase(Locale.ROOT) + ":" + Integer.toHexString(text.hashCode());
		return new AnnotationAction(actionKey, actionType, targetRef, null, text, severity, null,
				List.of(), metadata);
	}

	/** The vocabulary {@code draftAnnotation} advertises and accepts (#271). */
	private static final List<String> SEVERITIES = Arrays.stream(IssueSeverity.values())
			.map(Enum::name).toList();

	/**
	 * #271: a supplied severity must be in the vocabulary. It is normalised to its upper-case name,
	 * so the draft carries exactly what {@code EditIssue} stores. Absent stays null, and the issue
	 * gets its kind's default when persisted.
	 */
	private static String severity(String value) {
		if (value == null) {
			return null;
		}
		return IssueSeverity.parse(value).map(Enum::name)
				.orElseThrow(() -> new McpInvalidParamsException("Unsupported severity: " + value
						+ " (expected LOW, MEDIUM or HIGH)"));
	}

	private Map<String, Object> draftAnnotationSchema() {
		return Map.of("type", "object",
				"properties", Map.of(
						"entityType", enumProperty(QueryDescriptions.ANNOTATABLE_ENTITY_TYPES,
								QueryDescriptions.ANNOTATABLE_ENTITY_TYPE),
						"entityId", property("integer", QueryDescriptions.ENTITY_ID),
						"kind", enumProperty(List.of("NOTE", "ISSUE"),
								QueryDescriptions.ANNOTATION_KIND),
						"text", property("string", QueryDescriptions.ANNOTATION_TEXT),
						"severity", enumProperty(SEVERITIES, QueryDescriptions.ANNOTATION_SEVERITY),
						"mustResolve", property("boolean",
								QueryDescriptions.ANNOTATION_MUST_RESOLVE)),
				"required", List.of("entityType", "entityId", "kind", "text"),
				"additionalProperties", false);
	}

	/** A source by system and external id, optionally narrowed to one fragment (#272). */
	private Map<String, Object> sourceSchema(boolean withFragment) {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("system", property("string", QueryDescriptions.SOURCE_SYSTEM));
		properties.put("externalId", property("string", QueryDescriptions.SOURCE_EXTERNAL_ID));
		if (withFragment) {
			properties.put("fragment", property("string", QueryDescriptions.SOURCE_FRAGMENT));
		}
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "system", "externalId"),
				"additionalProperties", false);
	}

	private Map<String, Object> compareSourcesSchema() {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("system", property("string", QueryDescriptions.SOURCE_SYSTEM));
		properties.put("externalId", property("string", QueryDescriptions.SOURCE_EXTERNAL_ID));
		properties.put("otherSystem", property("string", QueryDescriptions.OTHER_SOURCE_SYSTEM));
		properties.put("otherExternalId", property("string",
				QueryDescriptions.OTHER_SOURCE_EXTERNAL_ID));
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "system", "externalId", "otherSystem",
						"otherExternalId"),
				"additionalProperties", false);
	}

	/** #542: the project and the key. */
	private Map<String, Object> entityKeySchema() {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("key", property("string", QueryDescriptions.ENTITY_KEY));
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "key"), "additionalProperties", false);
	}

	/** #575: the project, the diagram type, the use case and scenario, and the format. */
	private Map<String, Object> diagramSchema() {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("type", enumProperty(QueryDescriptions.DIAGRAM_TYPES,
				QueryDescriptions.DIAGRAM_TYPE));
		properties.put("useCase", property("string", QueryDescriptions.DIAGRAM_USE_CASE));
		properties.put("scenarioId", property("integer", QueryDescriptions.DIAGRAM_SCENARIO));
		properties.put("goal", property("string", QueryDescriptions.DIAGRAM_GOAL));
		properties.put("depth", property("integer", QueryDescriptions.DIAGRAM_DEPTH));
		properties.put("system", property("string", QueryDescriptions.DIAGRAM_SYSTEM));
		properties.put("format", enumProperty(QueryDescriptions.DIAGRAM_FORMATS,
				QueryDescriptions.DIAGRAM_FORMAT));
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "type"), "additionalProperties", false);
	}

	/** #575: an id or a key, given as text or as a whole number. */
	private static String idOrKey(JsonNode params, String fieldName) {
		JsonNode value = params == null ? null : params.get(fieldName);
		if (value == null || value.isNull()) {
			return null;
		}
		if (value.isIntegralNumber()) {
			return value.asText();
		}
		if (!value.isTextual()) {
			throw new McpInvalidParamsException("Field " + fieldName + " must be an id or a key.");
		}
		return value.asText();
	}

	/** #575: an optional whole number. */
	private static Long optionalLongValue(JsonNode params, String fieldName) {
		JsonNode value = params == null ? null : params.get(fieldName);
		if (value == null || value.isNull()) {
			return null;
		}
		if (!value.canConvertToLong() || !value.isIntegralNumber()) {
			throw new McpInvalidParamsException("Field " + fieldName + " must be an integer.");
		}
		return value.asLong();
	}

	/** #496: the project, the generator, and its parameters; tag is the Gherkin one, by name. */
	private Map<String, Object> runReportSchema() {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("generator", property("string", QueryDescriptions.REPORT_GENERATOR));
		properties.put("tag", property("string", QueryDescriptions.REPORT_TAG));
		properties.put("parameters", Map.of("type", "object",
				"additionalProperties", Map.of("type", "string"),
				"description", QueryDescriptions.REPORT_PARAMETERS));
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "generator"), "additionalProperties", false);
	}

	/** #496: the parameters object, with tag added when given on its own. */
	private static Map<String, String> reportParameters(JsonNode arguments) {
		Map<String, String> parameters = new java.util.LinkedHashMap<>();
		JsonNode given = arguments == null ? null : arguments.get("parameters");
		if (given != null && !given.isNull()) {
			if (!given.isObject()) {
				throw new McpInvalidParamsException("Field parameters must be an object.");
			}
			given.fields().forEachRemaining(field -> {
				if (!field.getValue().isTextual()) {
					throw new McpInvalidParamsException("Parameter " + field.getKey()
							+ " must be a string.");
				}
				parameters.put(field.getKey(), field.getValue().asText());
			});
		}
		String tag = optionalText(arguments, "tag");
		if (tag != null) {
			if (parameters.containsKey("tag") && !tag.equals(parameters.get("tag"))) {
				throw new McpInvalidParamsException("tag is given twice, with different values.");
			}
			parameters.put("tag", tag);
		}
		return parameters;
	}

	/** #500: the project, the older baseline and the optional newer one. */
	private Map<String, Object> diffBaselinesSchema() {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("from", property("integer", QueryDescriptions.BASELINE_FROM));
		properties.put("to", property("string", QueryDescriptions.BASELINE_TO));
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "from"), "additionalProperties", false);
	}

	/** #503: the project and the import session. */
	private Map<String, Object> importSessionSchema() {
		Map<String, Object> properties = new java.util.LinkedHashMap<>();
		properties.put("projectName", property("string", QueryDescriptions.PROJECT_NAME));
		properties.put("sessionId", property("integer", QueryDescriptions.IMPORT_SESSION_ID));
		return Map.of("type", "object", "properties", properties,
				"required", List.of("projectName", "sessionId"), "additionalProperties", false);
	}

	private Map<String, Object> searchSchema() {
		return Map.of("type", "object",
				"properties", Map.of(
						"projectName", property("string", QueryDescriptions.PROJECT_NAME),
						"query", property("string", QueryDescriptions.SEARCH_QUERY),
						// #504
						"entityType", enumProperty(QueryDescriptions.SEARCHABLE_ENTITY_TYPES,
								QueryDescriptions.SEARCH_ENTITY_TYPE),
						"offset", property("integer", QueryDescriptions.SEARCH_OFFSET),
						"limit", property("integer", QueryDescriptions.SEARCH_LIMIT)),
				"required", List.of("projectName", "query"),
				"additionalProperties", false);
	}

	private long requiredLong(JsonNode params, String fieldName) {
		JsonNode value = params == null ? null : params.get(fieldName);
		if (value == null || !value.canConvertToLong()) {
			throw new McpInvalidParamsException("Missing required integer field: " + fieldName);
		}
		return value.asLong();
	}

	private String requiredText(JsonNode params, String fieldName) {
		if (params == null || params.get(fieldName) == null || !params.get(fieldName).isTextual()) {
			throw new McpInvalidParamsException("Missing required string field: " + fieldName);
		}
		return params.get(fieldName).asText();
	}

	private static String optionalText(JsonNode params, String fieldName) {
		JsonNode value = params == null ? null : params.get(fieldName);
		return value == null || value.isNull() || !value.isTextual() ? null : value.asText();
	}

	/** #504: an optional integer; anything else given for it is an invalid-params error. */
	private static Integer optionalInteger(JsonNode params, String fieldName) {
		JsonNode value = params == null ? null : params.get(fieldName);
		if (value == null || value.isNull()) {
			return null;
		}
		if (!value.canConvertToInt() || !value.isIntegralNumber()) {
			throw new McpInvalidParamsException("Field " + fieldName + " must be an integer.");
		}
		return value.asInt();
	}

	private static boolean optionalBoolean(JsonNode params, String fieldName, boolean defaultValue) {
		JsonNode value = params == null ? null : params.get(fieldName);
		return value == null || value.isNull() || !value.isBoolean() ? defaultValue
				: value.asBoolean();
	}

	private String toJson(Object value) {
		try {
			return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(value);
		} catch (Exception e) {
			throw new IllegalStateException("Could not serialize MCP payload", e);
		}
	}
}
