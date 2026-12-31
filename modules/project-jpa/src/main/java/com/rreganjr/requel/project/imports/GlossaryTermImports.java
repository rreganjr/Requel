/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project.imports;

import java.util.Collection;

import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;
import com.rreganjr.requel.project.impl.KeyHolder;

/**
 * #688: links an imported item to the glossary terms the file links it to.
 *
 * <p>
 * Call this once the item is in its project, or for a step in a scenario, or with no query before it
 * is. A restore imports into a project that is already saved, so a query saves the terms with what
 * they are linked to, and fails on an item that nothing else saves.
 */
public final class GlossaryTermImports {

    private GlossaryTermImports() {
    }

    /**
     * Sets both sides: the term on the item, and the item in the term's referers. A term that isn't in
     * the file is skipped. The terms are assembled before anything that is linked to them.
     *
     * <p>
     * An item with no key in the file gets one here instead of when it is saved: a term's referers are
     * sorted by name and then key, and the order can't change once an item is in the set (#653).
     */
    public static void attach(ProjectOrDomainEntity item, Collection<String> termExternalIds,
            ImportUnitOfWork unitOfWork) {
        if (item instanceof KeyHolder keyed) {
            KeyHolder.assignKey(keyed);
        }
        termExternalIds.forEach(termId -> unitOfWork.resolve(GlossaryTermImpl.class, termId)
                .ifPresent(term -> {
                    item.getGlossaryTerms().add(term);
                    term.getReferers().add(item);
                }));
    }
}
