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

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * #563: the readers an upload's media type picks between: UTF-8 text and Markdown (#503), Word
 * (.docx) and PDF.
 */
public final class DocumentReaders {

	/** Plain text and Markdown: UTF-8, without a byte-order mark. */
	static final DocumentTextReader TEXT = new DocumentTextReader() {
		@Override
		public boolean reads(String mediaType) {
			return DocumentImportService.TEXT_PLAIN.equals(mediaType)
					|| DocumentImportService.TEXT_MARKDOWN.equals(mediaType);
		}

		@Override
		public String read(byte[] bytes, String fileName) {
			String text = new String(bytes, StandardCharsets.UTF_8);
			return text.startsWith("\uFEFF") ? text.substring(1) : text;
		}
	};

	private static final List<DocumentTextReader> READERS = List.of(TEXT, new DocxTextReader(),
			new PdfTextReader());

	private DocumentReaders() {
	}

	/** Whether {@code mediaType} is read from bytes rather than sent as text. */
	public static boolean isBinary(String mediaType) {
		return DocumentImportService.DOCX.equals(mediaType)
				|| DocumentImportService.PDF.equals(mediaType);
	}

	/** The text of a document of {@code mediaType}; refused when no reader reads the type. */
	public static String read(byte[] bytes, String mediaType, String fileName) {
		for (DocumentTextReader reader : READERS) {
			if (reader.reads(mediaType)) {
				return reader.read(bytes, fileName);
			}
		}
		throw new IllegalArgumentException(DocumentImportService.unsupported(mediaType, fileName));
	}
}
