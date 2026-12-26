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

import java.util.List;

/**
 * Read DTO for a glossary term.
 * List view omits alternateTerms and referers for efficiency; detail view includes them.
 *
 * @param id               term id
 * @param version          optimistic lock version
 * @param name             the term name (unique within a project)
 * @param text             the definition/description of the term
 * @param createdBy        display name of creator
 * @param canonicalTermId  id of the canonical (preferred) term this is an alternate for, or null
 * @param canonicalTermName name of the canonical term, or null
 * @param alternateTerms   terms that reference this term as their canonical (detail view only)
 * @param referers         project entities that use this term, identified by NLP analysis (detail view only)
 * @param synonymUses      #348: for each alternate term, the referers whose name or text still
 *                         uses it, e.g. a renamed term's old name (detail view only)
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record GlossaryTermDto(
        Long id,
        int version,
        String name,
        String text,
        String createdBy,
        Long canonicalTermId,
        String canonicalTermName,
        List<EntityReferenceDto> alternateTerms,
        List<EntityReferenceDto> referers,
        List<SynonymUseDto> synonymUses,
        /** #501: the review status and approval; absent where a DTO is built without it. */
        ReviewDto review,
        /** #542: the key the entity is cited by, such as GO-7Q2K9M; absent for non-keyed types. */
        String entityKey,
        /** #648: the preferred term's key, for the link to it. */
        String canonicalTermKey,
        /**
         * #633: the items whose name or text uses this term's own name (detail view only), of those linked
         * to this term, to an alternate of it or to its preferred term. An item in {@code referers} but not
         * here has a link from before it, or the term, was reworded.
         */
        List<EntityReferenceDto> nameUses
) {
    /** Without the #633 uses of its own name. */
    public GlossaryTermDto(Long id, int version, String name, String text, String createdBy, Long canonicalTermId, String canonicalTermName, List<EntityReferenceDto> alternateTerms, List<EntityReferenceDto> referers, List<SynonymUseDto> synonymUses, ReviewDto review, String entityKey, String canonicalTermKey) {
        this(id, version, name, text, createdBy, canonicalTermId, canonicalTermName, alternateTerms, referers, synonymUses, review, entityKey, canonicalTermKey, null);
    }

    /** Without the #542 key. */
    public GlossaryTermDto(Long id, int version, String name, String text, String createdBy, Long canonicalTermId, String canonicalTermName, List<EntityReferenceDto> alternateTerms, List<EntityReferenceDto> referers, List<SynonymUseDto> synonymUses, ReviewDto review) {
        this(id, version, name, text, createdBy, canonicalTermId, canonicalTermName, alternateTerms, referers, synonymUses, review, null, null);
    }

    /** Without the review status (#501): the builders that don't need it. */
    public GlossaryTermDto(Long id, int version, String name, String text, String createdBy, Long canonicalTermId, String canonicalTermName, List<EntityReferenceDto> alternateTerms, List<EntityReferenceDto> referers, List<SynonymUseDto> synonymUses) {
        this(id, version, name, text, createdBy, canonicalTermId, canonicalTermName, alternateTerms, referers, synonymUses, null);
    }

}
