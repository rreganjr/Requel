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

import java.io.InputStream;
import java.io.StringReader;
import java.net.URI;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;

import org.w3c.dom.ls.DOMImplementationLS;
import org.w3c.dom.ls.LSInput;

/**
 * Issue #512: the ReqIF 1.2 schema, loaded offline from the copies under
 * {@code src/test/resources/reqif-schema/} (see its NOTICE.md). Each {@code schemaLocation} URL
 * resolves to the copy in the folder named for its host, so validation needs no network.
 */
public final class ReqifSchema {

	public static final String REQIF_XSD = "https://www.omg.org/spec/ReqIF/20110401/reqif.xsd";

	private static Schema schema;

	private ReqifSchema() {
	}

	/** Validate a ReqIF document; throws the validator's exception, naming the line, if invalid. */
	public static void validate(String reqif) throws Exception {
		get().newValidator().validate(new StreamSource(new StringReader(reqif)));
	}

	private static synchronized Schema get() throws Exception {
		if (schema == null) {
			SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
			DOMImplementationLS ls = (DOMImplementationLS) DocumentBuilderFactory.newInstance()
					.newDocumentBuilder().getDOMImplementation();
			factory.setResourceResolver((type, namespace, publicId, systemId, baseUri) -> {
				URI uri = baseUri == null ? URI.create(systemId) : URI.create(baseUri).resolve(systemId);
				LSInput input = ls.createLSInput();
				input.setByteStream(open(uri));
				input.setSystemId(uri.toString());
				return input;
			});
			StreamSource xsd = new StreamSource(open(URI.create(REQIF_XSD)));
			xsd.setSystemId(REQIF_XSD);
			schema = factory.newSchema(xsd);
		}
		return schema;
	}

	private static InputStream open(URI uri) {
		String path = "reqif-schema/" + uri.getHost() + uri.getPath();
		InputStream in = ReqifSchema.class.getClassLoader().getResourceAsStream(path);
		if (in == null) {
			throw new IllegalStateException(uri + " is not in src/test/resources/" + path
					+ "; see reqif-schema/NOTICE.md");
		}
		return in;
	}
}
