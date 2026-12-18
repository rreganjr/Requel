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
package com.rreganjr.requel.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.server.ResponseStatusException;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.mcp.McpReadService;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.service.api.dto.DiagramDto;
import com.rreganjr.requel.user.User;

/**
 * #575: the UML diagrams over REST, the gateway (by use case id and by key) and MCP give the same
 * text, and the errors are the right ones.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class UmlDiagramIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private QueryGateway queryGateway;

	@Autowired
	private McpReadService mcpReadService;

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private String projectName;
	private String token;
	private long checkOut;
	private long otherScenario;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		String ts = Long.toString(System.nanoTime());
		token = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"admin\",\"password\":\"admin\"}"))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asText();
		newProject("uml-" + ts);
		ok(command("EditActor", Map.of("projectName", projectName, "name", "Visitor", "text", "")));
		ok(command("EditActor", Map.of("projectName", projectName, "name", "Payment Provider", "text", "")));
		checkOut = ok(command("EditUseCase", Map.of("projectName", projectName, "name", "Check out",
				"text", "", "primaryActorName", "Visitor", "steps", List.of(
						step("reviews what they chose", "PRIMARY_ACTOR", null),
						step("sends the order total to the payment provider", "SYSTEM", null),
						step("takes the payment", "NAMED", "Payment Provider"),
						step("shows a confirmation", "SYSTEM", null))))).get("id").asLong();
		otherScenario = ok(command("EditScenario", Map.of("projectName", projectName,
				"name", "Not this use case's", "steps", List.of(step("does something", null, null)))))
				.get("id").asLong();
	}

	@Test
	void restGatewayAndMcpGiveTheSameText() throws Exception {
		String key = jdbcTemplate.queryForObject("SELECT entity_key FROM usecases WHERE id = ?",
				String.class, checkOut);
		for (String format : List.of("mermaid", "plantuml")) {
			for (String type : List.of("activity", "sequence")) {
				String rest = ok(rest("/use-cases/" + checkOut + "/diagrams/" + type + "?format=" + format))
						.get("text").asText();
				String byId = asAdmin(() -> queryGateway.getDiagram(projectName, type,
						Long.toString(checkOut), null, null, null, null, format)).text();
				String byKey = asAdmin(() -> queryGateway.getDiagram(projectName, type, key, null, null, null, null, format))
						.text();
				String mcp = mcp(Map.of("projectName", projectName, "type", type, "useCase", key,
						"format", format));
				assertThat(byId).as(type + " " + format).isEqualTo(rest);
				assertThat(byKey).isEqualTo(rest);
				assertThat(mcp).isEqualTo(rest);
			}
		}
		String usecases = ok(rest("/diagrams/usecases?format=plantuml")).get("text").asText();
		assertThat(asAdmin(() -> queryGateway.getDiagram(projectName, "usecases", null, null, null, null, null, "plantuml"))
				.text()).isEqualTo(usecases);
		assertThat(usecases).contains("usecase \"Check out\" as UC" + checkOut)
				.contains("actor \"Payment Provider\"");
	}

	@Test
	void theSequenceFollowsTheStepRoles() throws Exception {
		DiagramDto d = asAdmin(() -> queryGateway.getDiagram(projectName, "sequence",
				Long.toString(checkOut), null, null, null, null, "plantuml"));

		assertThat(d.title()).isEqualTo("Check out: Check out");
		assertThat(d.text()).contains("P -> System : reviews what they chose")
				.containsPattern("System -> N\\d+ : sends the order total to the payment provider")
				.containsPattern("N\\d+ --> System : takes the payment")
				.contains("System --> P : shows a confirmation");
	}

	@Test
	void badRequestsGetTheRightStatus() throws Exception {
		assertStatus(rest("/use-cases/" + checkOut + "/diagrams/class"), 400);
		assertStatus(rest("/use-cases/" + checkOut + "/diagrams/activity?format=svg"), 400);
		assertStatus(rest("/diagrams/usecases?format=svg"), 400);
		assertStatus(rest("/use-cases/999999999/diagrams/activity"), 404);
		assertStatus(rest("/use-cases/" + checkOut + "/diagrams/activity?scenarioId=" + otherScenario), 404);
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "activity", null, null, null, null, null, null)))
				.isInstanceOf(ResponseStatusException.class).hasMessageContaining("needs a use case");
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "sequence",
				Long.toString(checkOut), null, null, null, null, "svg")))
				.isInstanceOf(ResponseStatusException.class).hasMessageContaining("svg");
		// #609: a lookup argument that matches nothing says which one, and what it takes.
		assertThat(rest("/use-cases/999999999/diagrams/activity").andReturn().getResponse().getContentAsString())
				.contains("useCase takes");
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "activity", "999999999",
				null, null, null, null, null)))
				.isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason())
						.contains("use case 999999999").contains("useCase takes"));
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "activity",
				Long.toString(checkOut), otherScenario, null, null, null, null)))
				.isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason()).contains("scenarioId takes"));
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "goals", null, null,
				"999999999", null, null, null)))
				.isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason()).contains("goal takes"));
		// #614: a name, or a key that matches nothing, for useCase and goal
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "sequence", "Check out",
				null, null, null, null, null)))
				.isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason())
						.isEqualTo("No use case \"Check out\" in project \"" + projectName
								+ "\": useCase takes the id or key (UC-...) of one of its use cases."));
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "goals", null, null,
				"GO-ZZZZZZ", null, null, null)))
				.isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason())
						.isEqualTo("No goal \"GO-ZZZZZZ\" in project \"" + projectName
								+ "\": goal takes the id or key (GO-...) of one of its goals."));
	}

	/** #577: the goal graph over REST, the gateway (goal by id or key) and MCP, and its refusals. */
	@Test
	void theGoalGraphIsTheSameEverywhereAndMarksConstraintsAndConflicts() throws Exception {
		long secure = goal("Secure and trustworthy");
		long https = goal("Served over HTTPS");
		long fast = goal("Fast pages");
		long media = goal("Rich media on every page");
		long unrelated = goal("Unrelated");
		relate("Served over HTTPS", "Refines", "Secure and trustworthy");
		relate("Rich media on every page", "Conflicts", "Fast pages");
		JsonNode tag = ok(command("EditTag", Map.of("projectName", projectName, "value", "constraint")));
		ok(command("AssignTag", Map.of("tagId", tag.get("id").asLong(), "entityType", "Goal",
				"entityId", https)));
		String key = jdbcTemplate.queryForObject("SELECT entity_key FROM goals WHERE id = ?", String.class,
				https);

		String rest = ok(rest("/diagrams/goals?format=plantuml")).get("text").asText();
		assertThat(rest).contains("G" + https + " -up-> G" + secure + " : refines")
				.contains("as G" + https + " <<constraint>>")
				.containsPattern("G(" + fast + "|" + media + ") -\\[#D32F2F,dashed\\]- G(" + fast + "|" + media
						+ ") : conflicts")
				.contains("as G" + unrelated);
		assertThat(asAdmin(() -> queryGateway.getDiagram(projectName, "goals", null, null, null, null, null,
				"plantuml")).text()).isEqualTo(rest);
		assertThat(mcp(Map.of("projectName", projectName, "type", "goals", "format", "plantuml")))
				.isEqualTo(rest);

		String around = ok(rest("/diagrams/goals?goal=" + https + "&depth=1")).get("text").asText();
		assertThat(around).contains("class G" + https + " focus").contains("G" + secure + "[")
				.doesNotContain("G" + unrelated + "[");
		assertThat(asAdmin(() -> queryGateway.getDiagram(projectName, "goals", null, null, key, 1, null, null))
				.text()).isEqualTo(around);
		assertThat(mcp(Map.of("projectName", projectName, "type", "goals", "goal", key, "depth", 1)))
				.isEqualTo(around);

		assertStatus(rest("/diagrams/goals?goal=" + https + "&depth=4"), 400);
		assertStatus(rest("/diagrams/goals?format=svg"), 400);
		assertStatus(rest("/diagrams/goals?goal=999999999"), 404);
		String useCaseKey = jdbcTemplate.queryForObject("SELECT entity_key FROM usecases WHERE id = ?",
				String.class, checkOut);
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "goals", null, null,
				useCaseKey, null, null, null))).isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("not a goal");
	}

	@Test
	void theDefaultFormatIsMermaid() throws Exception {
		JsonNode d = ok(rest("/use-cases/" + checkOut + "/diagrams/activity"));
		assertThat(d.get("format").asText()).isEqualTo("mermaid");
		assertThat(d.get("text").asText()).startsWith("---\ntitle: ").contains("flowchart TD");
	}

	// ── helpers ──────────────────────────────────────────────────────────────────────────────

	private static Map<String, Object> step(String name, String role, String actor) {
		Map<String, Object> step = new LinkedHashMap<>();
		step.put("name", name);
		step.put("isScenario", false);
		if (role != null) {
			step.put("actorRole", role);
		}
		if (actor != null) {
			step.put("actorName", actor);
		}
		return step;
	}

	private long goal(String name) throws Exception {
		return ok(command("EditGoal", Map.of("projectName", projectName, "name", name, "text", name)))
				.get("id").asLong();
	}

	private void relate(String from, String type, String to) throws Exception {
		ok(command("EditGoalRelation", Map.of("projectName", projectName, "fromGoalName", from,
				"toGoalName", to, "relationType", type)));
	}

	private String mcp(Map<String, Object> arguments) throws Exception {
		JsonNode request = objectMapper.valueToTree(Map.of("name", "getDiagram", "arguments", arguments));
		Map<String, Object> response = asAdmin(() -> mcpReadService.callTool(request));
		JsonNode content = objectMapper.valueToTree(response.get("content"));
		return objectMapper.readTree(content.get(0).path("text").asText()).get("text").asText();
	}

	private void newProject(String name) throws Exception {
		projectName = name;
		User admin = getUserRepository().findUserByUsername("admin");
		EditProjectCommand projectCommand = getProjectCommandFactory().newEditProjectCommand();
		projectCommand.setEditedBy(admin);
		projectCommand.setName(name);
		projectCommand.setText("UML diagram test");
		projectCommand.setOrganizationName("UmlOrg-" + name);
		getCommandHandler().execute(projectCommand);
	}

	private ResultActions rest(String path) throws Exception {
		return mockMvc.perform(get("/api/projects/" + projectName + path)
				.header("Authorization", "Bearer " + token));
	}

	private ResultActions command(String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input)));
	}

	private JsonNode ok(ResultActions result) throws Exception {
		String body = result.andReturn().getResponse().getContentAsString();
		assertStatus(result, 200);
		JsonNode json = objectMapper.readTree(body);
		return json.has("entity") && json.has("success") ? json.get("entity") : json;
	}

	private static void assertStatus(ResultActions result, int expected) throws Exception {
		assertThat(result.andReturn().getResponse().getStatus())
				.as(result.andReturn().getResponse().getContentAsString()).isEqualTo(expected);
	}

	private interface Call<T> {
		T call() throws Exception;
	}

	private static <T> T asAdmin(Call<T> call) throws Exception {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			return call.call();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}
}
