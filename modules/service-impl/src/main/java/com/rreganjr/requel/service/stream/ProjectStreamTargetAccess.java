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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.spi.AnnotatableTypeRegistry;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.query.ProjectReadAccess;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.UserRepository;

/**
 * Issue #450: the event stream's subscription rule.
 * <ul>
 *   <li>The broadcasts ({@link #PROJECT_BROADCAST}, {@link #PERMISSIONS_BROADCAST}): anyone signed
 *       in. Their payload names nothing.</li>
 *   <li>An annotatable entity, by its {@link AnnotatableTypeRegistry} type ({@code Goal},
 *       {@code UseCase}, {@code Project} with a real id, ...): when the user can read the
 *       entity's project ({@link ProjectReadAccess}), the same rule the annotation and tag reads
 *       use. {@code Stakeholder} is a stakeholder of either kind (#660).</li>
 *   <li>Anything else, including an unknown type, a malformed key or an entity that doesn't
 *       exist: refused. One answer for all of these, so a refusal says nothing about what
 *       exists.</li>
 * </ul>
 * <b>Database connections.</b> {@code GET /api/events/stream} is a request that lasts as long as
 * the stream, and open-in-view binds one EntityManager to it for that whole time. A lookup on that
 * EntityManager would pin a pooled connection to every open stream (ten browser tabs exhausted the
 * pool in the e2e run). With no transaction yet active, even a {@code REQUIRES_NEW} transaction
 * starts on that request-bound EntityManager, which holds its connection until the request ends.
 * So broadcasts and malformed keys never touch the database, and for the entity lookup the
 * request's EntityManager is unbound for the duration: the read-only transaction then gets its own
 * EntityManager, closed (connection returned) as soon as it ends, and the request's is bound back.
 */
@Component
public class ProjectStreamTargetAccess implements StreamTargetAccess {

    private static final Logger log = LoggerFactory.getLogger(ProjectStreamTargetAccess.class);

    /**
     * #660: a target name that covers several registered types. A stakeholder has one page whether
     * or not it has an account, and that page's updates are published as {@code Stakeholder}, but
     * the registry only has the two kinds. Their ids come from one table, so at most one matches.
     */
    private static final Map<String, List<String>> REGISTERED_TYPES = Map.of(
            "Stakeholder", List.of("UserStakeholder", "NonUserStakeholder"));

    private final AnnotatableTypeRegistry annotatableTypeRegistry;
    private final EntityManager entityManager;
    private final UserRepository userRepository;
    private final TransactionTemplate lookupTransaction;
    private final EntityManagerFactory entityManagerFactory;

    public ProjectStreamTargetAccess(AnnotatableTypeRegistry annotatableTypeRegistry,
            EntityManager entityManager, UserRepository userRepository,
            PlatformTransactionManager transactionManager, EntityManagerFactory entityManagerFactory) {
        this.annotatableTypeRegistry = annotatableTypeRegistry;
        this.entityManager = entityManager;
        this.userRepository = userRepository;
        this.entityManagerFactory = entityManagerFactory;
        this.lookupTransaction = new TransactionTemplate(transactionManager);
        this.lookupTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.lookupTransaction.setReadOnly(true);
    }

    /** #503: a document import session's updates, for whoever can read its project. */
    static final String IMPORT_SESSION = "ImportSession";

    private DocumentImportStore documentImportStore;
    private ProjectRepository projectRepository;

    @Autowired(required = false)
    public void setDocumentImports(DocumentImportStore documentImportStore,
            ProjectRepository projectRepository) {
        this.documentImportStore = documentImportStore;
        this.projectRepository = projectRepository;
    }

    private boolean canSubscribeToImportSession(String username, long id) {
        if (documentImportStore == null || projectRepository == null) {
            return false;
        }
        Object requestEntityManager = TransactionSynchronizationManager
                .unbindResourceIfPossible(entityManagerFactory);
        try {
            Boolean allowed = lookupTransaction.execute(status -> {
                Long projectId = documentImportStore.find(id)
                        .map(DocumentImportSession::getProjectId).orElse(null);
                if (projectId == null) {
                    return false;
                }
                Project project = projectRepository.findById(Project.class, projectId);
                return ProjectReadAccess.canRead(project, userRepository.findUserByUsername(username));
            });
            return Boolean.TRUE.equals(allowed);
        } catch (Exception e) {
            log.debug("canSubscribe user={} import session={} refused: {}", username, id, e.toString());
            return false;
        } finally {
            if (requestEntityManager != null) {
                TransactionSynchronizationManager.bindResource(entityManagerFactory, requestEntityManager);
            }
        }
    }

    @Override
    public boolean canSubscribe(String username, String targetKey) {
        if (username == null || targetKey == null) {
            return false;
        }
        if (PROJECT_BROADCAST.equals(targetKey) || PERMISSIONS_BROADCAST.equals(targetKey)) {
            return true;
        }
        int colon = targetKey.indexOf(':');
        if (colon <= 0 || colon == targetKey.length() - 1) {
            return false;
        }
        long id;
        try {
            id = Long.parseLong(targetKey.substring(colon + 1));
        } catch (NumberFormatException e) {
            return false;
        }
        String typeName = targetKey.substring(0, colon);
        if (IMPORT_SESSION.equals(typeName)) {
            return canSubscribeToImportSession(username, id);
        }
        List<Class<? extends Annotatable>> types = entityTypes(typeName);
        if (types.isEmpty()) {
            return false;
        }
        // The request's open-in-view EntityManager, if any: unbound so the lookup can't pin a
        // connection to it (see the class comment), and bound back afterwards.
        Object requestEntityManager = TransactionSynchronizationManager
                .unbindResourceIfPossible(entityManagerFactory);
        try {
            Boolean allowed = lookupTransaction.execute(status -> {
                Annotatable entity = find(types, id);
                if (entity == null) {
                    return false;
                }
                Project project = ProjectReadAccess.projectOf(entity);
                User user = userRepository.findUserByUsername(username);
                return ProjectReadAccess.canRead(project, user);
            });
            return Boolean.TRUE.equals(allowed);
        } catch (Exception e) {
            // An unknown user, a lookup failure: "no".
            log.debug("canSubscribe user={} target={} refused: {}", username, targetKey, e.toString());
            return false;
        } finally {
            if (requestEntityManager != null) {
                TransactionSynchronizationManager.bindResource(entityManagerFactory, requestEntityManager);
            }
        }
    }

    /** The entity classes a target name stands for: none for an unknown name. */
    private List<Class<? extends Annotatable>> entityTypes(String typeName) {
        List<Class<? extends Annotatable>> types = new ArrayList<>();
        for (String registered : REGISTERED_TYPES.getOrDefault(typeName, List.of(typeName))) {
            annotatableTypeRegistry.resolveEntityType(registered).ifPresent(types::add);
        }
        return types;
    }

    private Annotatable find(List<Class<? extends Annotatable>> types, long id) {
        for (Class<? extends Annotatable> type : types) {
            Annotatable entity = entityManager.find(type, id);
            if (entity != null) {
                return entity;
            }
        }
        return null;
    }
}
