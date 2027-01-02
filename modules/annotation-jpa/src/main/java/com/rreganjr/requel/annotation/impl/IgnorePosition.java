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
package com.rreganjr.requel.annotation.impl;

import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlType;

import com.rreganjr.platform.identity.User;

/**
 * Issue #320: the "Ignore this word." / "Ignore this phrase." / "Ignore this sentence." position an
 * assistant offers on a finding. Accepting it resolves the issue like any plain position, and
 * {@code FindingResolutionTrackingCommandHandler} records an ignored finding for each assistant
 * finding behind the issue, so the finding stays ignored for that entity and property even if the
 * resolved issue is deleted later.
 * <p>
 * It is a marker: it carries nothing about what was ignored. Positions are shared by text across
 * every issue in a project (#284), so one ignore position answers many issues, and the ignore is
 * derived from the issue being resolved, never from the position.
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.annotation.impl.IgnorePosition")
@XmlRootElement(name = "ignorePosition", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "ignorePosition", namespace = "http://www.rreganjr.com/requel")
public class IgnorePosition extends PositionImpl {
	static final long serialVersionUID = 0L;

	public IgnorePosition(String text, User createdBy) {
		super(IgnorePosition.class.getName(), text, createdBy);
	}

	protected IgnorePosition() {
		super();
		// for hibernate
	}
}
