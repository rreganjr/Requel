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
import com.rreganjr.requel.project.RestorePart;
import com.rreganjr.requel.service.api.dto.RestoreBaselineOverProjectInput;

/**
 * #610: lets {@code RestoreBaselineOverProject} through the gateway unless it would restore
 * stakeholders. That grants and takes away people's access to the project, which the gateway never
 * does for an external client ({@code EditUserStakeholder} is denied for the same reason); it stays
 * an action in the app, where the dialog lists who is affected first.
 */
public final class RestoreStakeholdersPolicy implements CommandPolicy {

    private final CommandPolicy delegate;

    public RestoreStakeholdersPolicy(CommandPolicy delegate) {
        this.delegate = delegate;
    }

    @Override
    public PolicyDecision evaluate(String commandType, Object input) {
        PolicyDecision base = delegate.evaluate(commandType, input);
        if (base.allowed() && input instanceof RestoreBaselineOverProjectInput in
                && in.restore() != null && in.restore().contains(RestorePart.STAKEHOLDERS)) {
            return PolicyDecision.deny("Restoring STAKEHOLDERS changes who has access to the project,"
                    + " so it is only available in the Requel app. Leave it out to restore the rest.");
        }
        return base;
    }
}
