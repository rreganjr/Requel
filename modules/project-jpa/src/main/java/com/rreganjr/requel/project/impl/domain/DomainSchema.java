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
package com.rreganjr.requel.project.impl.domain;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

import javax.xml.XMLConstants;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import javax.xml.validation.Validator;

import org.xml.sax.ErrorHandler;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;

/**
 * {@code domain.xsd} (#514), from the classpath copy of {@code doc/samples}. Validation collects
 * every error rather than stopping at the first, so a refused file reports all of them.
 */
final class DomainSchema {

	static final String LOCATION = "schema/domain.xsd";

	private static volatile Schema schema;

	private DomainSchema() {
	}

	/**
	 * @return the problems, each with its line, or an empty list for a valid file
	 */
	static List<String> validate(byte[] xml) {
		List<String> problems = new ArrayList<>();
		Validator validator = schema().newValidator();
		try {
			validator.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
			validator.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
			validator.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
		} catch (SAXException e) {
			// a validator without these features still validates; the stream reader refuses doctypes
		}
		validator.setErrorHandler(new ErrorHandler() {
			@Override
			public void warning(SAXParseException e) {
			}

			@Override
			public void error(SAXParseException e) {
				problems.add(describe(e));
			}

			@Override
			public void fatalError(SAXParseException e) throws SAXException {
				problems.add(describe(e));
				throw e;
			}
		});
		try {
			validator.validate(new StreamSource(new ByteArrayInputStream(xml)));
		} catch (SAXException e) {
			if (problems.isEmpty()) {
				problems.add(e.getMessage());
			}
		} catch (IOException e) {
			problems.add("the file could not be read: " + e.getMessage());
		}
		return problems;
	}

	private static String describe(SAXParseException e) {
		return "line " + e.getLineNumber() + ": " + e.getMessage();
	}

	private static Schema schema() {
		Schema loaded = schema;
		if (loaded == null) {
			synchronized (DomainSchema.class) {
				loaded = schema;
				if (loaded == null) {
					URL url = DomainSchema.class.getClassLoader().getResource(LOCATION);
					if (url == null) {
						throw new IllegalStateException(LOCATION + " is not on the classpath");
					}
					try {
						SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
						// domain.xsd includes project.xsd beside it; nothing outside the jar.
						factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
						factory.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "file,jar");
						loaded = factory.newSchema(url);
					} catch (SAXException e) {
						throw new IllegalStateException("domain.xsd could not be loaded", e);
					}
					schema = loaded;
				}
			}
		}
		return loaded;
	}
}
