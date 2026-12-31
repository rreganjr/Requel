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
package com.rreganjr.requel.gateway;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Objects;

/**
 * #649: a file sent with a command, for one too big to go in its input as base64.
 *
 * @param name    the file's name
 * @param size    its size in bytes
 * @param content opens it; it may be opened more than once
 */
public record GatewayFile(String name, long size, Content content) {

    /** Opens the file. */
    @FunctionalInterface
    public interface Content {
        InputStream open() throws IOException;
    }

    public GatewayFile {
        Objects.requireNonNull(content, "content");
    }

    public static GatewayFile of(Path path) throws IOException {
        return new GatewayFile(path.getFileName().toString(), Files.size(path),
                () -> Files.newInputStream(path));
    }
}
