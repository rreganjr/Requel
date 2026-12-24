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
package com.rreganjr.requel.service.gateway;

import com.rreganjr.requel.gateway.CommandPolicy;
import com.rreganjr.requel.gateway.PolicyDecision;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.RestorePart;
import com.rreganjr.requel.service.api.dto.RestoreBaselineInput;
import com.rreganjr.requel.service.api.dto.RestoreBaselineOverProjectInput;

/**
 * #610, #649: lets baselines be restored through the gateway unless that would do what an external
 * client can't do directly. Restoring stakeholders over a project grants and takes away people's
 * access ({@code EditUserStakeholder} is denied too), and restoring AI definitions writes the
 * assistants' instructions (as are the assistant definition commands). A client can supply a
 * baseline itself by importing one, and restoring that as a new project would be
 * {@code ImportProject}, which is denied. All of these stay in the app, where a person chooses them.
 */
public final class BaselineRestorePolicy implements CommandPolicy {

    private final CommandPolicy delegate;
    private final ProjectRepository projectRepository;
    private final BaselineStore baselineStore;

    public BaselineRestorePolicy(CommandPolicy delegate, ProjectRepository projectRepository,
            BaselineStore baselineStore) {
        this.delegate = delegate;
        this.projectRepository = projectRepository;
        this.baselineStore = baselineStore;
    }

    @Override
    public PolicyDecision evaluate(String commandType, Object input) {
        PolicyDecision base = delegate.evaluate(commandType, input);
        if (!base.allowed()) {
            return base;
        }
        if (input instanceof RestoreBaselineOverProjectInput in && in.restore() != null) {
            if (in.restore().contains(RestorePart.STAKEHOLDERS)) {
                return PolicyDecision.deny("Restoring STAKEHOLDERS changes who has access to the project,"
                        + " so it is only available in the Requel app. Leave it out to restore the rest.");
            }
            if (in.restore().contains(RestorePart.AI_DEFINITIONS)) {
                return PolicyDecision.deny("Restoring AI_DEFINITIONS changes what the assistants are"
                        + " told, so it is only available in the Requel app. Leave it out to restore the"
                        + " rest.");
            }
        }
        if (input instanceof RestoreBaselineInput in && isImported(in)) {
            return PolicyDecision.deny("This baseline was imported from a file, so it can only be"
                    + " restored as a new project in the Requel app.");
        }
        return base;
    }

    /** False when there is no such baseline: the command says so. */
    private boolean isImported(RestoreBaselineInput in) {
        try {
            return baselineStore.find(projectRepository.findProjectByName(in.projectName()).getId(),
                    in.baselineId()).filter(b -> b.getDateImported() != null).isPresent();
        } catch (RuntimeException e) {
            return false;
        }
    }
}
