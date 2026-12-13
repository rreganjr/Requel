/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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

package com.rreganjr.requel.project.report;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;

import javax.xml.XMLConstants;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.stream.StreamResult;
import javax.xml.transform.stream.StreamSource;

import com.rreganjr.requel.project.impl.BuiltinReportGenerators;

/** Issue #588: a bundled generator run the way GenerateReportCommandImpl runs it (the JDK's XSLTC). */
final class XsltTestSupport {

	static final String PROJECT_VERSION = "abc123def456";

	private XsltTestSupport() {
	}

	static Transformer transformer(BuiltinReportGenerators.Builtin generator) throws Exception {
		TransformerFactory factory = TransformerFactory.newDefaultInstance();
		factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
		return factory.newTransformer(new StreamSource(new StringReader(generator.text())));
	}

	static String render(BuiltinReportGenerators.Builtin generator, String xml) throws Exception {
		Transformer transformer = transformer(generator);
		transformer.setParameter("projectVersion", PROJECT_VERSION);
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		transformer.transform(new StreamSource(new StringReader(xml)), new StreamResult(out));
		return out.toString(StandardCharsets.UTF_8);
	}

	static String resource(String path) throws IOException {
		try (InputStream in = XsltTestSupport.class.getClassLoader().getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException(path + " is not on the test classpath");
			}
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}
}
