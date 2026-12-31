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

/**
 * #621: a C4 view for the Model page to draw and select in: what {@link DiagramDto} has, and the
 * drawing with its node list. Only the {@code interactive} read returns it.
 *
 * @param text    the view's source, the same as {@link DiagramDto} has
 * @param drawing the Mermaid text to draw: short labels, no colours (the app's theme has them) and
 *                the markers of {@code nodes}
 * @param nodes   what in the drawing stands for one item of the model. A line that stands for
 *                several relationships isn't in it
 */
public record C4DrawingDto(String type, String format, String title, String text, String drawing,
		List<C4NodeDto> nodes) {
}
