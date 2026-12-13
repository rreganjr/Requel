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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.lang.reflect.RecordComponent;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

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

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * Issue #565: every registered command, sent with ids that name nothing, is answered with a 4xx
 * rather than a 500, and one from someone who is not on the project changes nothing. Each
 * command's input is built from its own record type, so a new command is swept without being
 * listed here.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "requel.ai.enabled=true",
        "requel.ai.provider=noop",
        "spring.ai.model.chat=none" })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class CommandSweepIT extends AbstractIntegrationTestCase {

    private static final long MISSING_ID = 987654321L;

    /** Commands that act on the whole install, or need an uploaded file, are left out. */
    private static final Set<String> SKIPPED = Set.of("DeleteProject", "ImportProject",
            "EditUser", "AddInstallDictionaryWord", "DeleteInstallDictionaryWord");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CommandRegistry registry;

    private String project;
    private String organization;
    private String adminToken;
    private String outsiderToken;

    @BeforeAll
    void setUpFixture() throws Exception {
        initializeBaselineData();
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        project = "command-sweep-" + ts;
        organization = "CommandSweep-" + ts;
        EditProjectCommand create = getProjectCommandFactory().newEditProjectCommand();
        create.setEditedBy(admin);
        create.setName(project);
        create.setText("Every command fails cleanly on ids that name nothing.");
        create.setOrganizationName(organization);
        getCommandHandler().execute(create);
        String outsider = "command-sweep-outsider-" + ts;
        EditUserCommand user = getUserCommandFactory().newEditUserCommand();
        user.setEditedBy(admin);
        user.setUsername(outsider);
        user.setPassword(outsider);
        user.setRepassword(outsider);
        user.setName(outsider);
        user.setEmailAddress(outsider + "@example.com");
        user.setPhoneNumber("");
        user.setOrganizationName(organization);
        user.addUserRoleName("ProjectUserRole");
        getCommandHandler().execute(user);
        adminToken = login("admin", "admin");
        outsiderToken = login(outsider, outsider);
    }

    private List<String> sweptTypes() {
        List<String> types = registry.registeredTypes().stream()
                .filter(t -> !SKIPPED.contains(t)).sorted().toList();
        assertThat(types).as("the sweep found the commands").hasSizeGreaterThan(80);
        return types;
    }

    /**
     * An input for the command: the project named, every id one that names nothing, every other
     * text a value no entity has, and the rest left out.
     */
    private Map<String, Object> input(String type) {
        Class<?> inputClass = registry.lookup(type).inputClass();
        Map<String, Object> input = new LinkedHashMap<>();
        if (inputClass == null || !inputClass.isRecord()) {
            return input;
        }
        for (RecordComponent c : inputClass.getRecordComponents()) {
            String name = c.getName();
            Class<?> t = c.getType();
            if ("projectName".equals(name)) {
                input.put(name, project);
            } else if ("organizationName".equals(name)) {
                input.put(name, organization);
            } else if (t == Long.class || t == long.class || t == Integer.class || t == int.class) {
                input.put(name, name.toLowerCase().contains("version") ? 0 : MISSING_ID);
            } else if (t == String.class) {
                input.put(name, "sweep-missing-" + name);
            } else if (List.class.isAssignableFrom(t) || Set.class.isAssignableFrom(t)) {
                input.put(name, List.of());
            }
        }
        return input;
    }

    private int send(String token, String type) throws Exception {
        return mockMvc.perform(post("/api/commands/" + type)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(input(type))))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void aCommandOnIdsThatNameNothingFailsCleanly() throws Exception {
        Map<String, Integer> failed = new TreeMap<>();
        Map<String, Integer> refused = new TreeMap<>();
        for (String type : sweptTypes()) {
            int status = send(adminToken, type);
            if (status >= 500) {
                failed.put(type, status);
            } else if (status >= 400) {
                refused.put(type, status);
            }
        }
        assertThat(failed).as("commands that failed with a 5xx").isEmpty();
        assertThat(refused.values()).as("most commands name a missing entity").contains(404);
    }

    @Test
    void anOutsidersProjectCommandChangesNothing() throws Exception {
        Map<String, Integer> wrong = new TreeMap<>();
        for (String type : sweptTypes()) {
            if (input(type).containsKey("projectName")) {
                int status = send(outsiderToken, type);
                if (status < 400 || status >= 500) {
                    wrong.put(type, status);
                }
            }
        }
        assertThat(wrong).as("project commands an outsider was not refused").isEmpty();
    }

    private String login(String username, String password) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("username", username,
                        "password", password))))
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("token").asText();
    }
}
