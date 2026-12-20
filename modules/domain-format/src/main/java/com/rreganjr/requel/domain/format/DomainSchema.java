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
package com.rreganjr.requel.domain.format;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.Reader;
import java.util.ArrayList;
import java.util.List;

import javax.xml.XMLConstants;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import javax.xml.validation.Validator;

import org.w3c.dom.ls.LSInput;
import org.xml.sax.ErrorHandler;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;

/**
 * {@code domain.xsd} (#514), from the classpath copy of {@code doc/samples}. Validation collects
 * every error rather than stopping at the first, so a refused file reports all of them. Used
 * through {@link DomainFileChecker}, which adds the checks the schema can't make (#517).
 */
final class DomainSchema {

	static final String LOCATION = "schema/domain.xsd";

	private static volatile Schema schema;

	private DomainSchema() {
	}

	/**
	 * @return the problems, each with its line, or an empty list for a valid file
	 */
	static List<DomainProblem> validate(byte[] xml) {
		List<DomainProblem> problems = new ArrayList<>();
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
				problems.add(new DomainProblem(0, e.getMessage()));
			}
		} catch (IOException e) {
			problems.add(new DomainProblem(0, "the file could not be read: " + e.getMessage()));
		}
		return problems;
	}

	private static DomainProblem describe(SAXParseException e) {
		return new DomainProblem(Math.max(e.getLineNumber(), 0), e.getMessage());
	}

	private static Schema schema() {
		Schema loaded = schema;
		if (loaded == null) {
			synchronized (DomainSchema.class) {
				loaded = schema;
				if (loaded == null) {
					try {
						SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
						// Nothing is fetched by URL. Inside the app's jar domain.xsd has a
						// jar:nested: URL, which no accessExternalSchema setting reliably allows,
						// so both schemas are read from the classpath here and the include of
						// project.xsd is resolved to the classpath copy beside it.
						factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
						factory.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
						factory.setResourceResolver(DomainSchema::resolve);
						loaded = factory.newSchema(new StreamSource(open(LOCATION), LOCATION));
					} catch (SAXException | IOException e) {
						throw new IllegalStateException("domain.xsd could not be loaded", e);
					}
					schema = loaded;
				}
			}
		}
		return loaded;
	}

	/** An include or import, from the classpath folder domain.xsd is in; nothing else. */
	private static LSInput resolve(String type, String namespace, String publicId, String systemId,
			String baseUri) {
		if (systemId == null) {
			return null;
		}
		String name = systemId.substring(systemId.lastIndexOf('/') + 1);
		String location = "schema/" + name;
		try {
			return new ClasspathInput(publicId, location, open(location));
		} catch (IOException e) {
			throw new IllegalStateException(location + " is not on the classpath", e);
		}
	}

	private static InputStream open(String location) throws IOException {
		InputStream in = DomainSchema.class.getClassLoader().getResourceAsStream(location);
		if (in == null) {
			throw new IOException(location + " is not on the classpath");
		}
		return in;
	}

	/** An included schema's bytes, for the resource resolver. */
	private record ClasspathInput(String publicId, String systemId, InputStream bytes)
			implements LSInput {

		@Override
		public Reader getCharacterStream() {
			return null;
		}

		@Override
		public void setCharacterStream(Reader characterStream) {
		}

		@Override
		public InputStream getByteStream() {
			return bytes;
		}

		@Override
		public void setByteStream(InputStream byteStream) {
		}

		@Override
		public String getStringData() {
			return null;
		}

		@Override
		public void setStringData(String stringData) {
		}

		@Override
		public String getSystemId() {
			return systemId;
		}

		@Override
		public void setSystemId(String systemId) {
		}

		@Override
		public String getPublicId() {
			return publicId;
		}

		@Override
		public void setPublicId(String publicId) {
		}

		@Override
		public String getBaseURI() {
			return null;
		}

		@Override
		public void setBaseURI(String baseURI) {
		}

		@Override
		public String getEncoding() {
			return null;
		}

		@Override
		public void setEncoding(String encoding) {
		}

		@Override
		public boolean getCertifiedText() {
			return false;
		}

		@Override
		public void setCertifiedText(boolean certifiedText) {
		}
	}
}
