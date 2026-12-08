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
import jakarta.validation.constraints.NotNull;

/**
 * #516: HideDomain input.
 */
@CommandDescription(value = "Hides a domain (hidden true) so it is no longer offered for adding to a"
        + " project, or shows it again (hidden false). Projects that have a hidden domain, and their"
        + " questions, keep working, and loading a later version keeps it hidden. Returns whether the"
        + " flag changed.",
        authorization = "SystemAdmin")
public record HideDomainInput(
        @NotBlank String domainKey,
        @NotNull Boolean hidden
) {
}
