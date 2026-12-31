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
 * #585: a C4 view there is: a system context view of a system the project builds, or the
 * container view of one that has containers.
 *
 * @param system the system the view is about
 * @param type   {@link DiagramDto#CONTEXT} or {@link DiagramDto#CONTAINER}
 * @param title  "System context: Shop", "Containers: Shop"
 * @param items  #621: the elements, actors and relationships the view shows, so the app knows which
 *               view to open for one. A relationship is here only when a line stands for it alone
 */
public record C4ViewDto(EntityReferenceDto system, String type, String title, List<EntityReferenceDto> items) {
}
