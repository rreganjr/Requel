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
 * #514: a domain in the list of domains.
 *
 * @param key           the key it is known by, e.g. web-application
 * @param version       the version of its content
 * @param entityCount   how many goals, actors, stories, use cases, scenarios and terms it holds
 * @param questionCount how many questions it asks, the ones options raise included
 */
public record DomainSummaryDto(
        String key,
        String name,
        String description,
        int version,
        int entityCount,
        int questionCount,
        /** #516: hidden domains are listed only for a system administrator. */
        boolean hidden,
        /** #644: how many entities its base set has, which every project it is added to gets. */
        int starterItemCount,
        /** #644: how many questions it asks at first, before any answer raises more. */
        int initialQuestionCount
) {
}
