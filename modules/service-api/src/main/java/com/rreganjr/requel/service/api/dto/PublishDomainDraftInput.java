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

import java.util.Map;

import com.rreganjr.requel.project.DomainDrafts.Decision;
import com.rreganjr.requel.service.api.CommandDescription;

import jakarta.validation.constraints.NotBlank;

@CommandDescription(value = "Publishes a domain's draft as its next version and removes the draft."
        + " decisions says, for each answer its review lists as affected, by its ref, what happens where"
        + " projects have an open question about it: KEEP (the same answer in other words) or RETIRE (it"
        + " can't be chosen there any more). Returns what loading it did, as LoadDomain does.",
        authorization = "SystemAdmin")
public record PublishDomainDraftInput(
        @NotBlank String domainKey,
        @NotBlank String revision,
        Map<String, Decision> decisions
) {
}
