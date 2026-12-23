/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.service.api.dto.GoalTraceDto;
import com.rreganjr.requel.service.api.dto.TraceGapDto;
import com.rreganjr.requel.service.api.dto.TraceabilityCoverageDto;
import com.rreganjr.requel.service.api.dto.TraceabilityDto;
import com.rreganjr.requel.user.User;

/**
 * #497: the goal matrix and the gaps ({@code GET /api/projects/{name}/traceability} and the
 * gateway), on a project with exactly one of each gap and on a fully linked one.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class TraceabilityIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private QueryGateway queryGateway;

	private String projectName;
	private String token;
	private String ts;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		ts = Long.toString(System.nanoTime());
		token = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"admin\",\"password\":\"admin\"}"))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asText();
	}

	/**
	 * AC1 and AC3: one of each gap kind, each exactly once, beside the near misses that are not
	 * gaps: a sub-scenario under a covered scenario, an actor named only by a step, and a goal
	 * referenced only by a stakeholder (shown in the matrix, not realized).
	 */
	@Test
	void reportsEachGapKindOnceAndTheMatrix() throws Exception {
		newProject("trace-" + ts);
		Fixture f = linkedCore();

		// Gaps, one of each kind.
		long lonely = id(command("EditGoal", Map.of("projectName", projectName, "name", "Lonely goal " + ts,
				"text", "")));
		long sponsor = id(command("EditNonUserStakeholder", Map.of("projectName", projectName,
				"name", "Sponsor " + ts, "text", "")));
		link("AddGoalToGoalContainer", "goalContainerId", sponsor, "goalId", lonely, "Stakeholder");
		long auditor = id(command("EditActor", Map.of("projectName", projectName, "name", "Auditor " + ts)));
		long orphanStory = id(command("EditStory", Map.of("projectName", projectName,
				"name", "Orphan story " + ts, "text", "", "storyTypeName", "Success")));
		long bareUseCase = id(command("EditUseCase", Map.of("projectName", projectName,
				"name", "Bare use case " + ts, "text", "", "primaryActorName", "Clerk " + ts)));
		link("AddGoalToGoalContainer", "goalContainerId", bareUseCase, "goalId", f.goal, "UseCase");
		long goalless = id(command("EditUseCase", Map.of("projectName", projectName,
				"name", "Goalless use case " + ts, "text", "", "primaryActorName", "Clerk " + ts)));
		long strayScenario = id(command("EditScenario", scenario("Stray scenario " + ts,
				List.of(step("wanders off " + ts)))));
		long quiet = id(command("EditNonUserStakeholder", Map.of("projectName", projectName,
				"name", "Quiet " + ts, "text", "")));

		TraceabilityDto trace = asAdmin(() -> queryGateway.getTraceability(projectName));

		Map<String, List<String>> gaps = new HashMap<>();
		trace.gaps().forEach(g -> gaps.computeIfAbsent(g.kind(), k -> new ArrayList<>())
				.add(g.entity().entityType() + ":" + g.entity().id()));
		// #586: no solution element, so no model gaps.
		assertThat(gaps).containsOnlyKeys(TraceGapDto.KINDS.stream().filter(k -> !MODEL_KINDS.contains(k)).toList());
		assertThat(trace.modeled()).isFalse();
		assertThat(gaps.get(TraceGapDto.GOAL_NOT_REALIZED)).containsExactly("Goal:" + lonely);
		assertThat(gaps.get(TraceGapDto.ACTOR_NOT_USED)).containsExactly("Actor:" + auditor);
		assertThat(gaps.get(TraceGapDto.STORY_WITHOUT_GOAL)).containsExactly("Story:" + orphanStory);
		assertThat(gaps.get(TraceGapDto.STORY_NOT_IN_USE_CASE)).containsExactly("Story:" + orphanStory);
		assertThat(gaps.get(TraceGapDto.USE_CASE_WITHOUT_GOAL)).containsExactly("UseCase:" + goalless);
		assertThat(gaps.get(TraceGapDto.SCENARIO_NOT_IN_USE_CASE)).containsExactly("Scenario:" + strayScenario);
		// The admin's user stakeholder has no goals either: every stakeholder counts.
		assertThat(gaps.get(TraceGapDto.STAKEHOLDER_WITHOUT_GOAL)).contains("Stakeholder:" + quiet)
				.doesNotContain("Stakeholder:" + sponsor);
		assertThat(trace.gaps()).extracting(TraceGapDto::kind).isSortedAccordingTo(
				(a, b) -> TraceGapDto.KINDS.indexOf(a) - TraceGapDto.KINDS.indexOf(b));

		// The matrix: every goal in creation order, each referer in its column.
		assertThat(trace.goals()).extracting(g -> g.id()).containsExactly(f.goal, lonely);
		var realized = trace.goals().get(0);
		assertThat(realized.realized()).isTrue();
		assertThat(realized.stories()).extracting(r -> r.id()).containsExactly(f.story);
		assertThat(realized.useCases()).extracting(r -> r.id()).containsExactly(bareUseCase, f.useCase);
		assertThat(realized.actors()).extracting(r -> r.id()).containsExactly(f.clerk);
		assertThat(realized.stakeholders()).extracting(r -> r.id()).containsExactly(f.owner);
		var notRealized = trace.goals().get(1);
		assertThat(notRealized.realized()).isFalse();
		assertThat(notRealized.stakeholders()).extracting(r -> r.id()).containsExactly(sponsor);
		assertThat(realized.elements()).isEmpty();
		assertThat(realized.relationships()).isEmpty();

		// REST answers the same.
		JsonNode rest = ok(mockMvc.perform(get("/api/projects/" + projectName + "/traceability")
				.header("Authorization", "Bearer " + token)));
		assertThat(rest.get("gaps")).hasSize(trace.gaps().size());
		assertThat(rest.get("goals").get(1).get("realized").asBoolean()).isFalse();

		// #615: the orphan story has two kinds of gap and counts once; the assistant's stakeholder
		// isn't checked; no model, so no solution elements.
		List<TraceabilityCoverageDto> summary = summaryMatching(trace);
		assertThat(summary).extracting(TraceabilityCoverageDto::entityType).containsExactly("Goal", "UseCase",
				"SolutionElement", "Stakeholder", "Actor", "Scenario", "Story");
		assertThat(summary).contains(new TraceabilityCoverageDto("Goal", 2, 1),
				new TraceabilityCoverageDto("UseCase", 3, 1), new TraceabilityCoverageDto("SolutionElement", 0, 0),
				new TraceabilityCoverageDto("Actor", 3, 1), new TraceabilityCoverageDto("Story", 2, 1));
		int stakeholders = ok(mockMvc.perform(get("/api/projects/" + projectName + "/stakeholders")
				.header("Authorization", "Bearer " + token))).size();
		assertThat(coverage(summary, "Stakeholder").eligibleCount()).isEqualTo(stakeholders - 1);
	}

	/** AC2: a fully linked project has no gaps (the admin's user stakeholder gets a goal too). */
	@Test
	void aFullyLinkedProjectHasNoGaps() throws Exception {
		newProject("trace-full-" + ts);
		Fixture f = linkedCore();
		JsonNode stakeholders = ok(mockMvc.perform(get("/api/projects/" + projectName + "/stakeholders")
				.header("Authorization", "Bearer " + token)));
		for (JsonNode s : stakeholders) {
			link("AddGoalToGoalContainer", "goalContainerId", s.get("id").asLong(), "goalId", f.goal,
					"Stakeholder");
		}

		TraceabilityDto trace = asAdmin(() -> queryGateway.getTraceability(projectName));

		assertThat(trace.gaps()).isEmpty();
		assertThat(trace.goals()).hasSize(1);
		assertThat(summaryMatching(trace)).allSatisfy(c -> assertThat(c.withGapsCount()).isZero());
	}

	/**
	 * #609: a constraint goal and a goal realized through a goal refining it aren't gaps, and get
	 * their own status; an assistant's stakeholder isn't a stakeholder without goals.
	 */
	@Test
	void constraintsRefinedGoalsAndAssistantsAreNotGaps() throws Exception {
		newProject("trace-609-" + ts);
		Fixture f = linkedCore();
		String parentName = "Fast and reliable " + ts;
		String grandparentName = "Good to use " + ts;
		long parent = id(command("EditGoal", Map.of("projectName", projectName, "name", parentName, "text", "")));
		long grandparent = id(command("EditGoal", Map.of("projectName", projectName, "name", grandparentName,
				"text", "")));
		ok(command("EditGoalRelation", Map.of("projectName", projectName, "fromGoalName", "Fast checkout " + ts,
				"toGoalName", parentName, "relationType", "Refines")));
		ok(command("EditGoalRelation", Map.of("projectName", projectName, "fromGoalName", parentName,
				"toGoalName", grandparentName, "relationType", "Refines")));
		long https = id(command("EditGoal", Map.of("projectName", projectName, "name", "Served over HTTPS " + ts,
				"text", "")));
		JsonNode tag = ok(command("EditTag", Map.of("projectName", projectName, "value", "constraint")));
		ok(command("AssignTag", Map.of("tagId", tag.get("id").asLong(), "entityType", "Goal", "entityId", https)));
		long lonely = id(command("EditGoal", Map.of("projectName", projectName, "name", "Lonely " + ts,
				"text", "")));
		// The assistant is a stakeholder of every project, so it can annotate.
		long assistantId = -1;
		for (JsonNode st : ok(mockMvc.perform(get("/api/projects/" + projectName + "/stakeholders")
				.header("Authorization", "Bearer " + token)))) {
			if ("assistant".equals(st.path("userDetails").path("username").asText())) {
				assistantId = st.get("id").asLong();
			}
		}
		assertThat(assistantId).as("the assistant's stakeholder").isPositive();
		long assistant = assistantId;

		TraceabilityDto trace = asAdmin(() -> queryGateway.getTraceability(projectName));

		Map<Long, String> status = new HashMap<>();
		trace.goals().forEach(g -> status.put(g.id(), g.status()));
		assertThat(status).containsEntry(f.goal, GoalTraceDto.REALIZED)
				.containsEntry(parent, GoalTraceDto.THROUGH_REFINING_GOALS)
				.containsEntry(grandparent, GoalTraceDto.THROUGH_REFINING_GOALS)
				.containsEntry(https, GoalTraceDto.CONSTRAINT)
				.containsEntry(lonely, GoalTraceDto.NOT_REALIZED);
		assertThat(gapIds(trace, TraceGapDto.GOAL_NOT_REALIZED)).containsExactly("Goal:" + lonely);
		assertThat(gapIds(trace, TraceGapDto.STAKEHOLDER_WITHOUT_GOAL)).doesNotContain("Stakeholder:" + assistant);
		// #615: constraints and goals realized through refinement are checked and have no gap.
		assertThat(coverage(summaryMatching(trace), "Goal")).isEqualTo(new TraceabilityCoverageDto("Goal", 5, 1));
	}

	/** An empty project: no goals, no gaps beyond its stakeholders. */
	@Test
	void anEmptyProjectHasNoGoals() throws Exception {
		newProject("trace-empty-" + ts);
		TraceabilityDto trace = asAdmin(() -> queryGateway.getTraceability(projectName));
		assertThat(trace.goals()).isEmpty();
		assertThat(trace.gaps()).allSatisfy(g ->
				assertThat(g.kind()).isEqualTo(TraceGapDto.STAKEHOLDER_WITHOUT_GOAL));
	}

	private static final List<String> MODEL_KINDS = List.of(TraceGapDto.USE_CASE_NOT_REALIZED,
			TraceGapDto.ELEMENT_WITHOUT_USE_CASE);

	/**
	 * #586 AC1: the model gaps and columns. Clerk → Pricing cites the use case, which covers
	 * Pricing and, rolling up, Till and Shop; Pricing's module Rules is still a gap, as are
	 * Ledger and the external Bank, which only uncited relationships reach. Refund is cited by no
	 * relationship.
	 */
	@Test
	void reportsTheModelGapsWithRollUpAndTheGoalsModel() throws Exception {
		newProject("trace-model-" + ts);
		Fixture f = linkedCore();
		long shop = element("Shop", "SYSTEM", null, false);
		long till = element("Till", "CONTAINER", shop, false);
		long ledger = element("Ledger", "CONTAINER", shop, false);
		long pricing = element("Pricing", "COMPONENT", till, false);
		long rules = element("Rules", "MODULE", pricing, false);
		long bank = element("Bank", "SYSTEM", null, true);
		long refund = id(command("EditUseCase", Map.of("projectName", projectName, "name", "Refund " + ts,
				"text", "", "primaryActorName", "Clerk " + ts)));
		long cited = relationship("Actor", f.clerk, pricing, List.of(f.useCase));
		relationship("SolutionElement", till, ledger, List.of());
		relationship("SolutionElement", ledger, bank, List.of());

		TraceabilityDto trace = asAdmin(() -> queryGateway.getTraceability(projectName));

		assertThat(trace.modeled()).isTrue();
		assertThat(gapIds(trace, TraceGapDto.USE_CASE_NOT_REALIZED)).containsExactly("UseCase:" + refund);
		assertThat(gapIds(trace, TraceGapDto.ELEMENT_WITHOUT_USE_CASE))
				.containsExactly("SolutionElement:" + ledger, "SolutionElement:" + rules, "SolutionElement:" + bank)
				.doesNotContain("SolutionElement:" + shop, "SolutionElement:" + till, "SolutionElement:" + pricing);
		var goal = trace.goals().get(0);
		assertThat(goal.elements()).extracting(r -> r.entityType() + ":" + r.id())
				.containsExactly("SolutionElement:" + pricing);
		// #615: Refund has no goal and no relationship, and counts once.
		assertThat(gapIds(trace, TraceGapDto.USE_CASE_WITHOUT_GOAL)).containsExactly("UseCase:" + refund);
		assertThat(summaryMatching(trace)).contains(new TraceabilityCoverageDto("UseCase", 2, 1),
				new TraceabilityCoverageDto("SolutionElement", 6, 3));
		assertThat(goal.relationships()).singleElement().satisfies(r -> {
			assertThat(r.id()).isEqualTo(cited);
			assertThat(r.entityType()).isEqualTo("ModelRelationship");
			assertThat(r.name()).isEqualTo("Clerk " + ts + " → Pricing");
		});

		// AC2: kinds keeps only those gaps and the goals whole, in-process and over REST.
		TraceabilityDto elementsOnly = asAdmin(() -> queryGateway.getTraceability(projectName,
				" ELEMENT_WITHOUT_USE_CASE "));
		assertThat(elementsOnly.gaps()).extracting(TraceGapDto::kind).containsOnly(TraceGapDto.ELEMENT_WITHOUT_USE_CASE)
				.hasSize(3);
		assertThat(elementsOnly.goals()).hasSize(trace.goals().size());
		JsonNode rest = ok(mockMvc.perform(get("/api/projects/" + projectName + "/traceability")
				.param("kinds", "USE_CASE_NOT_REALIZED,GOAL_NOT_REALIZED")
				.header("Authorization", "Bearer " + token)));
		assertThat(rest.get("modeled").asBoolean()).isTrue();
		assertThat(rest.get("gaps")).hasSize(1);
		assertThat(rest.get("gaps").get(0).get("kind").asText()).isEqualTo(TraceGapDto.USE_CASE_NOT_REALIZED);
		assertThat(rest.get("goals").get(0).get("relationships").get(0).get("id").asLong()).isEqualTo(cited);
	}

	/** #586: an unknown kind is refused with the valid kinds, over REST and through the gateway. */
	@Test
	void refusesAnUnknownKind() throws Exception {
		newProject("trace-kinds-" + ts);
		String body = mockMvc.perform(get("/api/projects/" + projectName + "/traceability")
				.param("kinds", "NOPE").header("Authorization", "Bearer " + token))
				.andExpect(status().isBadRequest()).andReturn().getResponse().getContentAsString();
		assertThat(body).contains("Unknown gap kind NOPE").contains(TraceGapDto.ELEMENT_WITHOUT_USE_CASE);
		org.assertj.core.api.Assertions.assertThatThrownBy(
				() -> asAdmin(() -> queryGateway.getTraceability(projectName, "NOPE")))
				.isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
				.hasMessageContaining("Unknown gap kind NOPE");
	}

	/**
	 * #586: the sample's one use-case-citing relationship, Project User → Web application, realizes
	 * both its use cases and covers the Web application and, rolling up, Requel; the other four
	 * elements realize none.
	 */
	@Test
	void theSampleRealizesItsUseCasesThroughTheWebApplication() throws Exception {
		projectName = "trace-sample-" + ts;
		User admin = getUserRepository().findUserByUsername("admin");
		byte[] sampleXml;
		try (java.io.InputStream sample = getClass().getClassLoader().getResourceAsStream("doc/samples/Requel.xml")) {
			sampleXml = java.util.Objects.requireNonNull(sample, "doc/samples/Requel.xml").readAllBytes();
		}
		ImportProjectCommand importCommand = applicationContext.getBean("importProjectCommand",
				ImportProjectCommand.class);
		importCommand.setAnalysisEnabled(false);
		importCommand.setEditedBy(admin);
		importCommand.setName(projectName);
		importCommand.setInputStream(new java.io.ByteArrayInputStream(sampleXml));
		getCommandHandler().execute(importCommand);

		TraceabilityDto trace = asAdmin(() -> queryGateway.getTraceability(projectName,
				String.join(",", MODEL_KINDS)));

		assertThat(trace.modeled()).isTrue();
		assertThat(trace.gaps()).extracting(g -> g.kind() + ":" + g.entity().name()).containsExactlyInAnyOrder(
				"ELEMENT_WITHOUT_USE_CASE:API", "ELEMENT_WITHOUT_USE_CASE:Automated Assistant",
				"ELEMENT_WITHOUT_USE_CASE:Database", "ELEMENT_WITHOUT_USE_CASE:Email");
		assertThat(trace.goals()).filteredOn(g -> !g.useCases().isEmpty()).isNotEmpty().allSatisfy(g -> {
			assertThat(g.elements()).extracting(r -> r.name()).containsExactly("Web application");
			assertThat(g.relationships()).extracting(r -> r.name()).containsExactly("Project User → Web application");
		});
	}

	private long element(String name, String kind, Long parentId, boolean external) throws Exception {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", projectName);
		input.put("name", name);
		input.put("kind", kind);
		input.put("parentId", parentId);
		input.put("external", external);
		return id(command("EditSolutionElement", input));
	}

	private long relationship(String fromType, long fromId, long toId, List<Long> useCaseIds) throws Exception {
		return id(command("EditModelRelationship", Map.of("projectName", projectName, "fromType", fromType,
				"fromId", fromId, "toType", "SolutionElement", "toId", toId, "useCaseIds", useCaseIds)));
	}

	private static List<String> gapIds(TraceabilityDto trace, String kind) {
		return trace.gaps().stream().filter(g -> kind.equals(g.kind()))
				.map(g -> g.entity().entityType() + ":" + g.entity().id()).toList();
	}

	/** #615: the summary, checked against the distinct entities per type in the detail's gaps. */
	private List<TraceabilityCoverageDto> summaryMatching(TraceabilityDto trace) throws Exception {
		List<TraceabilityCoverageDto> summary = objectMapper.convertValue(
				ok(mockMvc.perform(get("/api/projects/" + projectName + "/traceability/summary")
						.header("Authorization", "Bearer " + token))),
				new com.fasterxml.jackson.core.type.TypeReference<List<TraceabilityCoverageDto>>() {});
		Map<String, java.util.Set<Long>> distinct = new HashMap<>();
		trace.gaps().forEach(g -> distinct.computeIfAbsent(g.entity().entityType(), t -> new java.util.HashSet<>())
				.add(g.entity().id()));
		assertThat(summary).allSatisfy(c -> {
			assertThat(c.withGapsCount()).as(c.entityType())
					.isEqualTo(distinct.getOrDefault(c.entityType(), java.util.Set.of()).size());
			assertThat(c.eligibleCount()).as(c.entityType()).isGreaterThanOrEqualTo(c.withGapsCount());
		});
		assertThat(summary).extracting(TraceabilityCoverageDto::entityType).containsAll(distinct.keySet());
		return summary;
	}

	private static TraceabilityCoverageDto coverage(List<TraceabilityCoverageDto> summary, String type) {
		return summary.stream().filter(c -> type.equals(c.entityType())).findFirst().orElseThrow();
	}

	// ---- the fully linked core --------------------------------------------------------------------

	/** Ids of a goal, story, use case, actors and stakeholder that all trace. */
	private record Fixture(long goal, long story, long useCase, long clerk, long printer, long owner) {}

	/**
	 * A goal realized by a story and a use case, and held by the actor Clerk, whom the story and use
	 * case list. The use case's scenario has a step Printer does (#468) and a sub-scenario; a named
	 * stakeholder holds the goal.
	 */
	private Fixture linkedCore() throws Exception {
		long goal = id(command("EditGoal", Map.of("projectName", projectName, "name", "Fast checkout " + ts,
				"text", "")));
		long clerk = id(command("EditActor", Map.of("projectName", projectName, "name", "Clerk " + ts)));
		long printer = id(command("EditActor", Map.of("projectName", projectName, "name", "Printer " + ts)));
		long story = id(command("EditStory", Map.of("projectName", projectName, "name", "Clerk scans " + ts,
				"text", "", "storyTypeName", "Success")));
		link("AddGoalToGoalContainer", "goalContainerId", story, "goalId", goal, "Story");
		link("AddActorToActorContainer", "actorContainerId", story, "actorId", clerk, "Story");
		link("AddGoalToGoalContainer", "goalContainerId", clerk, "goalId", goal, "Actor");
		long useCase = id(command("EditUseCase", Map.of("projectName", projectName, "name", "Check out " + ts,
				"text", "", "primaryActorName", "Clerk " + ts)));
		link("AddGoalToGoalContainer", "goalContainerId", useCase, "goalId", goal, "UseCase");
		link("AddActorToActorContainer", "actorContainerId", useCase, "actorId", clerk, "UseCase");
		link("AddStoryToStoryContainer", "storyContainerId", useCase, "storyId", story, "UseCase");
		long sub = id(command("EditScenario", scenario("Print receipt " + ts, List.of(
				printerStep("prints the receipt " + ts, "Printer " + ts)))));
		long main = id(command("EditScenario", scenario("Pay " + ts, List.of(
				step("takes payment " + ts), Map.of("stepId", sub, "isScenario", true)))));
		ok(command("AddScenarioToUseCase", Map.of("projectName", projectName, "useCaseId", useCase,
				"scenarioId", main)));
		long owner = id(command("EditNonUserStakeholder", Map.of("projectName", projectName,
				"name", "Owner " + ts, "text", "")));
		link("AddGoalToGoalContainer", "goalContainerId", owner, "goalId", goal, "Stakeholder");
		// A use case with its own scenario must not leave that scenario a gap.
		for (JsonNode s : ok(mockMvc.perform(get("/api/projects/" + projectName + "/scenarios")
				.header("Authorization", "Bearer " + token)))) {
			long scenarioId = s.get("id").asLong();
			if (scenarioId != sub && scenarioId != main) {
				ok(command("AddScenarioToUseCase", Map.of("projectName", projectName, "useCaseId", useCase,
						"scenarioId", scenarioId)));
			}
		}
		return new Fixture(goal, story, useCase, clerk, printer, owner);
	}

	// ---- helpers --------------------------------------------------------------------------------

	private void newProject(String name) throws Exception {
		projectName = name;
		User admin = getUserRepository().findUserByUsername("admin");
		EditProjectCommand projectCommand = getProjectCommandFactory().newEditProjectCommand();
		projectCommand.setEditedBy(admin);
		projectCommand.setName(name);
		projectCommand.setText("traceability test");
		projectCommand.setOrganizationName("TraceOrg-" + name);
		getCommandHandler().execute(projectCommand);
	}

	private void link(String type, String containerKey, long containerId, String itemKey, long itemId,
			String containerType) throws Exception {
		ok(command(type, Map.of("projectName", projectName, containerKey, containerId, itemKey, itemId,
				"containerType", containerType)));
	}

	private Map<String, Object> scenario(String name, List<Map<String, Object>> steps) {
		Map<String, Object> input = new HashMap<>();
		input.put("projectName", projectName);
		input.put("name", name);
		input.put("text", "");
		input.put("scenarioTypeName", "Primary");
		input.put("steps", steps);
		return input;
	}

	private static Map<String, Object> step(String name) {
		return Map.of("name", name, "isScenario", false);
	}

	private static Map<String, Object> printerStep(String name, String actorName) {
		return Map.of("name", name, "isScenario", false, "actorRole", "NAMED", "actorName", actorName);
	}

	private static <T> T asAdmin(Supplier<T> call) {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			return call.get();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	private ResultActions command(String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type)
				.header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input)));
	}

	private long id(ResultActions result) throws Exception {
		return ok(result).get("id").asLong();
	}

	private JsonNode ok(ResultActions result) throws Exception {
		String body = result.andReturn().getResponse().getContentAsString();
		int statusCode = result.andReturn().getResponse().getStatus();
		assertThat(statusCode).as(body).isEqualTo(200);
		JsonNode json = objectMapper.readTree(body);
		return json.has("entity") && json.has("success") ? json.get("entity") : json;
	}
}
