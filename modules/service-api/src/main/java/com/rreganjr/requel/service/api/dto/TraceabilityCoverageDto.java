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
 * #615: how much of one entity type traces. {@code entityType} is an
 * {@link EntityReferenceDto#entityType()} such as {@code Goal}; {@code eligibleCount} is how many of
 * the project's entities of the type the traceability checks look at; {@code withGapsCount} is how
 * many of those have at least one gap, each counted once however many it has.
 */
public record TraceabilityCoverageDto(String entityType, int eligibleCount, int withGapsCount) {
}
