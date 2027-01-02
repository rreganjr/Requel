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
import java.util.Optional;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.AiReviewGateway;
import com.rreganjr.requel.gateway.GatewayCommandCatalog;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.service.api.dto.AiReviewDto;
import com.rreganjr.requel.service.api.dto.AiReviewRequestDto;

class McpReadServiceTest {

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final StubProjectQueryGateway gateway = new StubProjectQueryGateway();
	private final McpReadService service = new McpReadService(gateway, objectMapper);

	@Test
	void rateLimiterIsConsultedForEveryToolCall() {
		McpRateLimiter blocking = (clientId, toolName) -> {
			throw new McpRateLimitExceededException("over limit for " + toolName);
		};
		McpReadService limited = new McpReadService(new StubProjectQueryGateway(),
				new McpWriteService(null, GatewayCommandCatalog.empty(), objectMapper, false),
				blocking, objectMapper);
		assertThatThrownBy(() -> limited.callTool(json("""
				{ "name": "getProject", "arguments": { "projectName": "Sample" } }
				""")))
				.isInstanceOf(McpRateLimitExceededException.class)
				.hasMessageContaining("getProject");
	}

	@Test
	void callsReadOnlyProjectTool() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "getProject",
				  "arguments": { "projectName": "Sample" }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("type").asString()).isEqualTo("text");
		assertThat(content.get(0).path("text").asString()).contains("\"name\" : \"Sample\"");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	/** Issue #449. */
	@Test
	void callsServerInfoTool() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getServerInfo", "arguments": {} }
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("\"version\" : \"2.2.0\"")
				.contains("\"commit\" : \"8f67ab9\"");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	/** Issue #449: offered with no arguments and the shared description. */
	@Test
	@SuppressWarnings("unchecked")
	void serverInfoToolIsListed() {
		McpToolDescriptor tool = ((List<McpToolDescriptor>) service.listTools().get("tools")).stream()
				.filter(t -> "getServerInfo".equals(t.name())).findFirst().orElseThrow();
		assertThat(tool.description()).isEqualTo(QueryDescriptions.GET_SERVER_INFO);
		assertThat(objectMapper.valueToTree(tool.inputSchema()).path("properties").size()).isZero();
	}

	/** #514: the domain reads, by key. */
	@Test
	void callsTheDomainTools() {
		Map<String, Object> list = service.callTool(json("""
				{ "name": "listDomains", "arguments": {} }
				"""));
		assertThat(objectMapper.valueToTree(list.get("content")).get(0).path("text").asString())
				.contains("\"web-application\"").contains("\"questionCount\" : 4");

		Map<String, Object> domain = service.callTool(json("""
				{ "name": "getDomain", "arguments": { "key": "web-application" } }
				"""));
		assertThat(objectMapper.valueToTree(domain.get("content")).get(0).path("text").asString())
				.contains("\"A site builder\"").contains("\"constraint\"");
		assertThat(gateway.lastDomainKey).isEqualTo("web-application");
	}

	/** #514: getDomain needs a key. */
	@Test
	void getDomainWithoutAKeyIsInvalid() {
		assertThatThrownBy(() -> service.callTool(json("""
				{ "name": "getDomain", "arguments": {} }
				"""))).isInstanceOf(McpInvalidParamsException.class).hasMessageContaining("key");
	}

	@Test
	void callsOpenIssuesTool() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getOpenIssues", "arguments": { "projectName": "Sample" } }
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("What is the SLA?");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void callsGetAnnotationsTool() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "getAnnotations",
				  "arguments": { "projectName": "Sample", "entityType": "Goal", "entityId": 10 }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("type").asString()).isEqualTo("text");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void callsGetEntityTool() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "getEntity",
				  "arguments": { "projectName": "Sample", "entityType": "Goal", "entityId": 10 }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("\"name\" : \"Improve login\"");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void callsGetEntityNeighborsTool() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "getEntityNeighbors",
				  "arguments": { "projectName": "Sample", "entityType": "Goal", "entityId": 10 }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("Login story");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void callsSearchProjectEntitiesTool() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "searchProjectEntities",
				  "arguments": { "projectName": "Sample", "query": "login" }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("Improve login");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void searchPassesTheTypeOffsetAndLimitAndReturnsTheSnippet() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "searchProjectEntities",
				  "arguments": { "projectName": "Sample", "query": "login", "entityType": "Goal",
				                 "offset": 200, "limit": 50 }
				}
				"""));

		assertThat(gateway.lastSearch).containsExactly("Sample", "login", "Goal", 200, 50);
		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("\"matchedField\" : \"name\"")
				.contains("\"snippet\" : \"Improve login\"");
	}

	@Test
	void searchRefusesANonIntegerLimit() {
		assertThatThrownBy(() -> service.callTool(json("""
				{
				  "name": "searchProjectEntities",
				  "arguments": { "projectName": "Sample", "query": "login", "limit": "lots" }
				}
				""")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("limit");
	}

	@Test
	void callsGetTraceabilityTool() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getTraceability", "arguments": { "projectName": "Sample" } }
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("\"realized\" : false")
				.contains("GOAL_NOT_REALIZED");
	}

	/** #586: kinds reaches the gateway, and the tool describes it. */
	@Test
	void passesTheTraceabilityKinds() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getTraceability", "arguments": { "projectName": "Sample",
				  "kinds": "USE_CASE_NOT_REALIZED" } }
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		assertThat(content.get(0).path("text").asString()).contains("kinds=USE_CASE_NOT_REALIZED");
		assertThat(objectMapper.valueToTree(service.listTools()).toString())
				.contains(QueryDescriptions.TRACEABILITY_KINDS.substring(0, 40));
	}

	/** #500: the baseline reads; diffBaselines passes from, and to only when given. */
	@Test
	void callsTheBaselineTools() {
		Map<String, Object> list = service.callTool(json("""
				{ "name": "listBaselines", "arguments": { "projectName": "Sample" } }
				"""));
		assertThat(objectMapper.valueToTree(list.get("content")).get(0).path("text").asString())
				.contains("\"Signed off\"").contains("\"MANUAL\"");

		Map<String, Object> diff = service.callTool(json("""
				{ "name": "diffBaselines", "arguments": { "projectName": "Sample", "from": 3 } }
				"""));
		assertThat(objectMapper.valueToTree(diff.get("content")).get(0).path("text").asString())
				.contains("\"ADDED\"").contains("Improve login");
		assertThat(gateway.lastDiff).containsExactly("Sample", 3L, null);

		service.callTool(json("""
				{ "name": "diffBaselines", "arguments": { "projectName": "Sample", "from": 3, "to": "7" } }
				"""));
		assertThat(gateway.lastDiff).containsExactly("Sample", 3L, "7");
	}

	/** #503: the import session reads. */
	@Test
	void callsTheImportSessionTools() {
		Map<String, Object> list = service.callTool(json("""
				{ "name": "listImportSessions", "arguments": { "projectName": "Sample" } }
				"""));
		assertThat(objectMapper.valueToTree(list.get("content")).get(0).path("text").asString())
				.contains("\"Tool library\"").contains("\"READY\"");

		Map<String, Object> one = service.callTool(json("""
				{ "name": "getImportSession", "arguments": { "projectName": "Sample", "sessionId": 5 } }
				"""));
		assertThat(objectMapper.valueToTree(one.get("content")).get(0).path("text").asString())
				.contains("Loans end on time").contains("\"PENDING\"");
	}

	@Test
	void callsTheEntityByKeyTool() {
		Map<String, Object> found = service.callTool(json("""
				{ "name": "getEntityByKey", "arguments": { "projectName": "Sample", "key": "go-7q2k9m" } }
				"""));
		assertThat(objectMapper.valueToTree(found.get("content")).get(0).path("text").asString())
				.contains("\"GO-7Q2K9M\"").contains("Improve login").contains("\"Goal\"");
	}

	/** #575: the use case as a key or a number, the scenario and the format reach the gateway. */
	@Test
	void callsTheGetDiagramTool() {
		Map<String, Object> byKey = service.callTool(json("""
				{ "name": "getDiagram", "arguments": { "projectName": "Sample", "type": "sequence",
				  "useCase": "UC-6PZ68X", "scenarioId": 7, "format": "plantuml" } }
				"""));
		Map<String, Object> byNumber = service.callTool(json("""
				{ "name": "getDiagram", "arguments": { "projectName": "Sample", "type": "activity",
				  "useCase": 42 } }
				"""));

		assertThat(objectMapper.valueToTree(byKey.get("content")).get(0).path("text").asString())
				.contains("\"sequence\"").contains("\"plantuml\"")
				.contains("useCase=UC-6PZ68X scenarioId=7");
		assertThat(objectMapper.valueToTree(byNumber.get("content")).get(0).path("text").asString())
				.contains("useCase=42 scenarioId=null");
	}

	/** #577: the goal graph's goal (a key or a number) and depth reach the gateway. */
	@Test
	void callsTheGetDiagramToolForTheGoalGraph() {
		Map<String, Object> byKey = service.callTool(json("""
				{ "name": "getDiagram", "arguments": { "projectName": "Sample", "type": "goals",
				  "goal": "GO-7Q2K9M", "depth": 2 } }
				"""));
		Map<String, Object> whole = service.callTool(json("""
				{ "name": "getDiagram", "arguments": { "projectName": "Sample", "type": "goals" } }
				"""));

		assertThat(objectMapper.valueToTree(byKey.get("content")).get(0).path("text").asString())
				.contains("\"goals\"").contains("goal=GO-7Q2K9M depth=2");
		assertThat(objectMapper.valueToTree(whole.get("content")).get(0).path("text").asString())
				.contains("goal=null depth=null");
	}

	/** #577: the getDiagram tool offers the goals type and its goal and depth arguments. */
	@Test
	@SuppressWarnings("unchecked")
	void theGetDiagramToolDescribesTheGoalGraph() {
		McpToolDescriptor tool = ((List<McpToolDescriptor>) service.listTools().get("tools")).stream()
				.filter(t -> "getDiagram".equals(t.name())).findFirst().orElseThrow();
		String schema = objectMapper.valueToTree(tool.inputSchema()).toString();
		assertThat(schema).contains("\"goals\"").contains("\"goal\"").contains("\"depth\"");
		assertThat(tool.description()).contains("goal graph");
	}

	/** #575: a scenario id that isn't a whole number is an invalid-params error. */
	@Test
	void getDiagramRefusesAScenarioThatIsNotANumber() {
		assertThatThrownBy(() -> service.callTool(json("""
				{ "name": "getDiagram", "arguments": { "projectName": "Sample", "type": "activity",
				  "useCase": "42", "scenarioId": "seven" } }
				"""))).isInstanceOf(McpInvalidParamsException.class).hasMessageContaining("scenarioId");
	}

	@Test
	void getDiagramRefusesAUseCaseThatIsNeitherAnIdNorAKey() {
		for (String useCase : List.of("true", "4.5", "[42]", "{\"id\":42}")) {
			assertThatThrownBy(() -> service.callTool(json("""
					{ "name": "getDiagram", "arguments": { "projectName": "Sample", "type": "activity",
					  "useCase": %s } }
					""".formatted(useCase)))).as(useCase).isInstanceOf(McpInvalidParamsException.class)
					.hasMessage("Field useCase must be an id or a key.");
		}
	}

	/** #705: asString() makes text of a number, as asText() did. A tool takes only text. */
	@Test
	void aRequiredTextThatIsMissingOrNotTextIsInvalid() {
		for (String arguments : List.of("{}", "{\"projectName\":null}", "{\"projectName\":7}",
				"{\"projectName\":{\"name\":\"Sample\"}}")) {
			assertThatThrownBy(() -> service.callTool(json(
					"{\"name\":\"getProject\",\"arguments\":" + arguments + "}"))).as(arguments)
					.isInstanceOf(McpInvalidParamsException.class)
					.hasMessage("Missing required string field: projectName");
		}
		assertThatThrownBy(() -> service.callTool(null)).isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("Missing required string field: name");
	}

	/** An optional text that is null or not text counts as not given. */
	@Test
	void anOptionalTextThatIsNullOrNotTextIsLeftOut() {
		for (String entityType : List.of("null", "7", "true")) {
			service.callTool(json("""
					{ "name": "searchProjectEntities", "arguments": { "projectName": "Sample",
					  "query": "login", "entityType": %s } }
					""".formatted(entityType)));

			assertThat(gateway.lastSearch).as(entityType)
					.containsExactly("Sample", "login", null, null, null);
		}
	}

	/** #496: tag and the parameters object both reach the gateway. */
	@Test
	void callsTheRunReportTool() {
		Map<String, Object> found = service.callTool(json("""
				{ "name": "runReport", "arguments": { "projectName": "Sample", "generator": "gherkin",
				  "tag": "smoke", "parameters": { "lang": "en" } } }
				"""));
		String text = objectMapper.valueToTree(found.get("content")).get(0).path("text").asString();
		assertThat(text).contains("\"text/x-gherkin\"").contains("\".feature\"")
				.contains("# gherkin {lang=en, tag=smoke}").contains("Feature: Sample");
	}

	@Test
	void runReportRefusesParametersThatAreNotStrings() {
		assertThatThrownBy(() -> service.callTool(json("""
				{ "name": "runReport", "arguments": { "projectName": "Sample", "generator": "gherkin",
				  "parameters": { "tag": 3 } } }
				"""))).isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("Parameter tag must be a string.");
		assertThatThrownBy(() -> service.callTool(json("""
				{ "name": "runReport", "arguments": { "projectName": "Sample", "generator": "gherkin",
				  "tag": "a", "parameters": { "tag": "b" } } }
				"""))).isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("tag is given twice");
	}

	@Test
	void callsGetProjectContextTool() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getProjectContext", "arguments": { "projectName": "Sample" } }
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		String text = content.get(0).path("text").asString();
		assertThat(text).contains("\"project\"").contains("\"Sample\"").contains("\"openIssues\"");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	/** #338: the minimum severity reaches the gateway, in any case, and filters. */
	@Test
	void openIssuesPassesTheMinimumSeverity() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getOpenIssues",
				  "arguments": { "projectName": "Sample", "minSeverity": "high" } }
				"""));

		assertThat(gateway.minSeveritySeen).isEqualTo(IssueSeverity.HIGH);
		assertThat(readJson(objectMapper.valueToTree(response.get("content")).get(0)
				.path("text").asString())).isEmpty();
	}

	@Test
	void openIssuesWithoutAMinimumSeverityPassesNull() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getOpenIssues", "arguments": { "projectName": "Sample" } }
				"""));

		assertThat(gateway.minSeveritySeen).isNull();
		assertThat(objectMapper.valueToTree(response.get("content")).get(0).path("text").asString())
				.contains("What is the SLA?");
	}

	/** #338: the filter narrows the context's open issues; the rest of it is unchanged. */
	@Test
	void projectContextPassesTheMinimumSeverityToItsOpenIssues() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getProjectContext",
				  "arguments": { "projectName": "Sample", "minSeverity": "HIGH" } }
				"""));

		JsonNode body = readJson(objectMapper.valueToTree(response.get("content")).get(0)
				.path("text").asString());
		assertThat(gateway.minSeveritySeen).isEqualTo(IssueSeverity.HIGH);
		assertThat(body.path("openIssues")).isEmpty();
		assertThat(body.at("/project/name").asString()).isEqualTo("Sample");
	}

	@Test
	void anUnknownMinimumSeverityIsInvalidParamsNamingIt() {
		for (String tool : List.of("getOpenIssues", "getProjectContext")) {
			assertThatThrownBy(() -> service.callTool(json("""
					{ "name": "%s",
					  "arguments": { "projectName": "Sample", "minSeverity": "urgent" } }
					""".formatted(tool))))
					.isInstanceOf(McpInvalidParamsException.class)
					.hasMessage("Unsupported minSeverity value: urgent; expected LOW, MEDIUM or HIGH");
		}
	}

	@Test
	void openIssuesAndProjectContextSchemasOfferAnOptionalMinimumSeverity() {
		for (String tool : List.of("getOpenIssues", "getProjectContext")) {
			JsonNode schema = schemaOf(tool);
			assertThat(schema.at("/properties/minSeverity/enum").toString())
					.isEqualTo("[\"LOW\",\"MEDIUM\",\"HIGH\"]");
			assertThat(schema.at("/required").toString()).isEqualTo("[\"projectName\"]");
		}
	}

	// ---- #387: the AI review tools ---------------------------------------------------------------

	/** A recording AI review backend: a run per call, CONFLICT for a goal named 99. */
	private static final class FakeAiReviewGateway implements AiReviewGateway {
		String lastCall;

		@Override
		public AiReviewRequestDto requestReview(String projectName, String entityType,
				long entityId) throws GatewayException {
			if (entityId == 99) {
				throw new GatewayException(GatewayException.Kind.CONFLICT,
						"AI review of goals is switched off for this project.");
			}
			lastCall = "request " + projectName + " " + entityType + " " + entityId;
			return new AiReviewRequestDto("run-1", null);
		}

		@Override
		public Optional<AiReviewDto> latestReview(String projectName, String entityType,
				long entityId, String taskType) {
			lastCall = "latest " + projectName + " " + entityType + " " + entityId + " " + taskType;
			return entityId == 0 ? Optional.empty()
					: Optional.of(new AiReviewDto("run-1", "SUCCEEDED", null, null, 12L, null, null,
							"Looks fine.", 0, List.of(), 0, "ai-review-goal", "1", 0, "BUNDLED"));
		}
	}

	private McpReadService aiService(FakeAiReviewGateway ai, boolean aiEnabled, boolean writes) {
		McpReadService s = new McpReadService(new StubProjectQueryGateway(),
				new McpWriteService(null, GatewayCommandCatalog.empty(), objectMapper, writes),
				McpRateLimiter.NOOP, objectMapper);
		s.setAiReviewGateway(ai);
		s.setAiEnabled(aiEnabled);
		return s;
	}

	@SuppressWarnings("unchecked")
	private static List<String> toolNames(McpReadService s) {
		return ((List<McpToolDescriptor>) s.listTools().get("tools")).stream()
				.map(McpToolDescriptor::name).toList();
	}

	@Test
	void theAiReviewToolsAreOfferedOnlyWhenAiIsOnAndRequestingOnlyWithWrites() {
		FakeAiReviewGateway ai = new FakeAiReviewGateway();
		assertThat(toolNames(service)).doesNotContain("getAiReview", "requestAiReview");
		assertThat(toolNames(aiService(ai, false, true)))
				.doesNotContain("getAiReview", "requestAiReview");
		assertThat(toolNames(aiService(ai, true, false))).contains("getAiReview")
				.doesNotContain("requestAiReview");
		assertThat(toolNames(aiService(ai, true, true))).contains("getAiReview", "requestAiReview");
		assertThat(toolNames(aiService(null, true, true)))
				.doesNotContain("getAiReview", "requestAiReview");
	}

	@Test
	void requestAiReviewPassesTheEntityAndReturnsTheRun() {
		FakeAiReviewGateway ai = new FakeAiReviewGateway();
		Map<String, Object> response = aiService(ai, true, true).callTool(json("""
				{ "name": "requestAiReview",
				  "arguments": { "projectName": "Sample", "entityType": "Goal", "entityId": 10 } }
				"""));

		assertThat(ai.lastCall).isEqualTo("request Sample Goal 10");
		assertThat(readJson(objectMapper.valueToTree(response.get("content")).get(0)
				.path("text").asString()).path("runId").asString()).isEqualTo("run-1");
	}

	@Test
	void anUnavailableReviewIsInvalidParamsWithTheReason() {
		assertThatThrownBy(() -> aiService(new FakeAiReviewGateway(), true, true).callTool(json("""
				{ "name": "requestAiReview",
				  "arguments": { "projectName": "Sample", "entityType": "Goal", "entityId": 99 } }
				""")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("AI review of goals is switched off for this project.");
	}

	@Test
	void requestAiReviewIsRefusedWhenWritesAreOff() {
		assertThatThrownBy(() -> aiService(new FakeAiReviewGateway(), true, false).callTool(json("""
				{ "name": "requestAiReview",
				  "arguments": { "projectName": "Sample", "entityType": "Goal", "entityId": 10 } }
				""")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("requel.gateway.write.enabled");
	}

	@Test
	void getAiReviewReadsTheLatestRunWithTheTaskTypeOrNull() {
		FakeAiReviewGateway ai = new FakeAiReviewGateway();
		McpReadService s = aiService(ai, true, false);
		Map<String, Object> response = s.callTool(json("""
				{ "name": "getAiReview", "arguments": { "projectName": "Sample",
				  "entityType": "Goal", "entityId": 10, "taskType": "POLICY_REVIEW" } }
				"""));
		assertThat(ai.lastCall).isEqualTo("latest Sample Goal 10 POLICY_REVIEW");
		JsonNode body = readJson(objectMapper.valueToTree(response.get("content")).get(0)
				.path("text").asString());
		assertThat(body.path("status").asString()).isEqualTo("SUCCEEDED");
		assertThat(body.path("summary").asString()).isEqualTo("Looks fine.");

		Map<String, Object> never = s.callTool(json("""
				{ "name": "getAiReview", "arguments": { "projectName": "Sample",
				  "entityType": "Goal", "entityId": 0 } }
				"""));
		assertThat(objectMapper.valueToTree(never.get("content")).get(0).path("text").asString())
				.isEqualTo("null");
	}

	@Test
	void theAiReviewSchemasNameTheReviewableTypesAndRequireTheEntity() {
		McpReadService s = aiService(new FakeAiReviewGateway(), true, true);
		@SuppressWarnings("unchecked")
		List<McpToolDescriptor> tools = (List<McpToolDescriptor>) s.listTools().get("tools");
		for (String name : List.of("getAiReview", "requestAiReview")) {
			JsonNode schema = objectMapper.valueToTree(tools.stream()
					.filter(t -> name.equals(t.name())).findFirst().orElseThrow().inputSchema());
			assertThat(schema.at("/properties/entityType/enum").toString()).isEqualTo(
					"[\"Goal\",\"Story\",\"Actor\",\"UseCase\",\"Scenario\",\"Step\",\"GlossaryTerm\"]");
			assertThat(schema.at("/required").toString())
					.isEqualTo("[\"projectName\",\"entityType\",\"entityId\"]");
			schema.path("properties").forEach(p -> assertThat(p.path("description").asString())
					.isNotBlank());
		}
	}

	@Test
	void callsGetProjectContentToolWithTheAnnotationMode() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getProjectContent",
				  "arguments": { "projectName": "Sample", "annotations": "open" } }
				"""));

		JsonNode body = readJson(objectMapper.valueToTree(response.get("content")).get(0)
				.path("text").asString());
		assertThat(body.path("annotations").asString()).isEqualTo("OPEN");
		assertThat(body.at("/goals/0/text").asString()).isEqualTo("Stub goal text");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void getProjectContentWithoutAModePassesNull() {
		Map<String, Object> response = service.callTool(json("""
				{ "name": "getProjectContent", "arguments": { "projectName": "Sample" } }
				"""));

		JsonNode body = readJson(objectMapper.valueToTree(response.get("content")).get(0)
				.path("text").asString());
		assertThat(body.path("annotations").asString()).isEqualTo("ALL");
	}

	@Test
	void getProjectContentSchemaOffersTheThreeAnnotationModes() {
		JsonNode schema = schemaOf("getProjectContent");
		assertThat(schema.at("/properties/annotations/enum").toString())
				.isEqualTo("[\"none\",\"open\",\"all\"]");
		assertThat(schema.at("/required").toString()).isEqualTo("[\"projectName\"]");
	}

	private JsonNode readJson(String text) {
		try {
			return objectMapper.readTree(text);
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void draftAnnotationReturnsUnpersistedDraft() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "draftAnnotation",
				  "arguments": {
				    "entityType": "Goal", "entityId": 10, "kind": "ISSUE",
				    "text": "Clarify the SLA"
				  }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		String text = content.get(0).path("text").asString();
		assertThat(text).contains("CREATE_OR_UPDATE_ISSUE").contains("Clarify the SLA")
				.contains("Goal");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void draftAnnotationRejectsUnknownKind() {
		assertThatThrownBy(() -> service.callTool(json("""
				{
				  "name": "draftAnnotation",
				  "arguments": { "entityType": "Goal", "entityId": 10, "kind": "BOGUS",
				    "text": "x" }
				}
				""")))
				.isInstanceOf(McpInvalidParamsException.class);
	}

	@Test
	void draftAnnotationNormalisesSeverity() {
		// #271: case-insensitive, and the draft carries the upper-case name EditIssue stores.
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "draftAnnotation",
				  "arguments": {
				    "entityType": "Goal", "entityId": 10, "kind": "ISSUE",
				    "text": "Admin console may be open to the whole tenant", "severity": "high"
				  }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		JsonNode draft = json(content.get(0).path("text").asString());
		assertThat(draft.path("severity").asString()).isEqualTo("HIGH");
		assertThat(response.get("isError")).isEqualTo(false);
	}

	@Test
	void draftAnnotationWithoutSeverityLeavesItNull() {
		Map<String, Object> response = service.callTool(json("""
				{
				  "name": "draftAnnotation",
				  "arguments": { "entityType": "Goal", "entityId": 10, "kind": "ISSUE",
				    "text": "Clarify the SLA" }
				}
				"""));

		JsonNode content = objectMapper.valueToTree(response.get("content"));
		JsonNode draft = json(content.get(0).path("text").asString());
		assertThat(draft.path("severity").isNull() || draft.path("severity").isMissingNode())
				.isTrue();
	}

	/**
	 * Issue #296: an issue draft's mustResolve defaults to false, as EditIssue's mustBeResolved
	 * does, so a draft saved as-is makes the issue it describes. It used to default to true.
	 */
	@Test
	void draftAnnotationDefaultsMustResolveToFalseAndKeepsAnExplicitValue() {
		JsonNode defaulted = draft("""
				{ "entityType": "Goal", "entityId": 10, "kind": "ISSUE", "text": "Clarify the SLA" }
				""");
		assertThat(defaulted.at("/metadata/mustResolve").asBoolean(true)).isFalse();

		JsonNode explicit = draft("""
				{ "entityType": "Goal", "entityId": 10, "kind": "ISSUE", "text": "Clarify the SLA",
				  "mustResolve": true }
				""");
		assertThat(explicit.at("/metadata/mustResolve").asBoolean(false)).isTrue();
	}

	private JsonNode draft(String arguments) {
		Map<String, Object> response = service.callTool(json(
				"{ \"name\": \"draftAnnotation\", \"arguments\": " + arguments + " }"));
		JsonNode content = objectMapper.valueToTree(response.get("content"));
		return json(content.get(0).path("text").asString());
	}

	@Test
	void draftAnnotationRejectsUnknownSeverity() {
		// #271: an unrecognised severity is an error, not a silent drop.
		assertThatThrownBy(() -> service.callTool(json("""
				{
				  "name": "draftAnnotation",
				  "arguments": { "entityType": "Goal", "entityId": 10, "kind": "ISSUE",
				    "text": "x", "severity": "urgent" }
				}
				""")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("urgent");
	}

	@Test
	@SuppressWarnings("unchecked")
	void draftAnnotationSchemaListsTheSeverityVocabulary() {
		List<McpToolDescriptor> tools = (List<McpToolDescriptor>) service.listTools().get("tools");
		McpToolDescriptor draft = tools.stream()
				.filter(t -> "draftAnnotation".equals(t.name())).findFirst().orElseThrow();
		JsonNode schema = objectMapper.valueToTree(draft.inputSchema());
		assertThat(schema.at("/properties/severity/enum").toString())
				.isEqualTo("[\"LOW\",\"MEDIUM\",\"HIGH\"]");
	}

	@SuppressWarnings("unchecked")
	private List<McpToolDescriptor> readTools() {
		return (List<McpToolDescriptor>) service.listTools().get("tools");
	}

	private JsonNode schemaOf(String toolName) {
		McpToolDescriptor tool = readTools().stream().filter(t -> toolName.equals(t.name()))
				.findFirst().orElseThrow();
		return objectMapper.valueToTree(tool.inputSchema());
	}

	/**
	 * Issue #296: every read tool reaches a caller with a real description. This service is
	 * built read-only, so {@code listTools()} returns exactly the read tools; a new one (#274,
	 * #72) added without text fails here.
	 */
	@Test
	void everyReadToolIsDescribed() {
		assertThat(readTools()).isNotEmpty().allSatisfy(tool -> assertThat(tool.description())
				.as(tool.name()).isNotBlank().hasSizeGreaterThan(40).endsWith("."));
	}

	/** Issue #296: every property of every read tool's input schema says what it is. */
	@Test
	void everyReadToolPropertyIsDescribed() {
		for (McpToolDescriptor tool : readTools()) {
			JsonNode properties = objectMapper.valueToTree(tool.inputSchema()).path("properties");
			properties.properties().forEach(property -> assertThat(
					property.getValue().path("description").asString())
					.as(tool.name() + "." + property.getKey()).isNotBlank());
		}
	}

	/**
	 * Issue #296: {@code entityType} is an enum where the accepted set is fixed. The detail reads
	 * accept only the types {@code InProcessQueryGateway.getEntity} switches on; the annotation
	 * reads accept every annotatable type. {@code McpToolCatalogLockstepIT} pins both lists to
	 * the running application.
	 */
	@Test
	void entityTypeIsAnEnumOfTheTypesEachToolAccepts() {
		for (String tool : List.of("getEntity", "getEntityNeighbors")) {
			assertThat(schemaOf(tool).at("/properties/entityType/enum").toString()).as(tool)
					.isEqualTo(objectMapper.valueToTree(QueryDescriptions.READABLE_ENTITY_TYPES)
							.toString());
		}
		for (String tool : List.of("getAnnotations", "draftAnnotation")) {
			assertThat(schemaOf(tool).at("/properties/entityType/enum").toString()).as(tool)
					.isEqualTo(objectMapper.valueToTree(QueryDescriptions.ANNOTATABLE_ENTITY_TYPES)
							.toString());
		}
	}

	/**
	 * The entityType descriptions spell the lists out in prose because the CLI shows them as
	 * picocli annotation text, which must be a constant; this keeps the prose and the lists in step.
	 */
	@Test
	void entityTypeDescriptionsNameEveryAcceptedType() {
		assertThat(QueryDescriptions.READABLE_ENTITY_TYPE)
				.contains(QueryDescriptions.READABLE_ENTITY_TYPES);
		assertThat(QueryDescriptions.ANNOTATABLE_ENTITY_TYPE)
				.contains(QueryDescriptions.ANNOTATABLE_ENTITY_TYPES);
	}

	/** Picocli formats description text, so a stray per-cent sign would break the CLI help. */
	@Test
	void readDescriptionsHoldNoPercentSign() throws IllegalAccessException {
		for (java.lang.reflect.Field field : QueryDescriptions.class.getFields()) {
			if (field.getType() == String.class) {
				assertThat((String) field.get(null)).as(field.getName()).doesNotContain("%");
			}
		}
	}

	private JsonNode json(String json) {
		try {
			return objectMapper.readTree(json);
		} catch (Exception e) {
			throw new AssertionError(e);
		}
	}

	// ---- #580: the lean project model read -------------------------------------------------------

	@Test
	void getProjectModelIsOfferedAndPassesEntityTypes() throws Exception {
		JsonNode schema = schemaOf("getProjectModel");
		assertThat(schema.at("/properties/entityTypes/type").asString()).isEqualTo("string");
		assertThat(schema.at("/required").toString()).isEqualTo("[\"projectName\"]");
		assertThat(schema.at("/additionalProperties").asBoolean(true)).isFalse();

		Map<String, Object> result = service.callTool(json("""
				{ "name": "getProjectModel",
				  "arguments": { "projectName": "Sample", "entityTypes": "goals" } }
				"""));
		assertThat(result.get("isError")).isEqualTo(false);
		assertThat(result.toString()).contains("GO-STUB01").doesNotContain("annotations");
	}
}
