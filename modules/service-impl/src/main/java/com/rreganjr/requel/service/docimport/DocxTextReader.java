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

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.poi.EncryptedDocumentException;
import org.apache.poi.poifs.filesystem.FileMagic;
import org.apache.poi.poifs.filesystem.POIFSFileSystem;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.xwpf.usermodel.IBodyElement;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFStyle;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;

/**
 * #563: a Word document (.docx) as Markdown. Paragraphs in the built-in heading styles become
 * headings, numbered and bulleted paragraphs list items, and tables Markdown tables. Headers,
 * footers, comments, footnotes, deleted text and images are left out.
 *
 * <p>A .docx is a zip, so POI's zip-bomb limits apply: an entry that inflates more than 100 times
 * its compressed size, or past {@link #MAX_ENTRY_BYTES}, is refused. An encrypted .docx and a Word
 * 97-2003 .doc (both OLE2 files) are refused with their own messages.
 */
public class DocxTextReader implements DocumentTextReader {

	/** The largest a single entry of the zip may inflate to. */
	static final long MAX_ENTRY_BYTES = 100L * 1024 * 1024;

	static final String NOT_DOCX = "This file is not a valid Word document (.docx), or it is too"
			+ " large when unpacked.";
	static final String ENCRYPTED = "This Word document is password-protected. Remove the password"
			+ " in Word and import it again.";
	static final String OLD_WORD = "This is a Word 97-2003 document (.doc). Save it as .docx in"
			+ " Word and import that.";

	private static final Pattern HEADING = Pattern.compile("(?i)^heading\\s*([1-6])$");

	static {
		// POI's defaults, made explicit, and an entry cap well below POI's 4 GB default
		ZipSecureFile.setMinInflateRatio(0.01);
		ZipSecureFile.setMaxEntrySize(MAX_ENTRY_BYTES);
	}

	@Override
	public boolean reads(String mediaType) {
		return DocumentImportService.DOCX.equals(mediaType);
	}

	@Override
	public String read(byte[] bytes, String fileName) {
		FileMagic magic = magic(bytes);
		if (magic == FileMagic.OLE2) {
			throw new IllegalArgumentException(encrypted(bytes) ? ENCRYPTED : OLD_WORD);
		}
		if (magic != FileMagic.OOXML) {
			throw new IllegalArgumentException(NOT_DOCX);
		}
		try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(bytes))) {
			return markdown(document);
		} catch (EncryptedDocumentException e) {
			throw new IllegalArgumentException(ENCRYPTED, e);
		} catch (IOException | RuntimeException e) {
			// zip bombs, entries over the size cap and malformed packages all land here
			throw new IllegalArgumentException(NOT_DOCX, e);
		}
	}

	static String markdown(XWPFDocument document) {
		StringBuilder out = new StringBuilder();
		for (IBodyElement element : document.getBodyElements()) {
			if (element instanceof XWPFParagraph paragraph) {
				paragraph(document, paragraph, out);
			} else if (element instanceof XWPFTable table) {
				table(table, out);
			}
		}
		return out.toString().replaceAll("\n{3,}", "\n\n").strip() + "\n";
	}

	private static void paragraph(XWPFDocument document, XWPFParagraph paragraph,
			StringBuilder out) {
		String text = paragraph.getText().replace('\u00A0', ' ').strip();
		if (text.isEmpty()) {
			return;
		}
		int heading = headingLevel(document, paragraph);
		if (heading > 0) {
			out.append("\n").append("#".repeat(heading)).append(' ').append(oneLine(text))
					.append("\n\n");
			return;
		}
		if (paragraph.getNumID() != null) {
			int level = paragraph.getNumIlvl() == null ? 0 : paragraph.getNumIlvl().intValue();
			String format = paragraph.getNumFmt();
			boolean bullet = format == null || format.equalsIgnoreCase("bullet");
			out.append("  ".repeat(Math.max(0, level))).append(bullet ? "- " : "1. ")
					.append(oneLine(text)).append("\n");
			return;
		}
		if (out.length() > 0 && out.charAt(out.length() - 1) == '\n'
				&& !out.toString().endsWith("\n\n")) {
			out.append("\n"); // a paragraph after a list
		}
		out.append(text).append("\n\n");
	}

	/** 1-6 for a paragraph in a heading style (Title is 1); 0 otherwise. */
	static int headingLevel(XWPFDocument document, XWPFParagraph paragraph) {
		String styleId = paragraph.getStyle();
		if (styleId == null) {
			return 0;
		}
		String name = styleId;
		if (document.getStyles() != null) {
			XWPFStyle style = document.getStyles().getStyle(styleId);
			if (style != null && style.getName() != null) {
				name = style.getName();
			}
		}
		for (String candidate : List.of(name, styleId)) {
			String normalized = candidate.strip().toLowerCase(Locale.ROOT);
			if (normalized.equals("title")) {
				return 1;
			}
			Matcher matcher = HEADING.matcher(normalized);
			if (matcher.matches()) {
				return Integer.parseInt(matcher.group(1));
			}
		}
		return 0;
	}

	private static void table(XWPFTable table, StringBuilder out) {
		List<XWPFTableRow> rows = table.getRows();
		if (rows.isEmpty()) {
			return;
		}
		int columns = 0;
		for (XWPFTableRow row : rows) {
			columns = Math.max(columns, row.getTableCells().size());
		}
		if (columns == 0) {
			return;
		}
		out.append("\n");
		for (int r = 0; r < rows.size(); r++) {
			List<XWPFTableCell> cells = rows.get(r).getTableCells();
			out.append('|');
			for (int c = 0; c < columns; c++) {
				String text = c < cells.size() ? cells.get(c).getText() : "";
				out.append(' ').append(oneLine(text).replace("|", "\\|")).append(" |");
			}
			out.append("\n");
			if (r == 0) {
				out.append('|').append(" --- |".repeat(columns)).append("\n");
			}
		}
		out.append("\n");
	}

	private static String oneLine(String text) {
		return text.replace('\u00A0', ' ').replaceAll("\\s+", " ").strip();
	}

	private static FileMagic magic(byte[] bytes) {
		try (InputStream in = FileMagic.prepareToCheckMagic(new ByteArrayInputStream(bytes))) {
			return FileMagic.valueOf(in);
		} catch (IOException e) {
			return FileMagic.UNKNOWN;
		}
	}

	/** An OLE2 file holding an encrypted OOXML package, rather than a Word 97-2003 document. */
	private static boolean encrypted(byte[] bytes) {
		try (POIFSFileSystem fs = new POIFSFileSystem(new ByteArrayInputStream(bytes))) {
			return fs.getRoot().hasEntry("EncryptedPackage")
					|| fs.getRoot().hasEntry("EncryptionInfo");
		} catch (IOException | RuntimeException e) {
			return false;
		}
	}
}
