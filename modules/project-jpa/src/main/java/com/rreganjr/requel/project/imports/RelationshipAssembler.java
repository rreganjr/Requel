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
package com.rreganjr.requel.project.imports;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.function.BiConsumer;

import org.springframework.util.StringUtils;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ModelRelationshipEnds;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.impl.ActorImpl;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;
import com.rreganjr.requel.project.impl.ModelRelationshipImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;
import com.rreganjr.requel.project.impl.UseCaseImpl;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.utils.jaxb.imports.RelationshipImportXml;

/**
 * #583: builds a project's relationships from the file, after its actors, solution elements and
 * use cases, holding the file to the rules the commands keep: ends that resolve, the end rules
 * and one relationship per direction. A file that breaks one is refused with the rule.
 */
public class RelationshipAssembler {

    private final ProjectOrDomain project;
    private final UserRepository userRepository;
    private final User defaultCreatedBy;

    public RelationshipAssembler(ProjectOrDomain project, UserRepository userRepository,
            User defaultCreatedBy) {
        this.project = project;
        this.userRepository = userRepository;
        this.defaultCreatedBy = defaultCreatedBy;
    }

    /**
     * @param onAssembled called with each relationship and its annotation ids, for the annotation links
     */
    public void assemble(Iterable<RelationshipImportXml> relationships, ImportUnitOfWork unitOfWork,
            BiConsumer<ModelRelationshipImpl, Set<String>> onAssembled) throws ImportException {
        for (RelationshipImportXml xml : relationships) {
            ProjectOrDomainEntity from = resolveEnd(xml.getFrom(), unitOfWork, xml);
            ProjectOrDomainEntity to = resolveEnd(xml.getTo(), unitOfWork, xml);
            String problem = ModelRelationshipEnds.endsProblem(from, to);
            if (problem == null) {
                problem = ModelRelationshipEnds.duplicateProblem(from, to, project.getModelRelationships(), null);
            }
            if (problem != null) {
                throw new ImportException("The project file's relationships break a rule: " + problem);
            }
            ModelRelationshipImpl relationship = new ModelRelationshipImpl(project,
                    resolveCreatedBy(xml, unitOfWork), from, to, xml.getText() == null ? "" : xml.getText());
            relationship.setTechnology(StringUtils.hasText(xml.getTechnology()) ? xml.getTechnology().strip() : null);
            for (String useCaseId : xml.getUseCaseRefs()) {
                UseCaseImpl useCase = unitOfWork.resolve(UseCaseImpl.class, useCaseId)
                        .orElseThrow(() -> new ImportException("Relationship " + relationship.getName()
                                + " cites a use case the file doesn't have: " + useCaseId));
                relationship.getUseCases().add(useCase);
            }
            for (String termId : xml.getGlossaryTermRefs()) {
                unitOfWork.resolve(GlossaryTermImpl.class, termId).ifPresent(term -> {
                    relationship.getGlossaryTerms().add(term);
                    term.getReferers().add(relationship);
                });
            }
            ReviewImports.apply(relationship, xml.toReviewState(), unitOfWork, userRepository); // #501
            EntityKeyImports.apply(relationship, xml.getKey(), unitOfWork); // #542
            project.getModelRelationships().add(relationship);
            if (StringUtils.hasText(xml.getId())) {
                unitOfWork.register(ModelRelationshipImpl.class, xml.getId(), relationship);
                unitOfWork.register(ModelRelationship.class, xml.getId(), relationship);
            }
            onAssembled.accept(relationship, new HashSet<>(xml.getAnnotationRefs()));
        }
    }

    private static ProjectOrDomainEntity resolveEnd(String id, ImportUnitOfWork unitOfWork,
            RelationshipImportXml xml) throws ImportException {
        if (StringUtils.hasText(id)) {
            Optional<ActorImpl> actor = unitOfWork.resolve(ActorImpl.class, id);
            if (actor.isPresent()) {
                return actor.get();
            }
            Optional<SolutionElementImpl> element = unitOfWork.resolve(SolutionElementImpl.class, id);
            if (element.isPresent()) {
                return element.get();
            }
        }
        throw new ImportException("Relationship " + xml.getId() + " has an end the file doesn't have: "
                + (id == null ? "(none)" : id) + "; each end must be an actor or a solution element.");
    }

    private User resolveCreatedBy(RelationshipImportXml xml, ImportUnitOfWork unitOfWork) {
        if (StringUtils.hasText(xml.getCreatedBy())) {
            Optional<User> resolved = unitOfWork.resolve(User.class, xml.getCreatedBy());
            if (resolved.isPresent()) {
                return resolved.get();
            }
            try {
                return userRepository.findUserByUsername(xml.getCreatedBy());
            } catch (Exception ignored) {
                // fall back to the importing user
            }
        }
        return defaultCreatedBy;
    }
}
