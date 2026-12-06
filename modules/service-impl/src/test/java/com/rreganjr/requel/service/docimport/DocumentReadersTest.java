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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

/** #563: the reader an upload's media type picks, and the media types by name. */
class DocumentReadersTest {

	@Test
	void textIsUtf8WithoutAByteOrderMark() {
		byte[] bytes = "\uFEFF# Goals".getBytes(StandardCharsets.UTF_8);
		assertThat(DocumentReaders.read(bytes, DocumentImportService.TEXT_MARKDOWN, "a.md"))
				.isEqualTo("# Goals");
	}

	@Test
	void wordAndPdfAreReadFromTheirBytes() throws Exception {
		assertThat(DocumentReaders.read(DocumentFixtures.libraryDocx(), DocumentImportService.DOCX,
				"a.docx")).contains("# Goals");
		assertThat(DocumentReaders.isBinary(DocumentImportService.PDF)).isTrue();
		assertThat(DocumentReaders.isBinary(DocumentImportService.TEXT_PLAIN)).isFalse();
	}

	@Test
	void anUnreadableTypeIsRefusedNamingTheTypesThatCanBeImported() {
		assertThatThrownBy(() -> DocumentReaders.read(new byte[1], "image/png", "photo.png"))
				.hasMessageContaining(".txt, .md, .docx, .pdf")
				.hasMessageContaining("photo.png is image/png");
		assertThatThrownBy(() -> DocumentReaders.read(new byte[1], DocumentImportService.DOC,
				"old.doc")).hasMessage(DocxTextReader.OLD_WORD);
	}

	@Test
	void mediaTypesComeFromTheDeclaredTypeOrTheExtension() {
		assertThat(DocumentImportService.mediaTypeOf(null, "Spec.DOCX"))
				.isEqualTo(DocumentImportService.DOCX);
		assertThat(DocumentImportService.mediaTypeOf("application/octet-stream", "spec.pdf"))
				.isEqualTo(DocumentImportService.PDF);
		assertThat(DocumentImportService.mediaTypeOf("application/x-pdf", null))
				.isEqualTo(DocumentImportService.PDF);
		assertThat(DocumentImportService.mediaTypeOf(null, "old.doc"))
				.isEqualTo(DocumentImportService.DOC);
		assertThat(DocumentImportService.mediaTypeOf(null, null))
				.isEqualTo(DocumentImportService.TEXT_MARKDOWN);
	}
}
