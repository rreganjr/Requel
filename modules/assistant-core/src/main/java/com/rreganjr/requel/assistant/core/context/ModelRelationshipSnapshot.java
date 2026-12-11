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
package com.rreganjr.requel.assistant.core.context;

import java.util.List;

import com.rreganjr.requel.assistant.api.EntityRef;

/**
 * Issue #583: a relationship as an assistant sees it: its ends (type and id, with their names),
 * technology and the use cases it cites, with the description redacted and truncated like the
 * others.
 */
public record ModelRelationshipSnapshot(Long id, int version, String name, String text,
		EntityRef from, String fromName, EntityRef to, String toName, String technology,
		List<EntityRef> useCases) implements EntitySnapshot {
}
