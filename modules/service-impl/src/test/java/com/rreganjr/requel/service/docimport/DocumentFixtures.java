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

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigInteger;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.poi.poifs.filesystem.POIFSFileSystem;
import org.apache.poi.xwpf.usermodel.XWPFAbstractNum;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFNumbering;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTAbstractNum;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTLvl;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.STNumberFormat;

/** #563: Word and PDF documents built in code, so no binary fixtures are checked in. */
final class DocumentFixtures {

	private DocumentFixtures() {
	}

	/**
	 * A .docx: a title, a heading, a paragraph, a bulleted list with a nested item, a numbered
	 * list, a second-level heading and a table with a {@code |} in a cell, plus a header line that
	 * is not part of the body.
	 */
	static byte[] libraryDocx() throws IOException {
		try (XWPFDocument doc = new XWPFDocument()) {
			doc.createHeader(org.apache.poi.wp.usermodel.HeaderFooterType.DEFAULT).createParagraph()
					.createRun().setText("Acme confidential");
			style(doc.createParagraph(), "Title", "Tool library");
			style(doc.createParagraph(), "Heading1", "Goals");
			doc.createParagraph().createRun().setText("Members borrow tools and bring them back"
					+ " on time.");
			BigInteger bullets = list(doc, STNumberFormat.BULLET);
			item(doc, bullets, 0, "Borrow a tool");
			item(doc, bullets, 1, "Reserve it first");
			BigInteger numbers = list(doc, STNumberFormat.DECIMAL);
			item(doc, numbers, 0, "Check the tool out");
			style(doc.createParagraph(), "Heading2", "Glossary");
			XWPFTable table = doc.createTable(3, 2);
			table.getRow(0).getCell(0).setText("Term");
			table.getRow(0).getCell(1).setText("Meaning");
			table.getRow(1).getCell(0).setText("Loan");
			table.getRow(1).getCell(1).setText("A tool out with a member");
			table.getRow(2).getCell(0).setText("Late fee");
			table.getRow(2).getCell(1).setText("Charged per day | capped");
			return bytes(doc);
		}
	}

	private static void style(XWPFParagraph paragraph, String style, String text) {
		paragraph.setStyle(style);
		paragraph.createRun().setText(text);
	}

	private static BigInteger list(XWPFDocument doc, STNumberFormat.Enum format) {
		XWPFNumbering numbering = doc.createNumbering();
		CTAbstractNum abstractNum = CTAbstractNum.Factory.newInstance();
		BigInteger id = BigInteger.valueOf(numbering.getAbstractNums().size() + 1L);
		abstractNum.setAbstractNumId(id);
		for (int level = 0; level < 2; level++) {
			CTLvl lvl = abstractNum.addNewLvl();
			lvl.setIlvl(BigInteger.valueOf(level));
			lvl.addNewNumFmt().setVal(format);
		}
		BigInteger abstractId = numbering.addAbstractNum(new XWPFAbstractNum(abstractNum, numbering));
		return numbering.addNum(abstractId);
	}

	private static void item(XWPFDocument doc, BigInteger numId, int level, String text) {
		XWPFParagraph paragraph = doc.createParagraph();
		paragraph.setNumID(numId);
		paragraph.setNumILvl(BigInteger.valueOf(level));
		paragraph.createRun().setText(text);
	}

	private static byte[] bytes(XWPFDocument doc) throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		doc.write(out);
		return out.toByteArray();
	}

	/** A valid .docx with an extra entry that inflates over 100 times: a zip bomb. */
	static byte[] zipBombDocx() throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(libraryDocx()));
				ZipOutputStream zip = new ZipOutputStream(out)) {
			for (ZipEntry entry = in.getNextEntry(); entry != null; entry = in.getNextEntry()) {
				zip.putNextEntry(new ZipEntry(entry.getName()));
				in.transferTo(zip);
				zip.closeEntry();
			}
			zip.putNextEntry(new ZipEntry("word/media/bomb.bin"));
			byte[] zeros = new byte[1024 * 1024];
			for (int i = 0; i < 20; i++) {
				zip.write(zeros);
			}
			zip.closeEntry();
		}
		return out.toByteArray();
	}

	/** An OLE2 file with the named entry: EncryptedPackage (encrypted .docx), WordDocument (.doc). */
	static byte[] ole2(String entry) throws IOException {
		try (POIFSFileSystem fs = new POIFSFileSystem()) {
			fs.createDocument(new ByteArrayInputStream(new byte[64]), entry);
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			fs.writeFilesystem(out);
			return out.toByteArray();
		}
	}

	/**
	 * A PDF of {@code bodies.size()} pages, each with a running header, its body lines and a
	 * "Page n of N" footer.
	 */
	static byte[] pdf(List<List<String>> bodies) throws IOException {
		try (PDDocument doc = new PDDocument()) {
			PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
			for (int p = 0; p < bodies.size(); p++) {
				PDPage page = new PDPage();
				doc.addPage(page);
				try (PDPageContentStream content = new PDPageContentStream(doc, page)) {
					line(content, font, 750, "Acme Tool Library Specification");
					float y = 700;
					for (String body : bodies.get(p)) {
						line(content, font, y, body);
						y -= 20;
					}
					line(content, font, 40, "Page " + (p + 1) + " of " + bodies.size());
				}
			}
			return bytes(doc);
		}
	}

	private static void line(PDPageContentStream content, PDType1Font font, float y, String text)
			throws IOException {
		content.beginText();
		content.setFont(font, 11);
		content.newLineAtOffset(72, y);
		content.showText(text);
		content.endText();
	}

	/** A two-page PDF of images only, as a scanner makes. */
	static byte[] scannedPdf() throws IOException {
		try (PDDocument doc = new PDDocument()) {
			PDImageXObject image = LosslessFactory.createFromImage(doc,
					new BufferedImage(200, 100, BufferedImage.TYPE_INT_RGB));
			for (int p = 0; p < 2; p++) {
				PDPage page = new PDPage();
				doc.addPage(page);
				try (PDPageContentStream content = new PDPageContentStream(doc, page)) {
					content.drawImage(image, 72, 400);
				}
			}
			return bytes(doc);
		}
	}

	/** A one-page PDF protected with {@code userPassword} (empty: anyone may open it). */
	static byte[] protectedPdf(String userPassword) throws IOException {
		try (PDDocument doc = new PDDocument()) {
			PDPage page = new PDPage();
			doc.addPage(page);
			try (PDPageContentStream content = new PDPageContentStream(doc, page)) {
				line(content, new PDType1Font(Standard14Fonts.FontName.HELVETICA), 700,
						"Members borrow tools and bring them back on time.");
			}
			AccessPermission permissions = new AccessPermission();
			permissions.setCanExtractContent(false);
			permissions.setCanPrint(false);
			StandardProtectionPolicy policy = new StandardProtectionPolicy("owner-secret",
					userPassword, permissions);
			policy.setEncryptionKeyLength(128);
			doc.protect(policy);
			return bytes(doc);
		}
	}

	private static byte[] bytes(PDDocument doc) throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		doc.save(out);
		return out.toByteArray();
	}
}
