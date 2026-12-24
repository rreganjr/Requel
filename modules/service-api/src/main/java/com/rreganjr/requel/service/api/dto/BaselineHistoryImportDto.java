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
package com.rreganjr.requel.service.api.dto;

import java.util.List;

/**
 * #649: what importing a baseline history did.
 *
 * @param projectName        the project it was imported into
 * @param archiveProjectName the project it was exported from
 * @param imported           how many baselines were added
 * @param alreadyThere       how many the project already had
 * @param refused            the ones that couldn't be read, and why
 * @param toBePruned         how many of the oldest automatic baselines the project's next one
 *                           removes, when it has more than {@code automaticKept}; otherwise 0
 * @param automaticKept      how many automatic baselines a project keeps
 */
public record BaselineHistoryImportDto(String projectName, String archiveProjectName, int imported,
        int alreadyThere, List<RefusedBaselineDto> refused, int toBePruned, int automaticKept) {

    /** @param baseline its name, or when it was taken */
    public record RefusedBaselineDto(String baseline, String reason) {
    }
}
