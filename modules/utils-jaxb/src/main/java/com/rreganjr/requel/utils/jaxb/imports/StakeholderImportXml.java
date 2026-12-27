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

@XmlRootElement(name = "user-stakeholder", namespace = "http://www.rreganjr.com/requel")
@XmlAccessorType(XmlAccessType.FIELD)
public class StakeholderImportXml {

    @XmlAttribute(name = "id")
    private String id;

    @XmlAttribute(name = "createdBy")
    private String createdBy;

    /** #648: the entity's key; absent in exports from before 2.3. */
    @XmlAttribute(name = "key")
    private String entityKey;

    @XmlElement(name = "user", namespace = "http://www.rreganjr.com/requel")
    private UserImportXml user;

    /** #610: the stakeholder's goals, which the import used to drop. */
    @XmlElementWrapper(name = "goals", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "goalRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> goalRefs = new ArrayList<>();

    @XmlElementWrapper(name = "annotations", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "annotationRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> annotationRefs = new ArrayList<>();

    /** #688: the glossary terms the item is linked to, which the import used to drop. */
    @XmlElementWrapper(name = "glossaryTerms", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "glossaryTermRef", namespace = "http://www.rreganjr.com/requel")
    private List<String> glossaryTermRefs = new ArrayList<>();

    /** #398: the stakeholder's project permissions, which the import used to drop. */
    @XmlElementWrapper(name = "projectPermissions", namespace = "http://www.rreganjr.com/requel")
    @XmlElement(name = "projectPermission", namespace = "http://www.rreganjr.com/requel")
    private List<PermissionXml> permissions = new ArrayList<>();

    public String getId() { return id; }
    public String getCreatedBy() { return createdBy; }
    public String getEntityKey() { return entityKey; }
    public UserImportXml getUser() { return user; }
    public List<String> getGoalRefs() { return goalRefs; }
    public List<String> getAnnotationRefs() { return annotationRefs; }
    public List<String> getGlossaryTermRefs() { return glossaryTermRefs; }
    public List<PermissionXml> getPermissions() { return permissions; }

    /** {@code <projectPermission entityType="com.….Goal" permissionType="Edit"/>}. */
    @XmlAccessorType(XmlAccessType.FIELD)
    public static class PermissionXml {

        @XmlAttribute(name = "entityType")
        private String entityType;

        @XmlAttribute(name = "permissionType")
        private String permissionType;

        public String getEntityType() { return entityType; }
        public String getPermissionType() { return permissionType; }
    }
}
