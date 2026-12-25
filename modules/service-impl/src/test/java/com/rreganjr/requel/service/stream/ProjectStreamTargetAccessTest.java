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
package com.rreganjr.requel.service.stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.rreganjr.requel.annotation.spi.AnnotatableTypeRegistry;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserRepository;

/**
 * Issue #565: who may subscribe to what on the event stream (#450), and #503's import session
 * targets. One "no" for an unknown type, a malformed key, a missing entity and a stranger.
 */
class ProjectStreamTargetAccessTest {

    private final AnnotatableTypeRegistry registry = mock(AnnotatableTypeRegistry.class);
    private final EntityManager entityManager = mock(EntityManager.class);
    private final EntityManagerFactory entityManagerFactory = mock(EntityManagerFactory.class);
    private final UserRepository users = mock(UserRepository.class);
    private final DocumentImportStore imports = mock(DocumentImportStore.class);
    private final ProjectRepository projects = mock(ProjectRepository.class);
    private final ProjectStreamTargetAccess access;

    ProjectStreamTargetAccessTest() {
        PlatformTransactionManager tx = mock(PlatformTransactionManager.class);
        when(tx.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        access = new ProjectStreamTargetAccess(registry, entityManager, users, tx, entityManagerFactory);

        User member = mock(User.class);
        when(users.findUserByUsername("member")).thenReturn(member);
        when(users.findUserByUsername("stranger")).thenReturn(mock(User.class));
        when(users.findUserByUsername("ghost")).thenThrow(new IllegalStateException("no such user"));
        UserStakeholder stakeholder = mock(UserStakeholder.class);
        when(stakeholder.matchesUser(member)).thenReturn(true);
        Project project = mock(Project.class);
        when(project.getStakeholders()).thenReturn(new LinkedHashSet<>(List.of(stakeholder)));

        when(registry.resolveEntityType("Goal")).thenReturn(Optional.of(Goal.class));
        when(registry.resolveEntityType("Nope")).thenReturn(Optional.empty());
        Goal goal = mock(Goal.class);
        when(goal.getProjectOrDomain()).thenAnswer(i -> project);
        when(entityManager.find(Goal.class, 5L)).thenReturn(goal);

        when(registry.resolveEntityType("UserStakeholder")).thenReturn(Optional.of(UserStakeholder.class));
        when(registry.resolveEntityType("NonUserStakeholder")).thenReturn(Optional.of(NonUserStakeholder.class));
        when(stakeholder.getProjectOrDomain()).thenAnswer(i -> project);
        when(entityManager.find(UserStakeholder.class, 21L)).thenReturn(stakeholder);
        NonUserStakeholder group = mock(NonUserStakeholder.class);
        when(group.getProjectOrDomain()).thenAnswer(i -> project);
        when(entityManager.find(NonUserStakeholder.class, 22L)).thenReturn(group);

        DocumentImportSession session = mock(DocumentImportSession.class);
        when(session.getProjectId()).thenReturn(9L);
        when(imports.find(3L)).thenReturn(Optional.of(session));
        when(imports.find(4L)).thenReturn(Optional.empty());
        when(projects.findById(Project.class, 9L)).thenReturn(project);
    }

    @AfterEach
    void unbind() {
        TransactionSynchronizationManager.unbindResourceIfPossible(entityManagerFactory);
    }

    @Test
    void theBroadcastsAreOpenToAnyoneSignedIn() {
        assertThat(access.canSubscribe("stranger", StreamTargetAccess.PROJECT_BROADCAST)).isTrue();
        assertThat(access.canSubscribe("stranger", StreamTargetAccess.PERMISSIONS_BROADCAST)).isTrue();
        assertThat(access.canSubscribe(null, StreamTargetAccess.PROJECT_BROADCAST)).isFalse();
        assertThat(access.canSubscribe("member", null)).isFalse();
    }

    @Test
    void anEntityIsOpenToWhoeverCanReadItsProject() {
        assertThat(access.canSubscribe("member", "Goal:5")).isTrue();
        assertThat(access.canSubscribe("stranger", "Goal:5")).isFalse();
        assertThat(access.canSubscribe("ghost", "Goal:5")).as("a lookup failure is a no").isFalse();
        assertThat(access.canSubscribe("member", "Goal:6")).as("missing entity").isFalse();
    }

    /** #660: a stakeholder's page listens for "Stakeholder", with or without an account. */
    @Test
    void aStakeholderOfEitherKindIsOpenToWhoeverCanReadItsProject() {
        assertThat(access.canSubscribe("member", "Stakeholder:21")).as("with an account").isTrue();
        assertThat(access.canSubscribe("member", "Stakeholder:22")).as("without one").isTrue();
        assertThat(access.canSubscribe("stranger", "Stakeholder:21")).isFalse();
        assertThat(access.canSubscribe("stranger", "Stakeholder:22")).isFalse();
        assertThat(access.canSubscribe("member", "Stakeholder:23")).as("missing").isFalse();
    }

    @Test
    void malformedKeysAndUnknownTypesAreRefusedWithoutALookup() {
        for (String key : List.of("Goal", ":5", "Goal:", "Goal:five", "Nope:5")) {
            assertThat(access.canSubscribe("member", key)).as(key).isFalse();
        }
        verifyNoInteractions(entityManager);
    }

    @Test
    void anImportSessionIsOpenToWhoeverCanReadItsProject() {
        access.setDocumentImports(imports, projects);
        assertThat(access.canSubscribe("member", "ImportSession:3")).isTrue();
        assertThat(access.canSubscribe("stranger", "ImportSession:3")).isFalse();
        assertThat(access.canSubscribe("member", "ImportSession:4")).as("missing session").isFalse();
        assertThat(access.canSubscribe("ghost", "ImportSession:3")).isFalse();
    }

    @Test
    void withoutDocumentImportsAnImportSessionIsRefused() {
        assertThat(access.canSubscribe("member", "ImportSession:3")).isFalse();
        verifyNoInteractions(imports);
    }

    /** The request's EntityManager is unbound for the lookup and bound back after it. */
    @Test
    void theRequestsEntityManagerIsBoundBackAfterTheLookup() {
        Object requestEntityManager = new Object();
        TransactionSynchronizationManager.bindResource(entityManagerFactory, requestEntityManager);
        when(entityManager.find(Goal.class, 5L)).thenAnswer(i -> {
            assertThat(TransactionSynchronizationManager.hasResource(entityManagerFactory)).isFalse();
            return null;
        });

        assertThat(access.canSubscribe("member", "Goal:5")).isFalse();
        assertThat(TransactionSynchronizationManager.getResource(entityManagerFactory)).isSameAs(requestEntityManager);

        access.setDocumentImports(imports, projects);
        assertThat(access.canSubscribe("member", "ImportSession:3")).isTrue();
        assertThat(TransactionSynchronizationManager.getResource(entityManagerFactory)).isSameAs(requestEntityManager);
    }
}
