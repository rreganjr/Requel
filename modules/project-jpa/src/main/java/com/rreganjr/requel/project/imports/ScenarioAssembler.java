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
package com.rreganjr.requel.project.imports;

import com.rreganjr.requel.project.ProjectOrDomain;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;

import com.rreganjr.requel.imports.AggregateAssembler;
import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.imports.project.ScenarioImportDraft;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.impl.ScenarioImpl;
import com.rreganjr.requel.project.impl.StepImpl;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Optional;
import java.util.Set;
import org.springframework.util.StringUtils;

/**
 * Assembles scenarios/steps from drafts.
 */
public class ScenarioAssembler implements AggregateAssembler<ScenarioImportDraft, StepImpl> {

    private final ProjectOrDomain project; // #514: a domain loads through the same assemblers
    private final UserRepository userRepository;
    private final User defaultCreatedBy;
    /** The steps in a scenario. By identity, because two steps of one name are equal. */
    private final Set<StepImpl> stepsInUse = Collections.newSetFromMap(new IdentityHashMap<>());

    public ScenarioAssembler(ProjectOrDomain project, UserRepository userRepository, User defaultCreatedBy) {
        this.project = project;
        this.userRepository = userRepository;
        this.defaultCreatedBy = defaultCreatedBy;
    }

    @Override
    public Class<ScenarioImportDraft> draftType() {
        return ScenarioImportDraft.class;
    }

    @Override
    public Class<StepImpl> aggregateType() {
        return StepImpl.class;
    }

    @Override
    public StepImpl assemble(ScenarioImportDraft draft, ImportUnitOfWork unitOfWork) throws ImportException {
        if (draft == null) {
            throw new ImportException("scenario draft is required");
        }
        User createdBy = resolveCreatedBy(draft, unitOfWork);
        ScenarioType type;
        try {
            type = ScenarioType.valueOf(draft.getScenarioType());
        } catch (Exception e) {
            // treat step defaults as Primary
            type = ScenarioType.Primary;
        }
        StepImpl step = draft.isScenarioElement()
                ? new ScenarioImpl(project, createdBy, draft.getName(), draft.getDescription(), type)
                : new StepImpl(project, createdBy, draft.getName(), draft.getDescription(), type);
        EntityKeyImports.apply(step, draft.getEntityKey(), unitOfWork); // #542
        if (step instanceof ScenarioImpl scenario) {
            ReviewImports.apply(scenario, draft.getReview(), unitOfWork, userRepository); // #501
            unitOfWork.register(ScenarioImpl.class, draft.getExternalId(), scenario);
            unitOfWork.register(com.rreganjr.requel.project.Scenario.class, draft.getExternalId(), scenario);
        }
        applyActorRole(step, draft, unitOfWork);
        unitOfWork.register(StepImpl.class, draft.getExternalId(), step);
        unitOfWork.register(com.rreganjr.requel.project.Step.class, draft.getExternalId(), step);
        return step;
    }

    public void attachSteps(ScenarioImportDraft draft, ImportUnitOfWork unitOfWork) {
        unitOfWork.resolve(ScenarioImpl.class, draft.getExternalId()).ifPresent(scenario -> {
            draft.getStepRefs().forEach(stepId -> unitOfWork.resolve(StepImpl.class, stepId)
                    .ifPresent(step -> {
                        scenario.addStep(step);
                        stepsInUse.add(step);
                    }));
        });
    }

    /**
     * #688: the glossary terms a scenario or step is linked to. Called for each once the steps are
     * attached: until then a step belongs to nothing that is saved, and a term linked to it can't be
     * saved either. A step no scenario uses isn't imported, so it gets no link.
     */
    public void attachGlossaryTerms(ScenarioImportDraft draft, ImportUnitOfWork unitOfWork) {
        unitOfWork.resolve(StepImpl.class, draft.getExternalId())
                .filter(step -> step instanceof ScenarioImpl || stepsInUse.contains(step))
                .ifPresent(step -> GlossaryTermImports.attach(step, draft.getGlossaryTermExternalIds(),
                        unitOfWork));
    }

    /**
     * #468: the step's actor role. Actors are assembled before scenarios. A NAMED role whose actor
     * isn't in the file imports as no role, keeping the wording; an unknown role is refused.
     */
    private void applyActorRole(StepImpl step, ScenarioImportDraft draft, ImportUnitOfWork unitOfWork) {
        ActorRole role;
        try {
            role = ActorRole.parse(draft.getActorRole());
        } catch (IllegalArgumentException e) {
            throw new ImportException("step \"" + draft.getName() + "\": " + e.getMessage());
        }
        if (role == ActorRole.NAMED) {
            Optional<Actor> actor = StringUtils.hasText(draft.getActorExternalId())
                    ? unitOfWork.resolve(Actor.class, draft.getActorExternalId())
                    : Optional.empty();
            actor.ifPresent(step::setActor);
            return;
        }
        step.setActorRole(role);
    }

    private User resolveCreatedBy(ScenarioImportDraft draft, ImportUnitOfWork unitOfWork) {
        if (StringUtils.hasText(draft.getCreatedByExternalId())) {
            Optional<User> resolved = unitOfWork.resolve(User.class, draft.getCreatedByExternalId());
            if (resolved.isPresent()) {
                return resolved.get();
            }
            try {
                return userRepository.findUserByUsername(draft.getCreatedByExternalId());
            } catch (Exception ignored) {
            }
        }
        return defaultCreatedBy;
    }
}
