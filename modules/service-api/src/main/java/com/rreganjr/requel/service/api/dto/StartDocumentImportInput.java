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
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * #503: StartDocumentImport input; #563 adds .docx and PDF, as contentBase64. A file is uploaded through
 * {@code POST /api/projects/{name}/imports}, which builds this input from it.
 */
@CommandDescription(value = "Starts importing requirements into a project (projectName) from a"
        + " text, Markdown, Word (.docx) or PDF document: text is a text or Markdown document,"
        + " contentBase64 is a .docx or PDF file's bytes in base64 (or send any of the four as the"
        + " multipart file part), sourceTitle names it (required with text; a file's name is the"
        + " default for a file; it becomes the"
        + " source the created entities are linked to, so use the same title to re-import a"
        + " revised version), mediaType is text/plain, text/markdown (the default),"
        + " application/vnd.openxmlformats-officedocument.wordprocessingml.document or"
        + " application/pdf, and fileName is optional (its extension names the type when"
        + " mediaType is left out). A .docx keeps its headings, lists and tables; a PDF's running"
        + " headers and footers are dropped; a scanned PDF, a password-protected file and a .doc"
        + " are refused. The project's AI provider extracts candidate goals, stories, actors, use"
        + " cases with their steps, and glossary terms, in the background; read the session with"
        + " getImportSession until its status is READY (or FAILED), decide each candidate with"
        + " DecideImportCandidates, then ApplyDocumentImport. Refused when AI is off, the project"
        + " doesn't allow sending its text to the provider, or the text is empty or too long."
        + " mode PROPOSE (#511) drafts from a rough idea instead: the provider proposes the"
        + " requirements the idea implies, each quoting the idea's words or marked inferred with"
        + " the assumption it made; review and apply them the same way. mode MODEL (#587)"
        + " proposes a C4 model from the project's requirements instead: systems, containers and"
        + " the relationships between them and the actors, each with a reason, the keys of the"
        + " requirements it comes from and what it invented; send no text (the server lists the"
        + " requirements), and sourceTitle defaults to \"C4 model\". Accepting adds a note to"
        + " each entity with its reason. mode EXTRACT is the default. Returns the session.",
        authorization = "Edit on the project")
public record StartDocumentImportInput(
        @NotBlank String projectName,
        @Size(max = 255) String sourceTitle,
        String text,
        @Pattern(regexp = "\\s*(text/(plain|markdown)|application/pdf"
                + "|application/vnd\\.openxmlformats-officedocument\\.wordprocessingml\\.document)\\s*",
                message = "must be text/plain, text/markdown, application/pdf or the .docx type")
        String mediaType,
        @Size(max = 255) String fileName,
        @Pattern(regexp = "(?i)\\s*(extract|propose|model)\\s*", message = "must be EXTRACT, PROPOSE or MODEL")
        String mode,
        /** #563: a .docx or PDF file's bytes, base64; instead of text. */
        String contentBase64
) {
}
