/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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

@XmlRootElement(name = "usecase", namespace = "http://www.rreganjr.com/requel")
@XmlAccessorType(XmlAccessType.FIELD)
public class UseCaseImportXml extends ReviewableImportXml {

    @XmlAttribute(name = "id")
    private String id;

    @XmlAttribute(name = "createdBy")
    private String createdBy;

    @XmlElement(name = "name", namespace = "http://www.rreganjr.com/requel")
    private String name;

    @XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
    private String text;

    @XmlElement(name = "primaryActorRef", namespace = "http://www.rreganjr.com/requel")
    private String primaryActorRef;

    @XmlElement(name = "scenarioRef", namespace = "http://www.rreganjr.com/requel")
    private String scenarioRef;

    /** Issue #275: the use case's additional scenarios. */
    @XmlElementWrapper(name = "additionalScenarios", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "scenarioRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> additionalScenarioRefs = new ArrayList<>();

    @XmlElementWrapper(name = "stories", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "storyRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> storyRefs = new ArrayList<>();

    @XmlElementWrapper(name = "goals", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "goalRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> goalRefs = new ArrayList<>();

    @XmlElementWrapper(name = "actors", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "actorRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> actorRefs = new ArrayList<>();

    @XmlElementWrapper(name = "annotations", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "annotationRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> annotationRefs = new ArrayList<>();

    /** #688: the glossary terms the item is linked to, which the import used to drop. */
    @XmlElementWrapper(name = "glossaryTerms", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "glossaryTermRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> glossaryTermRefs = new ArrayList<>();

    public String getId() { return id; }
    public String getCreatedBy() { return createdBy; }
    public String getName() { return name; }
    public String getText() { return text; }
    public String getPrimaryActorRef() { return primaryActorRef; }
    public String getScenarioRef() { return scenarioRef; }
    public List<String> getStoryRefs() { return storyRefs; }
    public List<String> getAdditionalScenarioRefs() { return additionalScenarioRefs; }
    public List<String> getGoalRefs() { return goalRefs; }
    public List<String> getActorRefs() { return actorRefs; }
    public List<String> getAnnotationRefs() { return annotationRefs; }
    public List<String> getGlossaryTermRefs() { return glossaryTermRefs; }
}
