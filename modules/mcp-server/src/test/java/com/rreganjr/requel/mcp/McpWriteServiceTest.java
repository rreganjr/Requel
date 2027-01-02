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

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayCommandCatalog;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.GatewayResult;
import com.rreganjr.requel.gateway.tracker.UpsertGoalResult;
import com.rreganjr.requel.service.api.dto.UpsertFromSourceResultDto;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class McpWriteServiceTest {

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final GatewayCommandCatalog catalog = McpTestCatalog.sample();

	/** Records the request it receives and returns a canned result (or throws a set exception). */
	private static final class RecordingGateway implements CommandGateway {
		GatewayRequest last;
		GatewayException toThrow;
		Object resultPayload = Map.of("id", 1L, "name", "G");

		@Override
		public GatewayResult execute(GatewayRequest request) throws GatewayException {
			this.last = request;
			if (toThrow != null) {
				throw toThrow;
			}
			return new GatewayResult(request.commandType(), resultPayload);
		}
	}

	private JsonNode json(String raw) {
		try {
			return objectMapper.readTree(raw);
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> asMap(Object value) {
		return (Map<String, Object>) value;
	}

	// ---- opt-in flag ---------------------------------------------------------------------------

	@Test
	void writeToolsAbsentAndRejectedWhenDisabled() {
		McpWriteService disabled = new McpWriteService(new RecordingGateway(), catalog,
				objectMapper, false);
		assertThat(disabled.toolDescriptors()).isEmpty();
		assertThat(disabled.handles("EditGoal")).isTrue();
		assertThatThrownBy(() -> disabled.call("EditGoal",
				json("{\"projectName\":\"P\",\"name\":\"G\"}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("disabled");
	}

	/**
	 * Issue #242 AC: with writes disabled, {@code DeleteProject} is neither offered nor
	 * dispatchable — the flag is the coarse off switch for the whole write surface, and a
	 * whole-project delete is the one it most needs to hold for.
	 */
	@Test
	void deleteProjectAbsentAndRejectedWhenWritesDisabled() {
		McpWriteService disabled = new McpWriteService(new RecordingGateway(), catalog,
				objectMapper, false);
		assertThat(disabled.toolDescriptors()).extracting(McpToolDescriptor::name)
				.doesNotContain("DeleteProject");
		assertThatThrownBy(() -> disabled.call("DeleteProject", json("{\"projectName\":\"P\"}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("disabled");
		// The generic escape hatch cannot be used to smuggle it past the flag either.
		assertThatThrownBy(() -> disabled.call(McpWriteService.RUN_COMMAND,
				json("{\"commandType\":\"DeleteProject\",\"input\":{\"projectName\":\"P\"}}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("disabled");
	}

	/** Issue #242: with writes enabled the typed tool forwards its arguments unchanged. */
	@Test
	void deleteProjectTypedToolForwardsProjectNameAndVersion() {
		RecordingGateway gw = new RecordingGateway();
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);

		svc.call("DeleteProject", json("{\"projectName\":\"P\",\"version\":3}"));

		assertThat(gw.last.commandType()).isEqualTo("DeleteProject");
		assertThat(asMap(gw.last.input()))
				.containsEntry("projectName", "P")
				.containsEntry("version", 3);
	}

	@Test
	void readServiceOmitsWriteToolsWhenDisabled() {
		McpReadService readOnly = new McpReadService(new StubProjectQueryGateway(), objectMapper);
		Map<String, Object> tools = readOnly.listTools();
		@SuppressWarnings("unchecked")
		List<McpToolDescriptor> descriptors = (List<McpToolDescriptor>) tools.get("tools");
		assertThat(descriptors).noneMatch(d -> d.name().startsWith("runCommand")
				|| d.name().equals("EditGoal"));
	}

	@Test
	void writeToolsListedWhenEnabled() {
		McpWriteService enabled = new McpWriteService(new RecordingGateway(), catalog,
				objectMapper, true);
		assertThat(enabled.toolDescriptors()).extracting(McpToolDescriptor::name)
				.contains("runCommand", "EditProject", "DeleteProject", "EditGoal",
						"AddGoalToGoalContainer", "EditNote", "EditIssue",
						McpWriteService.UPSERT_GOAL);
	}

	@Test
	@SuppressWarnings("unchecked")
	void typedToolSchemaCarriesAllowedValues() {
		// Issue #257: an @AllowedValues field reaches the MCP client as a JSON-schema enum.
		McpWriteService enabled = new McpWriteService(new RecordingGateway(), catalog,
				objectMapper, true);
		McpToolDescriptor editIssue = enabled.toolDescriptors().stream()
				.filter(d -> d.name().equals("EditIssue")).findFirst().orElseThrow();
		Map<String, Object> props = (Map<String, Object>) editIssue.inputSchema().get("properties");
		assertThat((Map<String, Object>) props.get("severity"))
				.containsEntry("enum", List.of("LOW", "MEDIUM", "HIGH"));
	}

	// ---- composite tool: upsertGoalFromRequirement (issue #71) ---------------------------------

	/** CommandGateway double answering UpsertFromSource (#272) and recording the carried client id. */
	private static final class UpsertRecordingGateway implements CommandGateway {
		String upsertClientId;
		Map<String, Object> goal;
		long nextGoalId = 1;

		@Override
		public GatewayResult execute(GatewayRequest request) {
			if (!"UpsertFromSource".equals(request.commandType())) {
				throw new IllegalArgumentException(request.commandType());
			}
			upsertClientId = request.clientId();
			goal = asMap(asMap(request.input()).get("input"));
			return new GatewayResult("UpsertFromSource", new UpsertFromSourceResultDto("CREATED",
					"Goal", nextGoalId++, (String) goal.get("name"), null, false, null, List.of(),
					null));
		}
	}

	@Test
	void upsertRejectedWhenDisabled() {
		McpWriteService disabled = new McpWriteService(new RecordingGateway(), catalog,
				objectMapper, false);
		assertThatThrownBy(() -> disabled.call(McpWriteService.UPSERT_GOAL,
				json("{\"projectName\":\"P\",\"criterionText\":\"x\",\"sourceSystem\":\"jira\","
						+ "\"sourceRef\":\"R\"}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("disabled");
	}

	@Test
	void upsertMissingRequiredArgMapsToInvalidParams() {
		McpWriteService svc = new McpWriteService(new UpsertRecordingGateway(),
				new StubProjectQueryGateway(), catalog, objectMapper, true);
		// sourceRef omitted.
		assertThatThrownBy(() -> svc.call(McpWriteService.UPSERT_GOAL,
				json("{\"projectName\":\"P\",\"criterionText\":\"x\",\"sourceSystem\":\"jira\"}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("sourceRef");
	}

	/** #705: asString() makes text of a number, as asText() did. The tool takes only text. */
	@Test
	void upsertRefusesARequiredArgThatIsNotText() {
		UpsertRecordingGateway gw = new UpsertRecordingGateway();
		McpWriteService svc = new McpWriteService(gw, new StubProjectQueryGateway(), catalog,
				objectMapper, true);
		for (String sourceRef : List.of("null", "12", "[\"R-1\"]")) {
			assertThatThrownBy(() -> svc.call(McpWriteService.UPSERT_GOAL,
					json("{\"projectName\":\"P\",\"criterionText\":\"x\",\"sourceSystem\":\"jira\","
							+ "\"sourceRef\":" + sourceRef + "}"))).as(sourceRef)
					.isInstanceOf(McpInvalidParamsException.class)
					.hasMessage("Missing required string field: sourceRef");
		}
		assertThatThrownBy(() -> svc.call(McpWriteService.UPSERT_GOAL, null))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessage("Missing required string field: projectName");
		assertThat(gw.goal).as("nothing was written").isNull();
	}

	/** An optional argument that is null or not text counts as not given. */
	@Test
	void upsertLeavesOutAnOptionalArgThatIsNullOrNotText() {
		UpsertRecordingGateway gw = new UpsertRecordingGateway();
		McpWriteService svc = new McpWriteService(gw, new StubProjectQueryGateway(), catalog,
				objectMapper, true);

		svc.call(McpWriteService.UPSERT_GOAL, json("{\"projectName\":\"P\",\"criterionText\":\"Lend tools.\","
				+ "\"sourceSystem\":\"jira\",\"sourceRef\":\"R-1\",\"name\":null,\"text\":7}"));

		// without a name or a text, both come from the criterion
		assertThat(gw.goal.get("name")).isEqualTo("Lend tools");
		assertThat(gw.goal.get("text")).isEqualTo("Lend tools.");
	}

	@Test
	void upsertCreatesGoalAndCarriesClientIdFromContext() {
		UpsertRecordingGateway gw = new UpsertRecordingGateway();
		McpWriteService svc = new McpWriteService(gw, new StubProjectQueryGateway(), catalog,
				objectMapper, true);
		McpClientContext.setClientId("claude-desktop");
		Object result;
		try {
			result = svc.call(McpWriteService.UPSERT_GOAL,
					json("{\"projectName\":\"P\",\"criterionText\":\"Users can export CSV.\","
							+ "\"sourceSystem\":\"jira\",\"sourceRef\":\"R-1\"}"));
		} finally {
			McpClientContext.clear();
		}
		assertThat(result).isInstanceOf(UpsertGoalResult.class);
		UpsertGoalResult upsert = (UpsertGoalResult) result;
		assertThat(upsert.created()).isTrue();
		assertThat(upsert.goalId()).isNotNull();
		assertThat(upsert.status()).isEqualTo("CREATED");
		assertThat(gw.upsertClientId).isEqualTo("claude-desktop");
	}

	// ---- delegation ----------------------------------------------------------------------------

	@Test
	void runCommandForwardsTypeAndInput() {
		RecordingGateway gw = new RecordingGateway();
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		Object result = svc.call("runCommand",
				json("{\"commandType\":\"EditGoal\",\"input\":{\"projectName\":\"P\",\"name\":\"G\"}}"));
		assertThat(gw.last.commandType()).isEqualTo("EditGoal");
		assertThat(gw.last.input()).isInstanceOf(Map.class);
		assertThat(asMap(gw.last.input())).containsEntry("projectName", "P")
				.containsEntry("name", "G");
		assertThat(result).isEqualTo(gw.resultPayload);
	}

	@Test
	void clientIdFromContextIsCarriedIntoGatewayRequest() {
		RecordingGateway gw = new RecordingGateway();
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		McpClientContext.setClientId("claude-desktop");
		try {
			svc.call("EditGoal", json("{\"projectName\":\"P\",\"name\":\"G\"}"));
		} finally {
			McpClientContext.clear();
		}
		assertThat(gw.last.clientId()).isEqualTo("claude-desktop");
	}

	@Test
	void typedToolFixesCommandTypeAndForwardsArgs() {
		RecordingGateway gw = new RecordingGateway();
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		svc.call("EditGoal",
				json("{\"projectName\":\"P\",\"name\":\"G\",\"text\":\"T\"}"));
		assertThat(gw.last.commandType()).isEqualTo("EditGoal");
		assertThat(asMap(gw.last.input()))
				.containsEntry("projectName", "P")
				.containsEntry("name", "G")
				.containsEntry("text", "T");
	}

	@Test
	void voidResultBecomesOkPayload() {
		RecordingGateway gw = new RecordingGateway();
		gw.resultPayload = null; // e.g. AddGoalToGoalContainer returns no DTO
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		Object result = svc.call("AddGoalToGoalContainer",
				json("{\"projectName\":\"P\",\"goalId\":1,\"goalContainerId\":2,"
						+ "\"containerType\":\"Project\"}"));
		assertThat(asMap(result)).containsEntry("ok", true)
				.containsEntry("commandType", "AddGoalToGoalContainer");
	}

	// ---- error mapping -------------------------------------------------------------------------

	@Test
	void notAllowedMapsToInvalidParams() {
		RecordingGateway gw = new RecordingGateway();
		gw.toThrow = new GatewayException(GatewayException.Kind.NOT_ALLOWED, "denied");
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		assertThatThrownBy(() -> svc.call("EditGoal",
				json("{\"projectName\":\"P\",\"name\":\"G\"}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("denied");
	}

	@Test
	void executionErrorMapsToIllegalState() {
		RecordingGateway gw = new RecordingGateway();
		gw.toThrow = new GatewayException(GatewayException.Kind.EXECUTION_ERROR, "boom");
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		assertThatThrownBy(() -> svc.call("EditGoal",
				json("{\"projectName\":\"P\",\"name\":\"G\"}")))
				.isInstanceOf(IllegalStateException.class)
				.hasMessageContaining("boom");
	}

	/** #345: a conflict (name taken, stale version) is the caller's to fix, so INVALID_PARAMS. */
	@Test
	void conflictMapsToInvalidParams() {
		RecordingGateway gw = new RecordingGateway();
		gw.toThrow = new GatewayException(GatewayException.Kind.CONFLICT, "name already taken");
		McpWriteService svc = new McpWriteService(gw, catalog, objectMapper, true);
		assertThatThrownBy(() -> svc.call("EditGoal",
				json("{\"projectName\":\"P\",\"name\":\"G\"}")))
				.isInstanceOf(McpInvalidParamsException.class)
				.hasMessageContaining("name already taken");
	}
}
