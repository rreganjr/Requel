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

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

/**
 * #517: what is published about the format stays the same as what is checked. The website's
 * domain.xsd is the schema the checker uses, and the guide's example is the sample file the tests
 * check and load.
 */
class PublishedDomainFormatTest {

	@Test
	void thePublishedSchemaIsTheCheckedOne() throws IOException {
		// If this fails, copy doc/samples/domain.xsd over website/integration/2.1/domain.xsd.
		assertThat(read("website/integration/2.1/domain.xsd"))
				.as("website/integration/2.1/domain.xsd has drifted from doc/samples/domain.xsd")
				.isEqualTo(read("schema/domain.xsd"));
	}

	@Test
	void theGuidesExampleIsTheSampleFile() throws IOException {
		// If this fails, paste doc/samples/web-shop-domain.xml into the guide's example block.
		String guide = new String(read("doc/guides/DOMAINS.md"), StandardCharsets.UTF_8);
		String sample = new String(read("doc/samples/web-shop-domain.xml"), StandardCharsets.UTF_8);
		String start = "<!-- example: doc/samples/web-shop-domain.xml -->\n```xml\n";
		int from = guide.indexOf(start);
		assertThat(from).as("the guide's example block").isNotNegative();
		int to = guide.indexOf("```\n", from + start.length());
		assertThat(guide.substring(from + start.length(), to)).isEqualTo(sample);
	}

	private static byte[] read(String resource) throws IOException {
		try (InputStream in = PublishedDomainFormatTest.class.getClassLoader().getResourceAsStream(resource)) {
			if (in == null) {
				throw new IOException(resource + " is not on the test classpath; check domain-format's pom");
			}
			return in.readAllBytes();
		}
	}
}
