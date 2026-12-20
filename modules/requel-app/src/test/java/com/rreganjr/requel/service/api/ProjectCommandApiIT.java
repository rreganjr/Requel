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
package com.rreganjr.requel.service.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;

/**
 * Issue #565: the project commands the editors send over the API that no other test sends, each
 * run against real entities: copying, linking and unlinking, and deleting.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "requel.ai.enabled=true",
        "requel.ai.provider=noop",
        "spring.ai.model.chat=none" })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class ProjectCommandApiIT extends AbstractIntegrationTestCase {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private String token;
    private String project;

    @BeforeAll
    void setUpFixture() throws Exception {
        initializeBaselineData();
        token = login("project", "project");
        long ts = System.currentTimeMillis();
        JsonNode created = ok("EditProject", Map.of("name", "command-api-" + ts,
                "description", "The editors' commands, end to end.",
                "organizationName", "CommandApi-" + ts));
        project = created.path("name").asText();
    }

    @Test
    void aStoryLinksAndUnlinksGoalsActorsAndScenariosAndIsCopiedWithItsGoals() throws Exception {
        long goal = id(ok("EditGoal", in("name", "Approve orders", "text", "Orders are approved.")));
        long story = id(ok("EditStory", in("name", "A clerk approves an order",
                "text", "The clerk approves the order.", "storyTypeName", "Success")));
        long actor = id(ok("EditActor", in("name", "Clerk", "description", "Approves orders.")));
        long scenario = id(ok("EditScenario", in("name", "Check the order",
                "text", "The clerk checks the order.")));

        assertThat(ids(ok("AddGoalToGoalContainer", in("goalContainerId", story, "goalId", goal,
                "containerType", "Story")), "goals")).containsExactly(goal);
        assertThat(ids(ok("AddActorToActorContainer", in("actorContainerId", story,
                "actorId", actor, "containerType", "Story")), "actors")).containsExactly(actor);
        assertThat(ids(ok("AddScenarioToStory", in("storyId", story, "scenarioId", scenario)),
                "scenarios")).containsExactly(scenario);

        JsonNode copy = ok("CopyStory", in("storyId", story, "newStoryName", "A clerk rejects"));
        assertThat(copy.path("name").asText()).isEqualTo("A clerk rejects");
        assertThat(ids(copy, "goals")).containsExactly(goal);
        assertThat(ids(copy, "actors")).containsExactly(actor);

        ok("RemoveGoalFromGoalContainer", in("goalContainerId", story, "goalId", goal,
                "containerType", "Story"));
        ok("RemoveActorFromActorContainer", in("actorContainerId", story, "actorId", actor,
                "containerType", "Story"));
        assertThat(ids(ok("RemoveScenarioFromStory", in("storyId", story, "scenarioId",
                scenario)), "scenarios")).isEmpty();
        JsonNode after = read("/stories/" + story);
        assertThat(ids(after, "goals")).isEmpty();
        assertThat(ids(after, "actors")).isEmpty();

        ok("DeleteStory", in("storyId", id(copy)));
        assertThat(status("/stories/" + id(copy))).isEqualTo(404);
    }

    @Test
    void aUseCasesScenariosAreAddedMadePrimaryAndRemovedAndItIsCopied() throws Exception {
        ok("EditActor", in("name", "Approver", "description", "Approves orders."));
        long useCase = id(ok("EditUseCase", in("name", "Approve an order",
                "text", "The approver approves an order.", "primaryActorName", "Approver")));
        long first = id(ok("EditScenario", in("name", "Approve the order",
                "text", "The approver approves the order.")));
        long second = id(ok("EditScenario", in("name", "Reject the order",
                "text", "The approver rejects the order.")));

        ok("AddScenarioToUseCase", in("useCaseId", useCase, "scenarioId", first));
        JsonNode added = ok("AddScenarioToUseCase", in("useCaseId", useCase, "scenarioId", second));
        assertThat(ids(added, "additionalScenarios")).contains(first, second);
        assertThat(ok("SetPrimaryScenarioOnUseCase", in("useCaseId", useCase, "scenarioId", first))
                .path("scenarioId").asLong()).isEqualTo(first);
        assertThat(ids(ok("RemoveScenarioFromUseCase", in("useCaseId", useCase,
                "scenarioId", second)), "additionalScenarios")).doesNotContain(second);

        JsonNode copy = ok("CopyUseCase", in("useCaseId", useCase));
        assertThat(id(copy)).isNotEqualTo(useCase);
        assertThat(copy.path("name").asText()).startsWith("Approve an order");
        assertThat(copy.path("primaryActorName").asText()).isEqualTo("Approver");

        ok("DeleteUseCase", in("useCaseId", id(copy)));
        assertThat(status("/use-cases/" + id(copy))).isEqualTo(404);
    }

    @Test
    void anActorIsCopiedAndDeletedAndATermIsDeleted() throws Exception {
        long actor = id(ok("EditActor", in("name", "Auditor", "description", "Checks orders.")));
        JsonNode copy = ok("CopyActor", in("actorId", actor, "newActorName", "Senior auditor"));
        assertThat(copy.path("name").asText()).isEqualTo("Senior auditor");

        ok("DeleteActor", in("actorId", id(copy)));
        assertThat(status("/actors/" + id(copy))).isEqualTo(404);
        assertThat(status("/actors/" + actor)).isEqualTo(200);

        long term = id(ok("EditGlossaryTerm", in("name", "purchase order",
                "text", "A request to buy.")));
        ok("DeleteGlossaryTerm", in("termId", term));
        assertThat(status("/terms/" + term)).isEqualTo(404);
    }

    @Test
    void aCopiedGoalKeepsTheRelationsItHasToOtherGoals() throws Exception {
        long ship = id(ok("EditGoal", in("name", "Ship orders", "text", "Orders ship the same day.")));
        id(ok("EditGoal", in("name", "Pack orders", "text", "Orders are packed.")));
        ok("EditGoalRelation", in("fromGoalName", "Ship orders", "toGoalName", "Pack orders",
                "relationType", "Refines"));

        JsonNode copy = ok("CopyGoal", in("goalId", ship, "newGoalName", "Ship orders overnight"));

        assertThat(copy.path("name").asText()).isEqualTo("Ship orders overnight");
        JsonNode read = read("/goals/" + id(copy));
        assertThat(read.path("relationsFromThisGoal")).hasSize(1);
        assertThat(read.path("relationsFromThisGoal").get(0).path("goalName").asText())
                .isEqualTo("Pack orders");
        assertThat(read.path("relationsFromThisGoal").get(0).path("relationType").asText())
                .isEqualTo("Refines");
        // With no new name, the copy is named for the original.
        assertThat(ok("CopyGoal", in("goalId", ship)).path("name").asText())
                .startsWith("Ship orders").isNotEqualTo("Ship orders");
    }

    private static List<Long> ids(JsonNode entity, String field) {
        List<Long> ids = new java.util.ArrayList<>();
        entity.path(field).forEach(node -> ids.add(node.path("id").asLong()));
        return ids;
    }

    private int status(String path) throws Exception {
        return mockMvc.perform(get("/api/projects/" + project + path)
                .header("Authorization", "Bearer " + token)).andReturn().getResponse().getStatus();
    }

    private Map<String, Object> in(Object... pairs) {
        Map<String, Object> input = new HashMap<>();
        input.put("projectName", project);
        for (int i = 0; i < pairs.length; i += 2) {
            input.put((String) pairs[i], pairs[i + 1]);
        }
        return input;
    }

    private static long id(JsonNode entity) {
        return entity.path("id").asLong();
    }

    private JsonNode ok(String type, Map<String, Object> input) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/commands/" + type)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(input))).andReturn();
        String body = result.getResponse().getContentAsString();
        assertThat(result.getResponse().getStatus()).as(type + ": " + body).isEqualTo(200);
        return objectMapper.readTree(body).path("entity");
    }

    private JsonNode read(String path) throws Exception {
        MvcResult result = mockMvc.perform(get("/api/projects/" + project + path)
                .header("Authorization", "Bearer " + token)).andReturn();
        assertThat(result.getResponse().getStatus()).as(path).isEqualTo(200);
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private String login(String username, String password) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("username", username,
                        "password", password))))
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("token").asText();
    }
}
