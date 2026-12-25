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

/**
 * #514: LoadDomain input. Through /api/commands the file can also be uploaded as the multipart
 * file part.
 */
@CommandDescription(value = "Loads a domain (a project starter: goals, actors, stories, use cases"
        + " with scenarios, glossary terms, stakeholders without accounts, solution elements and their"
        + " relationships, and a tree of questions whose options each add some of"
        + " them) from a domain file valid against domain.xsd: content is the file's XML, or"
        + " contentBase64 its bytes in base64 (or send it as the multipart file part). The file is"
        + " checked before anything is stored, and an invalid one is refused with every problem"
        + " found. If a domain with the file's key is loaded at the same version, nothing changes;"
        + " at an older version, the file's replaces it; at a newer one, nothing changes. Returns"
        + " the key, the version, the outcome (LOADED, REPLACED, UNCHANGED or OLDER) and the"
        + " version loaded before. Read domains with listDomains and getDomain.",
        authorization = "SystemAdmin")
public record LoadDomainInput(
        /** The domain file's XML; or contentBase64. */
        String content,
        /** The domain file's bytes, base64; instead of content. */
        String contentBase64
) {
}
