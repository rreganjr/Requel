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

import java.util.Locale;
import java.util.Optional;
import java.util.function.BiConsumer;
import java.util.HashSet;
import java.util.Set;

import org.springframework.util.StringUtils;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.utils.jaxb.imports.SolutionElementImportXml;

/**
 * #582: builds a project's solution tree from the file, parents before children, holding the file
 * to the rules the commands keep: the level of each kind, external only on a system, and names
 * unique among siblings. A file that breaks one is refused with the element and the rule.
 */
public class SolutionElementAssembler {

    private final ProjectOrDomain project;
    private final UserRepository userRepository;
    private final User defaultCreatedBy;

    public SolutionElementAssembler(ProjectOrDomain project, UserRepository userRepository,
            User defaultCreatedBy) {
        this.project = project;
        this.userRepository = userRepository;
        this.defaultCreatedBy = defaultCreatedBy;
    }

    /**
     * @param onAssembled called with each element and its annotation ids, for the annotation links
     */
    public void assemble(Iterable<SolutionElementImportXml> systems, ImportUnitOfWork unitOfWork,
            BiConsumer<SolutionElementImpl, Set<String>> onAssembled) throws ImportException {
        Set<String> siblingNames = new HashSet<>();
        for (SolutionElementImportXml xml : systems) {
            assemble(xml, null, siblingNames, unitOfWork, onAssembled);
        }
    }

    private void assemble(SolutionElementImportXml xml, SolutionElementImpl parent,
            Set<String> siblingNames, ImportUnitOfWork unitOfWork,
            BiConsumer<SolutionElementImpl, Set<String>> onAssembled) throws ImportException {
        String name = xml.getName() == null ? null : xml.getName().strip();
        if (!StringUtils.hasText(name)) {
            throw new ImportException("A solution element (" + xml.getId() + ") has no name.");
        }
        SolutionElementKind kind;
        try {
            kind = SolutionElementKind.parse(xml.getKind());
        } catch (IllegalArgumentException e) {
            throw new ImportException("Solution element " + name + ": " + e.getMessage());
        }
        String problem = kind.placementProblem(name, parent);
        if (problem == null) {
            problem = kind.externalProblem(name, xml.isExternal());
        }
        if (problem == null && !siblingNames.add(name.toLowerCase(Locale.ROOT))) {
            problem = "There is already an element named " + name + " in "
                    + (parent == null ? "the project" : parent.getName()) + ".";
        }
        if (problem != null) {
            throw new ImportException("The project file's solution elements break a rule: "
                    + problem);
        }
        SolutionElementImpl element = new SolutionElementImpl(project, resolveCreatedBy(xml, unitOfWork),
                name, xml.getText() == null ? "" : xml.getText(), kind, parent);
        element.setTechnology(StringUtils.hasText(xml.getTechnology()) ? xml.getTechnology().strip() : null);
        element.setExternal(xml.isExternal());
        for (String termId : xml.getGlossaryTermRefs()) {
            unitOfWork.resolve(GlossaryTermImpl.class, termId).ifPresent(term -> {
                element.getGlossaryTerms().add(term);
                term.getReferers().add(element);
            });
        }
        ReviewImports.apply(element, xml.toReviewState(), unitOfWork, userRepository); // #501
        EntityKeyImports.apply(element, xml.getKey(), unitOfWork); // #542
        if (parent != null) {
            parent.getChildren().add(element);
        }
        project.getSolutionElements().add(element);
        if (StringUtils.hasText(xml.getId())) {
            unitOfWork.register(SolutionElementImpl.class, xml.getId(), element);
            unitOfWork.register(SolutionElement.class, xml.getId(), element);
        }
        onAssembled.accept(element, new HashSet<>(xml.getAnnotationRefs()));
        Set<String> childNames = new HashSet<>();
        for (SolutionElementImportXml child : xml.getChildren()) {
            assemble(child, element, childNames, unitOfWork, onAssembled);
        }
    }

    private User resolveCreatedBy(SolutionElementImportXml xml, ImportUnitOfWork unitOfWork) {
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
