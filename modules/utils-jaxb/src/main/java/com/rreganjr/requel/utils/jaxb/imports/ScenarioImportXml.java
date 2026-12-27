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

@XmlRootElement(name = "scenario", namespace = "http://www.rreganjr.com/requel")
@XmlAccessorType(XmlAccessType.FIELD)
public class ScenarioImportXml extends ReviewableImportXml {

    @XmlAttribute(name = "id")
    private String id;

    @XmlAttribute(name = "createdBy")
    private String createdBy;

    @XmlAttribute(name = "scenarioType")
    private String scenarioType;

    /** #468: PRIMARY_ACTOR, SYSTEM or NAMED; absent when the wording names the actor. */
    @XmlAttribute(name = "actorRole")
    private String actorRole;

    @XmlElement(name = "name", namespace = "http://www.rreganjr.com/requel")
    private String name;

    @XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
    private String text;

    /** #468: the actor a NAMED step names. */
    @XmlElement(name = "actorRef", namespace = "http://www.rreganjr.com/requel")
    private String actorRef;

    @XmlElementWrapper(name = "steps", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "stepRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> stepRefs = new ArrayList<>();

    @XmlElementWrapper(name = "annotations", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "annotationRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> annotationRefs = new ArrayList<>();

    /** #688: the glossary terms the item is linked to, which the import used to drop. */
    @XmlElementWrapper(name = "glossaryTerms", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "glossaryTermRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> glossaryTermRefs = new ArrayList<>();

    public String getId() { return id; }
    public String getCreatedBy() { return createdBy; }
    public String getScenarioType() { return scenarioType; }
    public String getActorRole() { return actorRole; }
    public String getActorRef() { return actorRef; }
    public String getName() { return name; }
    public String getText() { return text; }
    public List<String> getStepRefs() { return stepRefs; }
    public List<String> getAnnotationRefs() { return annotationRefs; }
    public List<String> getGlossaryTermRefs() { return glossaryTermRefs; }
}
