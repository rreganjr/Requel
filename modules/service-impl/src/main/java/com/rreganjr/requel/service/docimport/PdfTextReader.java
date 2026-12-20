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

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;

/**
 * #563: a PDF's text, page by page in reading order. Lines repeated at the top or bottom of most
 * pages (running headers, footers, page numbers) are dropped. A PDF with almost no text is taken
 * to be scanned and refused: Requel doesn't read text from images. A PDF that needs a password to
 * open is refused; one with only an owner password (printing or copying restrictions) is read.
 */
public class PdfTextReader implements DocumentTextReader {

	/** Below this many non-space characters a page on average, the PDF has no text layer. */
	static final int MIN_CHARS_PER_PAGE = 20;
	/** How far into the heap a PDF is read before it spills to a temporary file. */
	static final long MAX_MAIN_MEMORY = 32L * 1024 * 1024;
	/** The lines at each end of a page that may be a running header or footer. */
	static final int EDGE_LINES = 2;

	static final String NOT_PDF = "This file is not a valid PDF.";
	static final String ENCRYPTED = "This PDF is password-protected. Save a copy without the"
			+ " password and import that.";
	static final String SCANNED = "This PDF has no text layer (it looks scanned). Requel doesn't"
			+ " read text from images: import a PDF with selectable text, or the document it was"
			+ " made from.";
	static final String EMPTY = "This PDF has no pages.";

	@Override
	public boolean reads(String mediaType) {
		return DocumentImportService.PDF.equals(mediaType);
	}

	@Override
	public String read(byte[] bytes, String fileName) {
		try (PDDocument document = Loader.loadPDF(bytes, "", null, null,
				MemoryUsageSetting.setupMixed(MAX_MAIN_MEMORY).streamCache)) {
			if (document.isEncrypted()) {
				document.setAllSecurityToBeRemoved(true); // owner password only: read it
			}
			int pages = document.getNumberOfPages();
			if (pages == 0) {
				throw new IllegalArgumentException(EMPTY);
			}
			List<List<String>> lines = new ArrayList<>();
			PDFTextStripper stripper = new PDFTextStripper();
			stripper.setSortByPosition(true);
			long chars = 0;
			for (int page = 1; page <= pages; page++) {
				stripper.setStartPage(page);
				stripper.setEndPage(page);
				List<String> pageLines = new ArrayList<>();
				for (String line : stripper.getText(document).split("\\R")) {
					String trimmed = line.strip();
					pageLines.add(trimmed);
					chars += trimmed.replaceAll("\\s", "").length();
				}
				lines.add(pageLines);
			}
			if (chars < (long) MIN_CHARS_PER_PAGE * pages) {
				throw new IllegalArgumentException(SCANNED);
			}
			return join(withoutRunningLines(lines));
		} catch (InvalidPasswordException e) {
			throw new IllegalArgumentException(ENCRYPTED, e);
		} catch (IOException e) {
			throw new IllegalArgumentException(NOT_PDF, e);
		}
	}

	/**
	 * The pages without their running headers and footers: a line within {@link #EDGE_LINES} of
	 * either end of a page that, with its digits ignored, is at an end of at least half the pages
	 * and at least 3.
	 */
	static List<List<String>> withoutRunningLines(List<List<String>> pages) {
		if (pages.size() < 3) {
			return pages;
		}
		Map<String, Integer> counts = new HashMap<>();
		for (List<String> page : pages) {
			Set<String> seen = new HashSet<>();
			for (int i : edges(page)) {
				seen.add(key(page.get(i)));
			}
			seen.forEach(key -> counts.merge(key, 1, Integer::sum));
		}
		int threshold = Math.max(3, (pages.size() + 1) / 2);
		List<List<String>> kept = new ArrayList<>();
		for (List<String> page : pages) {
			Set<Integer> drop = new HashSet<>();
			for (int i : edges(page)) {
				if (counts.getOrDefault(key(page.get(i)), 0) >= threshold) {
					drop.add(i);
				}
			}
			List<String> rest = new ArrayList<>();
			for (int i = 0; i < page.size(); i++) {
				if (!drop.contains(i)) {
					rest.add(page.get(i));
				}
			}
			kept.add(rest);
		}
		return kept;
	}

	/** The indexes of the first and last non-blank lines of a page, up to EDGE_LINES each. */
	private static List<Integer> edges(List<String> page) {
		List<Integer> nonBlank = new ArrayList<>();
		for (int i = 0; i < page.size(); i++) {
			if (!page.get(i).isBlank()) {
				nonBlank.add(i);
			}
		}
		Set<Integer> edges = new java.util.LinkedHashSet<>();
		for (int i = 0; i < Math.min(EDGE_LINES, nonBlank.size()); i++) {
			edges.add(nonBlank.get(i));
			edges.add(nonBlank.get(nonBlank.size() - 1 - i));
		}
		return new ArrayList<>(edges);
	}

	/** A line with its digits ignored, so "Page 3 of 9" matches "Page 4 of 9". */
	private static String key(String line) {
		return line.replaceAll("\\d+", "#").replaceAll("\\s+", " ").strip().toLowerCase(java.util.Locale.ROOT);
	}

	private static String join(List<List<String>> pages) {
		StringBuilder out = new StringBuilder();
		for (List<String> page : pages) {
			String text = String.join("\n", page).strip();
			if (!text.isEmpty()) {
				out.append(text).append("\n\n");
			}
		}
		return out.toString().replaceAll("\n{3,}", "\n\n").strip() + "\n";
	}
}
