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
package com.rreganjr.requel.cli;

import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import picocli.CommandLine.Command;
import picocli.CommandLine.Parameters;

/**
 * {@code requel entity-key <project> <key>} (#542): the goal, story, actor, use case, scenario,
 * step or glossary term a key names.
 */
@Command(name = "entity-key", description = QueryDescriptions.GET_ENTITY_BY_KEY)
public class EntityKeyCommand extends AbstractQueryCommand {

    @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
    String projectName;

    @Parameters(index = "1", paramLabel = "KEY", description = QueryDescriptions.ENTITY_KEY)
    String key;

    @Override
    protected Object query(QueryGateway gateway) {
        return gateway.getEntityByKey(projectName, key);
    }

    @Override
    protected String renderText(Object result) {
        EntityReferenceDto ref = (EntityReferenceDto) result;
        return ref.entityKey() + "  " + ref.entityType() + " #" + ref.id() + "  " + ref.name();
    }
}
