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
 * #585: something Structurizr's inspections found in the solution model, such as a container
 * with no technology. Findings are advice; nothing is blocked by them.
 *
 * @param severity ERROR, WARNING, INFO
 * @param type     Structurizr's inspection type, such as model.container.technology
 * @param message  Structurizr's message
 * @param subject  the element or relationship it is about; null when it is about none
 */
public record C4FindingDto(String severity, String type, String message, EntityReferenceDto subject) {
}
