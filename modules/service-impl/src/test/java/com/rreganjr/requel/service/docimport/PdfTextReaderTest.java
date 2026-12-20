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
import java.util.List;

import org.junit.jupiter.api.Test;

/** #563: a PDF's text without its running headers and footers, and the PDFs it refuses. */
class PdfTextReaderTest {

	private final PdfTextReader reader = new PdfTextReader();

	@Test
	void keepsTheBodyInOrderAndDropsRunningHeadersAndPageNumbers() throws Exception {
		byte[] pdf = DocumentFixtures.pdf(List.of(
				List.of("Goals", "Members borrow tools and bring them back on time."),
				List.of("Actors", "A member borrows tools."),
				List.of("Glossary", "Loan: a tool out with a member.")));

		String text = reader.read(pdf, "library.pdf");

		assertThat(text).contains("Goals\nMembers borrow tools and bring them back on time.",
				"Actors\nA member borrows tools.", "Glossary\nLoan: a tool out with a member.");
		assertThat(text.indexOf("Goals")).isLessThan(text.indexOf("Actors"));
		assertThat(text.indexOf("Actors")).isLessThan(text.indexOf("Glossary"));
		assertThat(text).doesNotContain("Acme Tool Library Specification", "Page 1 of 3",
				"Page 3 of 3");
	}

	@Test
	void aShortPdfKeepsItsHeaderAndFooter() throws Exception {
		byte[] pdf = DocumentFixtures.pdf(List.of(List.of("Goals", "Members borrow tools.")));
		assertThat(reader.read(pdf, "one.pdf")).contains("Acme Tool Library Specification",
				"Page 1 of 1");
	}

	@Test
	void aScannedPdfIsRefused() throws Exception {
		assertThatThrownBy(() -> reader.read(DocumentFixtures.scannedPdf(), "scan.pdf"))
				.isInstanceOf(IllegalArgumentException.class)
				.hasMessage(PdfTextReader.SCANNED);
	}

	@Test
	void aPdfThatNeedsAPasswordIsRefusedButOneWithOnlyRestrictionsIsRead() throws Exception {
		assertThatThrownBy(() -> reader.read(DocumentFixtures.protectedPdf("open-sesame"), "p.pdf"))
				.hasMessage(PdfTextReader.ENCRYPTED);
		assertThat(reader.read(DocumentFixtures.protectedPdf(""), "r.pdf"))
				.contains("Members borrow tools and bring them back on time.");
	}

	@Test
	void somethingThatIsNotAPdfIsRefused() {
		assertThatThrownBy(() -> reader.read("not a pdf".getBytes(StandardCharsets.UTF_8), "x.pdf"))
				.hasMessage(PdfTextReader.NOT_PDF);
	}

	@Test
	void runningLinesMustBeAtAnEdgeOfMostPages() {
		List<List<String>> pages = List.of(
				List.of("Header", "Intro", "Shared line", "Body one", "Footer 1"),
				List.of("Header", "Body two", "Shared line", "More", "Footer 2"),
				List.of("Header", "Body three", "Footer 3"),
				List.of("Other top", "Body four", "Last"));

		List<List<String>> kept = PdfTextReader.withoutRunningLines(pages);

		assertThat(kept.get(0)).containsExactly("Intro", "Shared line", "Body one");
		assertThat(kept.get(2)).containsExactly("Body three");
		assertThat(kept.get(3)).containsExactly("Other top", "Body four", "Last");
	}
}
