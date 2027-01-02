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
package com.rreganjr.requel.service.command;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

/** Binds the loosely typed input of a command to the command's input DTO. */
public final class CommandInputBinding {

    private CommandInputBinding() {
    }

    /**
     * Jackson 3 reports input that doesn't fit the DTO with its own exception (#705). The callers
     * answer an {@link IllegalArgumentException} as bad input, so that is what they get.
     *
     * @throws IllegalArgumentException when the input doesn't fit {@code inputType}
     */
    public static <T> T bind(ObjectMapper objectMapper, Object rawInput, Class<T> inputType) {
        try {
            return objectMapper.convertValue(rawInput, inputType);
        } catch (JacksonException e) {
            throw new IllegalArgumentException(e.getMessage(), e);
        }
    }
}
