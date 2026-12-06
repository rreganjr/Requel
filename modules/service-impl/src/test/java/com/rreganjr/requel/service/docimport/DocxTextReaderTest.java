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

/** #563: a .docx as Markdown, and the files it refuses. */
class DocxTextReaderTest {

	private final DocxTextReader reader = new DocxTextReader();

	@Test
	void headingsListsAndTablesBecomeMarkdownAndHeadersAreLeftOut() throws Exception {
		String text = reader.read(DocumentFixtures.libraryDocx(), "library.docx");

		assertThat(text).contains("# Tool library\n", "\n# Goals\n",
				"Members borrow tools and bring them back on time.",
				"- Borrow a tool\n  - Reserve it first\n", "1. Check the tool out",
				"\n## Glossary\n", "| Term | Meaning |\n| --- | --- |\n",
				"| Loan | A tool out with a member |",
				"| Late fee | Charged per day \\| capped |");
		assertThat(text).doesNotContain("Acme confidential");
		assertThat(text).doesNotContain("\n\n\n");
	}

	@Test
	void aZipBombIsRefused() throws Exception {
		assertThatThrownBy(() -> reader.read(DocumentFixtures.zipBombDocx(), "bomb.docx"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessage(DocxTextReader.NOT_DOCX);
	}

	@Test
	void anEncryptedDocxAndAWord97DocAreRefusedWithTheirOwnMessages() throws Exception {
		assertThatThrownBy(() -> reader.read(DocumentFixtures.ole2("EncryptedPackage"), "x.docx"))
				.hasMessage(DocxTextReader.ENCRYPTED);
		assertThatThrownBy(() -> reader.read(DocumentFixtures.ole2("WordDocument"), "x.docx"))
				.hasMessage(DocxTextReader.OLD_WORD);
	}

	@Test
	void somethingThatIsNotAWordDocumentIsRefused() {
		assertThatThrownBy(() -> reader.read("just text".getBytes(StandardCharsets.UTF_8), "a.docx"))
				.hasMessage(DocxTextReader.NOT_DOCX);
		assertThatThrownBy(() -> reader.read(new byte[] { 'P', 'K', 3, 4, 0, 0 }, "a.docx"))
				.hasMessage(DocxTextReader.NOT_DOCX);
	}

	@Test
	void readsOnlyTheDocxType() {
		assertThat(reader.reads(DocumentImportService.DOCX)).isTrue();
		assertThat(reader.reads(DocumentImportService.PDF)).isFalse();
	}
}
