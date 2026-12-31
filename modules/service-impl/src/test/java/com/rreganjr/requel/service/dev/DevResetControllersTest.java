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
package com.rreganjr.requel.service.dev;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.user.Organization;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.command.EditUserCommand;
import com.rreganjr.requel.user.command.UserCommandFactory;
import com.rreganjr.requel.user.exception.NoSuchUserException;

/**
 * Issue #565: the dev-profile resets the Playwright global setup calls put the admin and project
 * users back the way a fresh install has them.
 */
class DevResetControllersTest {

    private final UserCommandFactory factory = mock(UserCommandFactory.class);
    private final UserRepository users = mock(UserRepository.class);
    private final CommandHandler handler = mock(CommandHandler.class);
    private final EditUserCommand command = mock(EditUserCommand.class);

    @Test
    void resettingTheAdminRestoresItsPasswordAndKeepsItsRoles() throws Exception {
        User admin = user("admin", "Acme");
        when(users.findUserByUsername("admin")).thenReturn(admin);
        when(factory.newEditUserCommand()).thenReturn(command);
        DevAdminResetController controller = new DevAdminResetController(factory, users, handler);
        ReflectionTestUtils.setField(controller, "adminPassword", "admin");

        assertThat(controller.resetAdmin().getStatusCode().value()).isEqualTo(204);

        verify(command).setUser(admin);
        verify(command, never()).setEditedBy(any());
        verify(command).setOrganizationName("Acme");
        verify(command).setPassword("admin");
        verify(command).setRepassword("admin");
        verify(command).setMustChangePassword(false);
        verify(command, never()).addUserRoleName(any());
        verify(handler).execute(command);
    }

    @Test
    void resettingTheProjectUserPutsBackItsNameRoleAndPassword() throws Exception {
        User project = user("project", null);
        User admin = user("admin", "Acme");
        when(users.findUserByUsername("project")).thenReturn(project);
        when(users.findUserByUsername("admin")).thenReturn(admin);
        when(factory.newEditUserCommand()).thenReturn(command);
        DevProjectResetController controller = new DevProjectResetController(factory, users,
                handler);
        ReflectionTestUtils.setField(controller, "projectPassword", "project");

        assertThat(controller.resetProject().getStatusCode().value()).isEqualTo(204);

        String role = ProjectUserRole.getRoleName(ProjectUserRole.class);
        verify(command).setUser(project);
        verify(command).setEditedBy(admin);
        verify(command).setName("Builtin Project User");
        verify(command).setOrganizationName(null);
        verify(command).setPassword("project");
        verify(command).setMustChangePassword(false);
        verify(command).addUserRoleName(role);
        verify(command).addUserRolePermissionName(role, ProjectUserRole.createProjects.getName());
        verify(handler).execute(command);
    }

    @Test
    void aMissingUserIs404AndAFailureIs500() throws Exception {
        when(users.findUserByUsername("admin")).thenThrow(NoSuchUserException.forUsername("admin"));
        when(users.findUserByUsername("project"))
                .thenThrow(NoSuchUserException.forUsername("project"));
        assertThat(new DevAdminResetController(factory, users, handler).resetAdmin()
                .getStatusCode().value()).isEqualTo(404);
        assertThat(new DevProjectResetController(factory, users, handler).resetProject()
                .getStatusCode().value()).isEqualTo(404);

        UserRepository broken = mock(UserRepository.class);
        when(broken.findUserByUsername(any())).thenThrow(new IllegalStateException("db down"));
        assertThat(new DevAdminResetController(factory, broken, handler).resetAdmin()
                .getStatusCode().value()).isEqualTo(500);
        assertThat(new DevProjectResetController(factory, broken, handler).resetProject()
                .getStatusCode().value()).isEqualTo(500);
    }

    private static User user(String username, String organization) {
        User user = mock(User.class);
        when(user.getUsername()).thenReturn(username);
        if (organization != null) {
            Organization org = mock(Organization.class);
            when(org.getName()).thenReturn(organization);
            when(user.getOrganization()).thenReturn(org);
        }
        return user;
    }
}
