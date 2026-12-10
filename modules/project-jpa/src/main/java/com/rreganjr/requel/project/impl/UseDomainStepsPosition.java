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

import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlType;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.impl.PositionImpl;

/**
 * #581: an answer to "the domain has different steps for this scenario", raised on a project
 * scenario whose steps differ from those of the domain scenario of its name. Resolving the issue
 * with it gives the scenario the domain scenario's steps, with their roles. It names the domain by
 * its key and the version that differed, and the domain scenario by its name.
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.project.impl.UseDomainStepsPosition")
@XmlRootElement(name = "useDomainStepsPosition", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "useDomainStepsPosition", namespace = "http://www.rreganjr.com/requel")
public class UseDomainStepsPosition extends PositionImpl {
	static final long serialVersionUID = 0L;

	private String domainKey;
	private Integer domainVersion;
	private String domainScenarioName;

	public UseDomainStepsPosition(String text, User createdBy, String domainKey,
			Integer domainVersion, String domainScenarioName) {
		super(UseDomainStepsPosition.class.getName(), text, createdBy);
		setDomainKey(domainKey);
		setDomainVersion(domainVersion);
		setDomainScenarioName(domainScenarioName);
	}

	protected UseDomainStepsPosition() {
		super();
		// for hibernate
	}

	@Column(name = "domain_key", length = 100)
	@XmlAttribute(name = "domainKey")
	public String getDomainKey() {
		return domainKey;
	}

	public void setDomainKey(String domainKey) {
		this.domainKey = domainKey;
	}

	/** The version of the domain whose steps differed. */
	@Column(name = "domain_version")
	@XmlAttribute(name = "domainVersion")
	public Integer getDomainVersion() {
		return domainVersion;
	}

	public void setDomainVersion(Integer domainVersion) {
		this.domainVersion = domainVersion;
	}

	@Column(name = "domain_scenario_name", length = 255)
	@XmlAttribute(name = "domainScenarioName")
	public String getDomainScenarioName() {
		return domainScenarioName;
	}

	public void setDomainScenarioName(String domainScenarioName) {
		this.domainScenarioName = domainScenarioName;
	}
}
