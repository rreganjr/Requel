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
 * #516: what AddDomain did.
 *
 * @param outcome         ADDED, UPDATED (an earlier version was brought up to the loaded one) or
 *                        UNCHANGED (the project has the loaded version)
 * @param previousVersion the version the project had, or null if it had none
 */
public record AddDomainResultDto(
        String key,
        String name,
        int version,
        Integer previousVersion,
        String outcome,
        int created,
        int linked,
        int questionsRaised
) {
}
