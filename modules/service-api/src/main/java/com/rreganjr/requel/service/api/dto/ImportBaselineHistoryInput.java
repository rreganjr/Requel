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

import com.rreganjr.requel.service.api.CommandDescription;
import jakarta.validation.constraints.NotBlank;

/**
 * #649: ImportBaselineHistory input. The archive is the multipart file part, or contentBase64.
 */
@CommandDescription(value = "Imports a baseline history archive, as the baseline history export writes it,"
        + " into a project (projectName). Each baseline in it is stored with its own name, reason,"
        + " date and taker; one the project already has is skipped, so importing the same archive"
        + " again adds nothing. The project itself doesn't change. The archive is the uploaded file,"
        + " or contentBase64, its bytes in base64. An archive of a project with another name is"
        + " refused unless confirmOtherProject is true. Returns how many were imported and skipped,"
        + " and each one refused with the reason.",
        authorization = "Edit on the project")
public record ImportBaselineHistoryInput(
        @NotBlank String projectName,
        /** Import an archive that was exported from a project with another name. */
        Boolean confirmOtherProject,
        /** The archive's bytes, base64; or send it as the multipart file part. */
        String contentBase64
) {
}
