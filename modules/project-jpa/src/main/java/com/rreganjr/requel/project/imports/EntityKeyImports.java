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

import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.project.EntityKeys;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.impl.KeyHolder;

/**
 * #542: put an imported entity's key back as the export recorded it, so a restored baseline or
 * a project moved to another install keeps the keys people have cited. An entity with no key (an
 * older export) draws a new one when it is linked to a glossary term, or when it is saved. A key that
 * is malformed, has the wrong prefix for its element, or repeats one already in the file fails the
 * import.
 *
 * <p>Call this right after creating the entity. It is already in its project, so any query (such as
 * for its approver) may save it, and a key can't change after that (#610).
 */
final class EntityKeyImports {

	private EntityKeyImports() {
	}

	static void apply(KeyHolder entity, String key, ImportUnitOfWork unitOfWork)
			throws ImportException {
		if (key == null || key.isBlank()) {
			return;
		}
		if (!EntityKeys.isValidFor(key, entity)) {
			throw new ImportException("\"" + nameOf(entity) + "\" has the key '" + key
					+ "', which is not a valid " + EntityKeys.prefixFor(entity)
					+ "- key (two letters, a hyphen and six of " + EntityKeys.ALPHABET + ")");
		}
		var earlier = unitOfWork.resolve(Keyed.class, key);
		if (earlier.isPresent()) {
			throw new ImportException("the key '" + key + "' is on both \""
					+ nameOf(earlier.get()) + "\" and \""
					+ nameOf(entity) + "\"");
		}
		unitOfWork.register(Keyed.class, key, entity);
		entity.setEntityKey(key);
	}

	/** #648: a user stakeholder's own name is null; it reads as its user. */
	private static String nameOf(Object entity) {
		return entity instanceof Stakeholder stakeholder ? stakeholder.getDisplayName()
				: ((ProjectOrDomainEntity) entity).getName();
	}
}
