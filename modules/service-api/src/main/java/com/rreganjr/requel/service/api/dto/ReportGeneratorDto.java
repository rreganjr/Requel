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

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Read DTO for a report generator (document template).
 * List view omits text (XSLT) for efficiency; detail view includes it.
 *
 * @param id        report generator id
 * @param version   optimistic lock version
 * @param name      template name (unique within a project)
 * @param text      XSLT stylesheet content (detail view only, null in list view)
 * @param createdBy display name of creator
 * @param builtinKey the bundled generator this one renders (issue #275), null for one whose own
 *                   text is the template; editing a bundled generator's text detaches it
 * @param parameters the parameters a caller may set on a run (issue #496): the template's
 *                   top-level {@code xsl:param} names, except the ones Requel sets
 *                   ({@code projectVersion}, {@code generatedAt})
 * @param entityKey  #648: the key it is cited and linked by, such as RP-7Q2K9M
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReportGeneratorDto(Long id, int version, String name, String text, String createdBy,
        String builtinKey, java.util.List<String> parameters, String entityKey) {

    public ReportGeneratorDto(Long id, int version, String name, String text, String createdBy,
            String builtinKey) {
        this(id, version, name, text, createdBy, builtinKey, null, null);
    }
}
