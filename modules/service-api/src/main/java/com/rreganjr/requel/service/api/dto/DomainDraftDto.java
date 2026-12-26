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

import com.rreganjr.requel.domain.format.DomainContent;
import com.rreganjr.requel.domain.format.DomainContentProblem;

/**
 * #646: a domain's draft for the editor or, when it has none, what one would start from.
 *
 * @param name the loaded version's name; the draft's own is in its content
 * @param revision names this save; send it with the next one. Null when nothing is saved yet.
 * @param baseVersion the version the draft started from
 * @param loadedVersion the version the server has. When it isn't {@code baseVersion}, another was
 *        loaded since, and the draft can't be published over it unseen.
 * @param nextVersion the version publishing makes
 * @param updatedAt when it was last saved, ISO 8601
 * @param updatedBy the username of who saved it
 * @param problems what keeps it from being published
 */
public record DomainDraftDto(
        String key,
        String name,
        String revision,
        int baseVersion,
        int loadedVersion,
        int nextVersion,
        String updatedAt,
        String updatedBy,
        DomainContent content,
        List<DomainContentProblem> problems
) {
}
