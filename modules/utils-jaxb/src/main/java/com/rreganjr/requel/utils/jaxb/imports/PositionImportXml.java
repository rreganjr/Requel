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

@XmlRootElement(name = "position", namespace = "http://www.rreganjr.com/requel")
@XmlAccessorType(XmlAccessType.FIELD)
public class PositionImportXml {

    @XmlAttribute(name = "id")
    private String id;

    @XmlAttribute(name = "createdBy")
    private String createdBy;

    @XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
    private String text;

    @XmlAttribute(name = "proposedWord")
    private String proposedWord;

    /** #459: rewriteNamePosition. */
    @XmlAttribute(name = "proposedName")
    private String proposedName;

    @XmlAttribute(name = "expectedName")
    private String expectedName;

    /** #472: mergeStepsPosition. */
    @XmlAttribute(name = "expectedSecondName")
    private String expectedSecondName;

    /** #613: mergeAllStepsPosition's merges, in order. */
    @XmlElement(name = "merge", namespace = "http://www.rreganjr.com/requel")
    private List<MergeImportXml> merges = new ArrayList<>();

    /** #468: setStepActorPosition and addActorToUseCasePosition. */
    @XmlAttribute(name = "actorRole")
    private String actorRole;

    @XmlAttribute(name = "actorName")
    private String actorName;

    @XmlAttribute(name = "useCaseName")
    private String useCaseName;

    /** #515: applyDomainOptionPosition. */
    @XmlAttribute(name = "domainKey")
    private String domainKey;

    @XmlAttribute(name = "domainVersion")
    private Integer domainVersion;

    @XmlAttribute(name = "optionRef")
    private String optionRef;

    /** #581: useDomainStepsPosition's domain scenario. */
    @XmlAttribute(name = "domainScenarioName")
    private String domainScenarioName;

    /** #647: answerDomainQuestionPosition. */
    @XmlAttribute(name = "questionRef")
    private String questionRef;

    @XmlAttribute(name = "fills")
    private String fills;

    @XmlAttribute(name = "itemKey")
    private String itemKey;

    @XmlElementWrapper(name = "arguments", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "argument", namespace = "http://www.rreganjr.com/requel")
    private List<ArgumentImportXml> arguments = new ArrayList<>();

    public String getId() { return id; }
    public String getCreatedBy() { return createdBy; }
    public String getText() { return text; }
    public String getProposedWord() { return proposedWord; }
    public String getProposedName() { return proposedName; }
    public String getExpectedName() { return expectedName; }
    public String getExpectedSecondName() { return expectedSecondName; }
    public List<MergeImportXml> getMerges() { return merges; }
    public String getDomainKey() { return domainKey; }
    public Integer getDomainVersion() { return domainVersion; }
    public String getOptionRef() { return optionRef; }
    public String getDomainScenarioName() { return domainScenarioName; }
    public String getQuestionRef() { return questionRef; }
    public String getFills() { return fills; }
    public String getItemKey() { return itemKey; }
    public String getActorRole() { return actorRole; }
    public String getActorName() { return actorName; }
    public String getUseCaseName() { return useCaseName; }
    public List<ArgumentImportXml> getArguments() { return arguments; }

    @XmlAccessorType(XmlAccessType.FIELD)
    public static class MergeImportXml {
        @XmlAttribute(name = "proposedName")
        private String proposedName;
        @XmlAttribute(name = "expectedName")
        private String expectedName;
        @XmlAttribute(name = "expectedSecondName")
        private String expectedSecondName;
        public String getProposedName() { return proposedName; }
        public String getExpectedName() { return expectedName; }
        public String getExpectedSecondName() { return expectedSecondName; }
    }

    @XmlAccessorType(XmlAccessType.FIELD)
    public static class ArgumentImportXml {
        @XmlAttribute(name = "id")
        private String id;
        @XmlAttribute(name = "createdBy")
        private String createdBy;
        @XmlAttribute(name = "supportLevel")
        private String supportLevel;
        @XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
        private String text;
        public String getId() { return id; }
        public String getCreatedBy() { return createdBy; }
        public String getSupportLevel() { return supportLevel; }
        public String getText() { return text; }
    }
}
