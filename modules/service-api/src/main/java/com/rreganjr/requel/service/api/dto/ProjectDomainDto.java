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

/**
 * #516: a domain added to a project.
 *
 * @param version       the version the project has
 * @param loadedVersion the version the server has loaded, or null when it doesn't have the domain
 * @param hidden        whether the server's domain is hidden (false when it doesn't have it)
 * @param appliedAt     ISO-8601, or null
 * @param appliedBy     the username, or null
 */
public record ProjectDomainDto(
        String key,
        String name,
        int version,
        Integer loadedVersion,
        boolean hidden,
        String appliedAt,
        String appliedBy
) {
}
