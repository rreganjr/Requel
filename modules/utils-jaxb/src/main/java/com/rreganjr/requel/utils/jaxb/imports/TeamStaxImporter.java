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
package com.rreganjr.requel.utils.jaxb.imports;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

import com.rreganjr.requel.imports.ImportException;

/**
 * #610: streams a project's {@code team} elements, which the import used to drop: each team's name
 * and the export ids of its members.
 */
public class TeamStaxImporter {

	private static final String NS = "http://www.rreganjr.com/requel";

	/** A team as the export wrote it. */
	public record TeamDraft(String name, List<String> memberExternalIds) {
	}

	public List<TeamDraft> readTeams(InputStream inputStream) {
		try {
			XMLStreamReader reader = SecureXml.createStreamReader(inputStream);
			List<TeamDraft> teams = new ArrayList<>();
			String name = null;
			List<String> members = null;
			while (reader.hasNext()) {
				int event = reader.next();
				if (event == XMLStreamConstants.START_ELEMENT && NS.equals(reader.getNamespaceURI())) {
					String element = reader.getLocalName();
					if ("team".equals(element)) {
						name = null;
						members = new ArrayList<>();
					} else if (members != null && "name".equals(element)) {
						name = reader.getElementText().trim();
					} else if (members != null && "stakeholderRef".equals(element)) {
						members.add(reader.getElementText().trim());
					}
				} else if (event == XMLStreamConstants.END_ELEMENT && members != null
						&& "team".equals(reader.getLocalName())
						&& NS.equals(reader.getNamespaceURI())) {
					if (name != null && !name.isEmpty()) {
						teams.add(new TeamDraft(name, List.copyOf(members)));
					}
					members = null;
				}
			}
			reader.close();
			return teams;
		} catch (XMLStreamException e) {
			throw new ImportException("Failed to stream teams from XML", e);
		}
	}
}
