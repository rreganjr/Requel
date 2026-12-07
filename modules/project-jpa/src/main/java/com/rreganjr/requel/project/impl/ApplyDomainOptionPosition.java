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
 * #515: one answer to a domain question raised as an issue on a project. Resolving the issue with
 * it copies the option's bundle into the project and raises the option's follow-on questions. It
 * names the option by the domain's key, the version the question was raised from, and the option's
 * ref ({@link com.rreganjr.requel.project.DomainOption#getOptionRef()}), so it still finds the
 * option after a later version of the domain is loaded.
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.project.impl.ApplyDomainOptionPosition")
@XmlRootElement(name = "applyDomainOptionPosition", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "applyDomainOptionPosition", namespace = "http://www.rreganjr.com/requel")
public class ApplyDomainOptionPosition extends PositionImpl {
	static final long serialVersionUID = 0L;

	private String domainKey;
	private Integer domainVersion;
	private String optionRef;

	public ApplyDomainOptionPosition(String text, User createdBy, String domainKey,
			Integer domainVersion, String optionRef) {
		super(ApplyDomainOptionPosition.class.getName(), text, createdBy);
		setDomainKey(domainKey);
		setDomainVersion(domainVersion);
		setOptionRef(optionRef);
	}

	protected ApplyDomainOptionPosition() {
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

	/** The version of the domain the question was raised from. */
	@Column(name = "domain_version")
	@XmlAttribute(name = "domainVersion")
	public Integer getDomainVersion() {
		return domainVersion;
	}

	public void setDomainVersion(Integer domainVersion) {
		this.domainVersion = domainVersion;
	}

	@Column(name = "domain_option_ref", length = 100)
	@XmlAttribute(name = "optionRef")
	public String getOptionRef() {
		return optionRef;
	}

	public void setOptionRef(String optionRef) {
		this.optionRef = optionRef;
	}
}
