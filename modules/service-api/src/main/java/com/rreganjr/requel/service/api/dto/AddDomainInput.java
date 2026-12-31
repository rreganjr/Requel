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

import com.rreganjr.requel.service.api.CommandDescription;

import jakarta.validation.constraints.NotBlank;

/**
 * #516: AddDomain input.
 */
@CommandDescription(value = "Adds a loaded domain (see listDomains) to a project: copies the domain's"
        + " base set of goals, actors, stories, use cases with scenarios, glossary terms,"
        + " stakeholders without accounts, solution elements and their relationships (an"
        + " entity whose name the project already has is linked and its blank parts filled, never"
        + " overwritten), and raises the domain's first questions as issues on the project, each with"
        + " a position per answer. Choosing an answer (ResolveIssue) adds that answer's entities and"
        + " raises its follow-on questions. Adding the version the project has changes nothing; an"
        + " earlier version is brought up to the loaded one. A hidden domain is refused, and"
        + " so is one whose loaded version isn't expectedVersion, when that is given. Returns the"
        + " outcome (ADDED, UPDATED or UNCHANGED), the version, and how many entities were created"
        + " and linked and questions raised. Create a project with domains by EditProject, then"
        + " AddDomain for each.",
        authorization = "Annotation[Edit] and Edit on each entity type the domain adds")
public record AddDomainInput(
        @NotBlank String projectName,
        /** The domain's key, from listDomains. */
        @NotBlank String domainKey,
        /**
         * #644: the version that was reviewed, from getDomain. The domain isn't added when the server
         * has another version by then. Omit it to add whichever version is loaded.
         */
        Integer expectedVersion
) {
}
