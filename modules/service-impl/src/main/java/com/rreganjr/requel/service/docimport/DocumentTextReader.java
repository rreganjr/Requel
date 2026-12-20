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
package com.rreganjr.requel.service.docimport;

/**
 * #563: turns an uploaded document into the Markdown text an import extracts from. A reader
 * refuses a file it can't read with an {@link IllegalArgumentException} whose message is for the
 * user: what is wrong with the file and what to do about it.
 */
public interface DocumentTextReader {

	/** Whether this reader reads documents of {@code mediaType}. */
	boolean reads(String mediaType);

	/** The document's text as Markdown. */
	String read(byte[] bytes, String fileName);
}
