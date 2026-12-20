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

import com.rreganjr.requel.imports.ImportException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import jakarta.xml.bind.JAXBContext;
import jakarta.xml.bind.JAXBException;
import jakarta.xml.bind.Unmarshaller;
import org.springframework.stereotype.Component;

/**
 * #582: the systems in a project file's {@code <solutionElements>}, each with its descendants
 * nested. A file from before 2.2 has none, and reads as an empty list.
 */
@Component
public class SolutionElementStaxImporter {

    private static final String NS = "http://www.rreganjr.com/requel";

    private final JAXBContext jaxbContext;

    public SolutionElementStaxImporter() {
        try {
            this.jaxbContext = JAXBContext.newInstance(SolutionElementImportXml.class);
        } catch (JAXBException e) {
            throw new ImportException("Unable to initialize JAXB context for solution elements", e);
        }
    }

    public List<SolutionElementImportXml> readSolutionElements(InputStream inputStream) {
        try {
            XMLStreamReader reader = SecureXml.createStreamReader(inputStream);
            Unmarshaller unmarshaller = jaxbContext.createUnmarshaller();
            List<SolutionElementImportXml> systems = new ArrayList<>();
            boolean inSection = false;
            while (reader.hasNext()) {
                int event = reader.getEventType();
                if (event == XMLStreamConstants.START_ELEMENT && NS.equals(reader.getNamespaceURI())) {
                    String local = reader.getLocalName();
                    if ("solutionElements".equals(local)) {
                        inSection = true;
                    } else if (inSection && "solutionElement".equals(local)) {
                        // unmarshal consumes the element and its nested children
                        systems.add(unmarshaller.unmarshal(reader, SolutionElementImportXml.class)
                                .getValue());
                        continue;
                    }
                } else if (event == XMLStreamConstants.END_ELEMENT && inSection
                        && "solutionElements".equals(reader.getLocalName())) {
                    inSection = false;
                }
                reader.next();
            }
            reader.close();
            return systems;
        } catch (XMLStreamException | JAXBException e) {
            throw new ImportException("Failed to stream solution elements from XML", e);
        }
    }
}
