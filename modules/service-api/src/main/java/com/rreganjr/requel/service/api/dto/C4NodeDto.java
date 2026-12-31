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
 * #621: something in a C4 drawing that stands for one item of the model, so the app can select it.
 *
 * @param marker how to find it in the drawing: a class Requel put on a node or boundary, or the
 *               {@code data-id} Requel gave a line. Never a name, and never an id Mermaid made up
 * @param shape  {@link #NODE}, {@link #BOUNDARY} (the system a container view is about) or
 *               {@link #LINE}
 * @param item   the solution element, actor or relationship it stands for
 */
public record C4NodeDto(String marker, String shape, EntityReferenceDto item) {

	public static final String NODE = "node";
	public static final String BOUNDARY = "boundary";
	public static final String LINE = "line";
}
