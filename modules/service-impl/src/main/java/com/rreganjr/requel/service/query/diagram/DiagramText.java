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
package com.rreganjr.requel.service.query.diagram;

/**
 * #575: escaping text for each diagram language, so a label shows as written and never ends a
 * statement early. Checked against PlantUML 1.2026 and Mermaid 11.
 */
final class DiagramText {

	private DiagramText() {
	}

	/** Line breaks as one form, so each language can write its own. */
	private static String lines(String text) {
		return text == null ? "" : text.replace("\r\n", "\n").replace('\r', '\n').strip();
	}

	/**
	 * PlantUML label text. Quotes and backslashes go as Unicode escapes (a quote ends a quoted
	 * name; a backslash starts an escape); creole markup ({@code <b>}, {@code **}, {@code //},
	 * {@code --}, {@code __}) is escaped with {@code ~} so it shows as typed; a line break is
	 * {@code \n}.
	 */
	static String plantUml(String text) {
		return lines(text)
				.replace("<", "~<")
				.replace("**", "~*~*")
				.replace("//", "~/~/")
				.replace("--", "~-~-")
				.replace("__", "~_~_")
				.replace("\\", "<U+005C>")
				.replace("\"", "<U+0022>")
				.replace("\n", "\\n");
	}

	/** A PlantUML swimlane name: a label in which a bar would end the lane. */
	static String plantUmlLane(String text) {
		return plantUml(text).replace("|", "<U+007C>");
	}

	/**
	 * Mermaid label text, as HTML-style entity codes for the characters Mermaid reads as syntax:
	 * {@code #} (it starts the codes), quotes, semicolons (they end a sequence statement) and
	 * angle brackets; a line break is {@code <br/>}. One pass, so a code is never escaped again.
	 */
	static String mermaid(String text) {
		String s = lines(text);
		StringBuilder out = new StringBuilder(s.length() + 16);
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			switch (c) {
			case '#' -> out.append("#35;");
			case '"' -> out.append("#quot;");
			case ';' -> out.append("#59;");
			case '<' -> out.append("#lt;");
			case '>' -> out.append("#gt;");
			case '\n' -> out.append("<br/>");
			default -> out.append(c);
			}
		}
		return out.toString();
	}

	/** A Mermaid participant alias, where a colon would start the message. */
	static String mermaidAlias(String text) {
		return mermaid(text).replace(":", "#58;");
	}

	/** A YAML double-quoted string, for Mermaid's front-matter title. */
	static String yaml(String text) {
		return "\"" + lines(text).replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ")
				+ "\"";
	}
}
