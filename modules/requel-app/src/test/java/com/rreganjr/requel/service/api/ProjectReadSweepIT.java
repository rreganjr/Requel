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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * Issue #565: every project read refuses someone who is not on the project, and answers 404 for
 * a project or an entity that is not there; none of them fails with a 500. The reads come from
 * Spring's own mapping table, so a new endpoint is swept without being listed here.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "requel.ai.enabled=true",
        "requel.ai.provider=noop",
        "spring.ai.model.chat=none" })
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class ProjectReadSweepIT extends AbstractIntegrationTestCase {

    private static final Pattern VARIABLE = Pattern.compile("\\{([^}/:]+)(?::[^}]*)?}");
    private static final String MISSING_ID = "987654321";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mappings;

    private String project;
    private String adminToken;
    private String outsiderToken;

    @BeforeAll
    void setUpFixture() throws Exception {
        initializeBaselineData();
        User admin = getUserRepository().findUserByUsername("admin");
        long ts = System.currentTimeMillis();
        project = "read-sweep-" + ts;
        EditProjectCommand create = getProjectCommandFactory().newEditProjectCommand();
        create.setEditedBy(admin);
        create.setName(project);
        create.setText("Every read refuses an outsider.");
        create.setOrganizationName("Sweep-" + ts);
        getCommandHandler().execute(create);
        String outsider = "read-sweep-outsider-" + ts;
        EditUserCommand user = getUserCommandFactory().newEditUserCommand();
        user.setEditedBy(admin);
        user.setUsername(outsider);
        user.setPassword(outsider);
        user.setRepassword(outsider);
        user.setName(outsider);
        user.setEmailAddress(outsider + "@example.com");
        user.setPhoneNumber("");
        user.setOrganizationName("Sweep-" + ts);
        user.addUserRoleName("ProjectUserRole");
        getCommandHandler().execute(user);
        adminToken = login("admin");
        outsiderToken = login(outsider);
    }

    /** Each GET under /api/projects/{name}, except the event stream. */
    private List<String> projectReads() {
        List<String> paths = new ArrayList<>();
        for (Map.Entry<RequestMappingInfo, HandlerMethod> e : mappings.getHandlerMethods().entrySet()) {
            RequestMappingInfo info = e.getKey();
            boolean isGet = info.getMethodsCondition().getMethods().isEmpty()
                    || info.getMethodsCondition().getMethods().contains(RequestMethod.GET);
            boolean stream = info.getProducesCondition().getProducibleMediaTypes()
                    .contains(MediaType.TEXT_EVENT_STREAM);
            if (!isGet || stream) {
                continue;
            }
            for (String pattern : info.getPatternValues()) {
                if (pattern.startsWith("/api/projects/{name}")) {
                    paths.add(pattern);
                }
            }
        }
        assertThat(paths).as("the sweep found the project reads").hasSizeGreaterThan(40);
        return paths.stream().sorted().toList();
    }

    /** The path with the project named and every other variable a value nothing has. */
    private static String fill(String pattern, String projectName) {
        Matcher m = VARIABLE.matcher(pattern);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String value = "name".equals(m.group(1)) ? projectName : MISSING_ID;
            m.appendReplacement(out, Matcher.quoteReplacement(value));
        }
        m.appendTail(out);
        return out.toString();
    }

    private int status(String token, String path) throws Exception {
        return mockMvc.perform(get(path).header("Authorization", "Bearer " + token))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void anOutsiderGetsNothingFromAnyProjectRead() throws Exception {
        Map<String, Integer> leaked = new TreeMap<>();
        Map<String, Integer> refused = new TreeMap<>();
        for (String pattern : projectReads()) {
            int status = status(outsiderToken, fill(pattern, project));
            (status < 400 || status >= 500 ? leaked : refused).put(pattern, status);
        }
        assertThat(leaked).as("reads that answered an outsider").isEmpty();
        assertThat(refused.values()).as("refused, not merely not found").contains(403);
    }

    @Test
    void anUnknownProjectIsNotFoundEverywhere() throws Exception {
        Map<String, Integer> wrong = new TreeMap<>();
        for (String pattern : projectReads()) {
            int status = status(adminToken, fill(pattern, "no-such-project-" + System.nanoTime()));
            if (status != 404 && status != 400) {
                wrong.put(pattern, status);
            }
        }
        assertThat(wrong).as("reads of a missing project that did not answer 404").isEmpty();
    }

    @Test
    void anUnknownEntityFailsCleanly() throws Exception {
        Map<String, Integer> failed = new TreeMap<>();
        for (String pattern : projectReads()) {
            if (VARIABLE.matcher(pattern.replace("/api/projects/{name}", "")).find()) {
                int status = status(adminToken, fill(pattern, project));
                if (status >= 500) {
                    failed.put(pattern, status);
                }
            }
        }
        assertThat(failed).as("reads of a missing entity that failed with a 5xx").isEmpty();
    }

    private String login(String username) throws Exception {
        String body = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("username", username, "password",
                        "admin".equals(username) ? "admin" : username))))
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("token").asText();
    }
}
