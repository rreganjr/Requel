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

import com.rreganjr.requel.imports.project.ReviewImportState;

import jakarta.xml.bind.annotation.XmlAccessType;
import jakarta.xml.bind.annotation.XmlAccessorType;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlTransient;

/**
 * #501: the review attributes a goal, story, use case, scenario, actor or term element carries
 * when it isn't an unapproved draft. {@code @XmlTransient} folds them into each import type.
 * #542: the same elements (and steps) carry their key.
 */
@XmlTransient
@XmlAccessorType(XmlAccessType.FIELD)
public abstract class ReviewableImportXml {

    @XmlAttribute(name = "key")
    private String key;

    @XmlAttribute(name = "reviewStatus")
    private String reviewStatus;

    @XmlAttribute(name = "approvedBy")
    private String approvedBy;

    @XmlAttribute(name = "approvedAt")
    private String approvedAt;

    @XmlAttribute(name = "approvalFingerprint")
    private String approvalFingerprint;

    /** #542: the entity's key, or null in an older export. */
    public String getKey() {
        return key;
    }

    /** Null when the element carries none of them. */
    public ReviewImportState toReviewState() {
        return ReviewImportState.of(reviewStatus, approvedBy, approvedAt, approvalFingerprint);
    }
}
