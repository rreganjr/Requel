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
package com.rreganjr.requel.project.impl;

import jakarta.xml.bind.annotation.XmlAttribute;

/**
 * #516: export carrier for a domain added to the project, filled by {@code ExportProjectCommandImpl}
 * the same way the ignored findings are.
 */
public class AppliedDomainXml {

	private String key;
	private String name;
	private int version;
	private String appliedAt;
	private String appliedBy;

	public AppliedDomainXml() {
		// for JAXB
	}

	public AppliedDomainXml(String key, String name, int version, String appliedAt, String appliedBy) {
		this.key = key;
		this.name = name;
		this.version = version;
		this.appliedAt = appliedAt;
		this.appliedBy = appliedBy;
	}

	@XmlAttribute(name = "key", required = true)
	public String getKey() {
		return key;
	}

	@XmlAttribute(name = "name", required = true)
	public String getName() {
		return name;
	}

	@XmlAttribute(name = "version", required = true)
	public int getVersion() {
		return version;
	}

	@XmlAttribute(name = "appliedAt")
	public String getAppliedAt() {
		return appliedAt;
	}

	@XmlAttribute(name = "appliedBy")
	public String getAppliedBy() {
		return appliedBy;
	}
}
