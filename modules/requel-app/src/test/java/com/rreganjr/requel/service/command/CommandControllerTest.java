/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.service.command;

import tools.jackson.databind.ObjectMapper;
import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.repository.jpa.BeanValidationException;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectScopedCommand;
import com.rreganjr.requel.service.api.dto.EditUserInput;
import com.rreganjr.requel.service.stream.StreamEventPublisher;
import com.rreganjr.validator.EntityValidationException;
import jakarta.persistence.OptimisticLockException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Web-layer tests for {@link CommandController}.
 *
 * Uses {@code @WebMvcTest} so only the controller, Jackson, and Spring Security
 * are loaded — no JPA, no Spring context. All collaborators are mocked.
 *
 * Security: {@code ApiSecurityConfig} requires {@code JwtService} to wire the
 * JWT filter. {@code @MockitoBean JwtService} satisfies that dependency.
 * {@code @WithMockUser} pre-populates the {@code SecurityContext} so requests
 * are treated as authenticated without a real JWT token.
 *
 * Scenarios covered:
 * - Happy path: JSON command with result DTO → 200 with success envelope
 * - Happy path: command with no result extractor → 200 with null entity
 * - Unknown command type → 400 Bad Request
 * - AuthorizationException → 403 Forbidden
 * - OptimisticLockException / StaleVersionException → 409 STALE_VERSION (#482)
 * - EntityValidationException → 422 Unprocessable Entity with violations list
 * - BeanValidationException → 422 with per-field violations
 * - EntityException (non-validation) → 409 Conflict
 * - Unhandled exception → 500 Internal Server Error (no internal detail exposed)
 * - ProjectScopedCommand success → SSE broadcast event published for Project:0
 * - Result DTO with id() method → targeted SSE event published for that entity
 * - Non-project command → no SSE broadcast published
 */
/**
 * Note on test approach: {@code @WebMvcTest} does not work cleanly here because
 * the application's {@code application-config.xml} (loaded via {@code @ImportResource})
 * does a full component scan of {@code com.rreganjr}, which pulls in JPA-dependent beans
 * that cannot be satisfied in a web-slice context. Using {@code @SpringBootTest} with
 * a mock web environment and {@code @AutoConfigureMockMvc} gives the same MockMvc-based
 * HTTP testing with the full working context (H2 in test profile) while still mocking
 * the specific collaborators under test.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@WithMockUser
class CommandControllerTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;

    @MockitoBean ApiCommandFactory apiCommandFactory;
    @MockitoBean CommandHandler commandHandler;
    @MockitoBean StreamEventPublisher streamEventPublisher;

    // -------------------------------------------------------------------------
    // Happy path
    // -------------------------------------------------------------------------

    @Test
    void jsonCommandWithResultReturnsOk() throws Exception {
        record GoalDto(Long id, String name) {}
        GoalDto dto = new GoalDto(42L, "My Goal");

        Command cmd = stubCommand("EditGoal", dto);

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.entityType").value("EditGoal"))
                .andExpect(jsonPath("$.entity.id").value(42))
                .andExpect(jsonPath("$.entity.name").value("My Goal"));

        verify(commandHandler).execute(cmd);
    }

    @Test
    void commandWithNoResultExtractorReturnsOkWithNullEntity() throws Exception {
        Command cmd = stubCommand("DeleteGoal", null);

        mockMvc.perform(post("/api/commands/DeleteGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.entityType").value("DeleteGoal"))
                .andExpect(jsonPath("$.entity").doesNotExist());
    }

    @Test
    void multipartCommandWithFileReturnsOk() throws Exception {
        Command cmd = stubCommand("ImportProject", null);
        doReturn(java.util.Map.class).when(apiCommandFactory).getInputType("ImportProject");

        MockMultipartFile input = new MockMultipartFile(
                "input", "", MediaType.APPLICATION_JSON_VALUE,
                "{\"projectName\":\"Imported Project\"}".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile file = new MockMultipartFile(
                "file", "project.xml", MediaType.APPLICATION_XML_VALUE,
                "<project/>".getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/commands/ImportProject")
                        .file(input)
                        .file(file))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.entityType").value("ImportProject"));

        verify(apiCommandFactory).newCommand(eq("ImportProject"), any(), eq(file));
        verify(commandHandler).execute(cmd);
    }

    // -------------------------------------------------------------------------
    // Error mapping
    // -------------------------------------------------------------------------

    @Test
    void unknownCommandTypeReturnsBadRequest() throws Exception {
        when(apiCommandFactory.getInputType("UnknownCommand"))
                .thenThrow(new IllegalArgumentException("No command registered: UnknownCommand"));

        mockMvc.perform(post("/api/commands/UnknownCommand")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("BAD_REQUEST"));
    }

    @Test
    void unknownMultipartCommandTypeReturnsBadRequest() throws Exception {
        when(apiCommandFactory.getInputType("UnknownMultipart"))
                .thenThrow(new IllegalArgumentException("No command registered: UnknownMultipart"));

        MockMultipartFile input = new MockMultipartFile(
                "input", "", MediaType.APPLICATION_JSON_VALUE, "{}".getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/commands/UnknownMultipart")
                        .file(input))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("BAD_REQUEST"));
    }

    @Test
    void authorizationExceptionReturnsForbidden() throws Exception {
        stubCommandThrows("EditGoal", new AuthorizationException("Not allowed"));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("FORBIDDEN"));
    }

    @Test
    void optimisticLockExceptionReturnsConflict() throws Exception {
        stubCommandThrows("EditGoal", new OptimisticLockException("stale"));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("STALE_VERSION"));
    }

    /**
     * #482: a stale version is a 409 with its own code, so the editors reload only for it; a name
     * already taken is a 409 CONFLICT, which they show as the server's message.
     */
    @Test
    void staleVersionReturnsConflictCodedStaleVersion() throws Exception {
        stubCommandThrows("EditGoal", EntityLockException.staleEntity(String.class, null,
                EntityExceptionActionType.Updating));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("STALE_VERSION"));
    }

    /**
     * #659: a command that kept losing a race isn't a stale version, so the editors keep what was
     * typed and show the message instead of reloading.
     */
    @Test
    void aCommandThatKeptLosingARaceReturnsConflictAndSaysToTryAgain() throws Exception {
        stubCommandThrows("EditGoal", EntityLockException.concurrentUpdate(null, null, null,
                EntityExceptionActionType.Updating));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("CONFLICT"))
                .andExpect(jsonPath("$.message").value("This item is being updated. Try again in a moment."));
    }

    @Test
    void entityValidationExceptionReturnsUnprocessableEntity() throws Exception {
        EntityValidationException ex = EntityValidationException.validationFailed(
                String.class, "name", "Name cannot be blank");
        stubCommandThrows("EditGoal", ex);

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.violations").isArray())
                .andExpect(jsonPath("$.violations.length()").value(1));
    }

    @Test
    void beanValidationExceptionReturnsUnprocessableEntityWithFieldViolations() throws Exception {
        BeanValidationException ex = new BeanValidationException(
                new RuntimeException("cause"),
                String.class, null,
                new String[]{"username", "password"},
                new String[]{"must not be blank", "must be at least 8 characters"},
                EntityExceptionActionType.Unknown,
                "validation failed");
        stubCommandThrows("EditUser", ex);

        mockMvc.perform(post("/api/commands/EditUser")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.violations.length()").value(2))
                .andExpect(jsonPath("$.violations[0].field").value("username"))
                .andExpect(jsonPath("$.violations[0].message").value("must not be blank"))
                .andExpect(jsonPath("$.violations[1].field").value("password"))
                .andExpect(jsonPath("$.violations[1].message").value("must be at least 8 characters"));
    }

    @Test
    void beanValidationTranslatesEntityPropertyNamesToDtoFieldNames() throws Exception {
        // #176: entity-flush violation property names are translated to input-DTO field names via
        // @FromEntityProperty on EditUserInput (encryptedPassword -> password, roles -> userRoleNames).
        BeanValidationException ex = new BeanValidationException(
                new RuntimeException("cause"),
                String.class, null,
                new String[]{"encryptedPassword", "roles"},
                new String[]{"password is too weak", "at least one role is required"},
                EntityExceptionActionType.Unknown,
                "validation failed");
        Command cmd = mock(Command.class);
        doReturn(EditUserInput.class).when(apiCommandFactory).getInputType("EditUser");
        when(apiCommandFactory.newCommand(eq("EditUser"), any(), any())).thenReturn(cmd);
        when(commandHandler.execute(cmd)).thenThrow(ex);

        mockMvc.perform(post("/api/commands/EditUser")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.violations[0].field").value("password"))
                .andExpect(jsonPath("$.violations[1].field").value("userRoleNames"));
    }

    @Test
    void entityExceptionReturnsConflict() throws Exception {
        EntityException ex = EntityException.forUnknownProblem(
                new RuntimeException("db error"), String.class, null,
                EntityExceptionActionType.Unknown);
        stubCommandThrows("EditGoal", ex);

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("CONFLICT"));
    }

    /** #345: an unknown projectName (a repository miss) is not found, not a business-rule 409. */
    @Test
    void noSuchEntityExceptionReturnsNotFound() throws Exception {
        stubCommandThrows("EditGoal", NoSuchEntityException.byQuery(String.class, "name", "nope"));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("NOT_FOUND"));
    }

    /** #345: an unknown id refused while the command is built is not found, not a 400. */
    @Test
    void notFoundInputExceptionReturnsNotFound() throws Exception {
        doReturn(Void.class).when(apiCommandFactory).getInputType("EditGoal");
        when(apiCommandFactory.newCommand(eq("EditGoal"), any(), any()))
                .thenThrow(new NotFoundInputException("Goal not found: 42"));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Goal not found: 42"));
    }

    /** #345: a name already taken stays a 409 on this endpoint. */
    @Test
    void uniquenessConflictReturnsConflict() throws Exception {
        stubCommandThrows("EditGoal", EntityException.uniquenessConflict(String.class, null, "name",
                EntityExceptionActionType.Updating));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("CONFLICT"));
    }

    /** #443: a project file the importer refuses is a bad request, with the reason, not a 500. */
    @Test
    void importExceptionReturnsBadRequestWithItsMessage() throws Exception {
        stubCommandThrows("ImportProject",
                new com.rreganjr.requel.imports.ImportException("Project files must not contain a DOCTYPE declaration."));

        mockMvc.perform(post("/api/commands/ImportProject")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value("Project files must not contain a DOCTYPE declaration."));
    }

    @Test
    void unhandledExceptionReturnsInternalServerError() throws Exception {
        stubCommandThrows("EditGoal", new RuntimeException("database on fire"));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error").value("INTERNAL_ERROR"))
                // Raw exception message must not leak to the client
                .andExpect(jsonPath("$.message").value("An unexpected error occurred. Please try again or contact support."));
    }

    // -------------------------------------------------------------------------
    // SSE event publishing
    // -------------------------------------------------------------------------

    @Test
    void projectScopedCommandPublishesBroadcastSseEvent() throws Exception {
        Project project = mock(Project.class);
        when(project.getId()).thenReturn(55L);

        // Command implements both Command and ProjectScopedCommand
        Command cmd = mock(Command.class, withSettings().extraInterfaces(ProjectScopedCommand.class));
        when(((ProjectScopedCommand) cmd).getProject()).thenReturn(project);

        doReturn(Void.class).when(apiCommandFactory).getInputType("EditGoal");
        when(apiCommandFactory.newCommand(eq("EditGoal"), any(), any())).thenReturn(cmd);
        when(commandHandler.execute(cmd)).thenReturn(cmd);
        when(apiCommandFactory.extractResult(eq("EditGoal"), any())).thenReturn(null);

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        // Broadcast event published to Project:0 (sidebar refresh signal)
        verify(streamEventPublisher).publishTargetUpdate(eq("Project"), eq(0L), any());
    }

    @Test
    void resultDtoWithIdMethodPublishesTargetedSseEvent() throws Exception {
        record GoalDto(Long id, String name) {}
        GoalDto dto = new GoalDto(99L, "SSE Goal");
        stubCommand("EditGoal", dto);

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        // Targeted event published via the exclusion-aware overload; no X-Session-Id header on this
        // request, so excludeSessionId is null (exclude nobody). "GoalDto" is stripped to "Goal".
        verify(streamEventPublisher).publishTargetUpdate(eq("Goal"), eq(99L), any(), isNull());
    }

    @Test
    void targetedSseEventExcludesOriginatingSession() throws Exception {
        record GoalDto(Long id, String name) {}
        stubCommand("EditGoal", new GoalDto(99L, "SSE Goal"));

        mockMvc.perform(post("/api/commands/EditGoal")
                        .header("X-Session-Id", "sess-abc")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        verify(streamEventPublisher).publishTargetUpdate(eq("Goal"), eq(99L), any(), eq("sess-abc"));
    }

    @Test
    void associationPublishesTargetedEventsForContainerAndChild() throws Exception {
        record ActorDto(Long id, String name) {}
        record GoalDto(Long id, String name) {}
        Command cmd = mock(Command.class);
        doReturn(Void.class).when(apiCommandFactory).getInputType("AddGoalToGoalContainer");
        when(apiCommandFactory.newCommand(eq("AddGoalToGoalContainer"), any(), any())).thenReturn(cmd);
        when(commandHandler.execute(cmd)).thenReturn(cmd);
        when(apiCommandFactory.extractResult(eq("AddGoalToGoalContainer"), any()))
                .thenReturn(new ActorDto(7L, "Container Actor"));
        when(apiCommandFactory.extractSecondaryResult(eq("AddGoalToGoalContainer"), any()))
                .thenReturn(new GoalDto(3L, "Child Goal"));

        mockMvc.perform(post("/api/commands/AddGoalToGoalContainer")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        verify(streamEventPublisher).publishTargetUpdate(eq("Actor"), eq(7L), any(), isNull());
        verify(streamEventPublisher).publishTargetUpdate(eq("Goal"), eq(3L), any(), isNull());
    }

    @Test
    void nullResultPublishesNoTargetedEventButStillBroadcasts() throws Exception {
        Project project = mock(Project.class);
        when(project.getId()).thenReturn(55L);
        Command cmd = mock(Command.class, withSettings().extraInterfaces(ProjectScopedCommand.class));
        when(((ProjectScopedCommand) cmd).getProject()).thenReturn(project);
        doReturn(Void.class).when(apiCommandFactory).getInputType("AddGoalToGoalContainer");
        when(apiCommandFactory.newCommand(eq("AddGoalToGoalContainer"), any(), any())).thenReturn(cmd);
        when(commandHandler.execute(cmd)).thenReturn(cmd);
        when(apiCommandFactory.extractResult(eq("AddGoalToGoalContainer"), any())).thenReturn(null);
        when(apiCommandFactory.extractSecondaryResult(eq("AddGoalToGoalContainer"), any())).thenReturn(null);

        mockMvc.perform(post("/api/commands/AddGoalToGoalContainer")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        verify(streamEventPublisher).publishTargetUpdate(eq("Project"), eq(0L), any());
        verify(streamEventPublisher, never()).publishTargetUpdate(any(), any(), any(), any());
    }

    @Test
    void targetedSsePublishFailureDoesNotFailSuccessfulCommand() throws Exception {
        record GoalDto(Long id, String name) {}
        GoalDto dto = new GoalDto(99L, "SSE Goal");
        Command cmd = stubCommand("EditGoal", dto);
        doThrow(new IllegalStateException("stream closed"))
                .when(streamEventPublisher).publishTargetUpdate(eq("Goal"), eq(99L), any(), any());

        mockMvc.perform(post("/api/commands/EditGoal")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.entity.id").value(99));

        verify(commandHandler).execute(cmd);
    }

    @Test
    void nonProjectCommandDoesNotPublishBroadcastSseEvent() throws Exception {
        stubCommand("EditUser", null);

        mockMvc.perform(post("/api/commands/EditUser")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        // No broadcast: EditUser is not ProjectScopedCommand or EditProjectOrDomainEntityCommand
        verify(streamEventPublisher, never()).publishTargetUpdate(eq("Project"), eq(0L), any());
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    /**
     * Wires the factory mocks for a successful command execution that returns
     * the given {@code result} DTO (may be null). Returns the stubbed command.
     */
    private Command stubCommand(String commandType, Object result) throws Exception {
        Command cmd = mock(Command.class);
        doReturn(Void.class).when(apiCommandFactory).getInputType(commandType);
        when(apiCommandFactory.newCommand(eq(commandType), any(), any())).thenReturn(cmd);
        when(commandHandler.execute(cmd)).thenReturn(cmd);
        when(apiCommandFactory.extractResult(eq(commandType), any())).thenReturn(result);
        return cmd;
    }

    /**
     * Wires the factory mocks so that {@code commandHandler.execute()} throws
     * the given exception, simulating a command failure.
     */
    private void stubCommandThrows(String commandType, Exception ex) throws Exception {
        Command cmd = mock(Command.class);
        doReturn(Void.class).when(apiCommandFactory).getInputType(commandType);
        when(apiCommandFactory.newCommand(eq(commandType), any(), any())).thenReturn(cmd);
        when(commandHandler.execute(cmd)).thenThrow(ex);
    }
}
