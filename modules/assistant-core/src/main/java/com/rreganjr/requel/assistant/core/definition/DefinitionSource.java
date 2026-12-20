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
package com.rreganjr.requel.assistant.core.definition;

/** Issue #260: where an assistant definition came from. */
public enum DefinitionSource {
	/** Shipped on the classpath ({@code ai/definitions/*.json}) and seeded at startup. */
	BUNDLED,
	/** Authored by, or forked into, one project. Never overwritten by a seed. */
	PROJECT,
	/**
	 * Issue #370: authored by, or forked into, an organization by a SystemAdmin. Every project in
	 * the organization sees it, between the bundled definitions and the project's own.
	 */
	ORGANIZATION
}
