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

import jakarta.xml.bind.annotation.XmlAccessType;
import jakarta.xml.bind.annotation.XmlAccessorType;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlRootElement;
import java.util.ArrayList;
import java.util.List;

/**
 * #582: a {@code <solutionElement>} as the file has it, with its children nested, so the tree is
 * read as one value.
 */
@XmlRootElement(name = "solutionElement", namespace = "http://www.rreganjr.com/requel")
@XmlAccessorType(XmlAccessType.FIELD)
public class SolutionElementImportXml extends ReviewableImportXml {

    private static final String NS = "http://www.rreganjr.com/requel";

    @XmlAttribute(name = "id")
    private String id;

    @XmlAttribute(name = "createdBy")
    private String createdBy;

    @XmlAttribute(name = "kind")
    private String kind;

    @XmlAttribute(name = "external")
    private Boolean external;

    @XmlElement(name = "name", namespace = NS)
    private String name;

    @XmlElement(name = "text", namespace = NS)
    private String text;

    @XmlElement(name = "technology", namespace = NS)
    private String technology;

    @XmlElementWrapper(name = "annotations", namespace = NS)
    @XmlElement(name = "annotationRef", namespace = NS)
    private List<String> annotationRefs = new ArrayList<>();

    @XmlElementWrapper(name = "glossaryTerms", namespace = NS)
    @XmlElement(name = "glossaryTermRef", namespace = NS)
    private List<String> glossaryTermRefs = new ArrayList<>();

    @XmlElement(name = "solutionElement", namespace = NS)
    private List<SolutionElementImportXml> children = new ArrayList<>();

    public SolutionElementImportXml() {
    }

    /** For tests. */
    public SolutionElementImportXml(String id, String kind, String name) {
        this.id = id;
        this.kind = kind;
        this.name = name;
    }

    public String getId() {
        return id;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public String getKind() {
        return kind;
    }

    public boolean isExternal() {
        return Boolean.TRUE.equals(external);
    }

    public String getName() {
        return name;
    }

    public String getText() {
        return text;
    }

    public String getTechnology() {
        return technology;
    }

    public List<String> getAnnotationRefs() {
        return annotationRefs;
    }

    public List<String> getGlossaryTermRefs() {
        return glossaryTermRefs;
    }

    public List<SolutionElementImportXml> getChildren() {
        return children;
    }
}
