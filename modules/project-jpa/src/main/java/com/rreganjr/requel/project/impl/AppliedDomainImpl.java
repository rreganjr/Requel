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

import java.io.Serializable;
import java.util.Date;
import java.util.Objects;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.impl.UserImpl;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;

/**
 * #516: a row of {@code project_domains}, a domain added to a project. Keyed by the domain's key
 * (one row per domain), so a later version moves the row's version rather than adding a row.
 */
@Embeddable
public class AppliedDomainImpl implements Serializable {
	static final long serialVersionUID = 0L;

	private String domainKey;
	private String domainName;
	private int domainVersion;
	private Date appliedAt;
	private User appliedBy;

	public AppliedDomainImpl(String domainKey, String domainName, int domainVersion, Date appliedAt,
			User appliedBy) {
		this.domainKey = domainKey;
		this.domainName = domainName;
		this.domainVersion = domainVersion;
		this.appliedAt = appliedAt;
		this.appliedBy = appliedBy;
	}

	protected AppliedDomainImpl() {
		// for hibernate
	}

	@Column(name = "domain_key", length = DomainImpl.KEY_MAX, nullable = false)
	public String getDomainKey() {
		return domainKey;
	}

	protected void setDomainKey(String domainKey) {
		this.domainKey = domainKey;
	}

	@Column(name = "domain_name", nullable = false)
	public String getDomainName() {
		return domainName;
	}

	public void setDomainName(String domainName) {
		this.domainName = domainName;
	}

	@Column(name = "domain_version", nullable = false)
	public int getDomainVersion() {
		return domainVersion;
	}

	public void setDomainVersion(int domainVersion) {
		this.domainVersion = domainVersion;
	}

	@Temporal(TemporalType.TIMESTAMP)
	@Column(name = "applied_at")
	public Date getAppliedAt() {
		return appliedAt;
	}

	public void setAppliedAt(Date appliedAt) {
		this.appliedAt = appliedAt;
	}

	// #323: no cascade up to the user.
	@ManyToOne(targetEntity = UserImpl.class, optional = true)
	@JoinColumn(name = "applied_by_id", nullable = true)
	public User getAppliedBy() {
		return appliedBy;
	}

	public void setAppliedBy(User appliedBy) {
		this.appliedBy = appliedBy;
	}

	@Override
	public boolean equals(Object o) {
		return o instanceof AppliedDomainImpl other && Objects.equals(domainKey, other.domainKey);
	}

	@Override
	public int hashCode() {
		return Objects.hashCode(domainKey);
	}
}
