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

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.impl.UserImpl;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;

/**
 * #646: a domain's draft: a domain file being edited. It names the domain by its key, since each
 * version is a new row in {@code pods}.
 */
@Entity
@Table(name = "domain_drafts",
		uniqueConstraints = @UniqueConstraint(name = "uq_domain_drafts_key", columnNames = "domain_key"))
public class DomainDraftImpl implements Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private String domainKey;
	private int baseVersion;
	private int revision;
	private String content;
	private Date updatedAt;
	private User updatedBy;

	public DomainDraftImpl(String domainKey, int baseVersion) {
		this.domainKey = domainKey;
		this.baseVersion = baseVersion;
	}

	protected DomainDraftImpl() {
		// for hibernate
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	public Long getId() {
		return id;
	}

	protected void setId(Long id) {
		this.id = id;
	}

	@Column(name = "domain_key", length = DomainImpl.KEY_MAX, nullable = false)
	public String getDomainKey() {
		return domainKey;
	}

	protected void setDomainKey(String domainKey) {
		this.domainKey = domainKey;
	}

	@Column(name = "base_version", nullable = false)
	public int getBaseVersion() {
		return baseVersion;
	}

	public void setBaseVersion(int baseVersion) {
		this.baseVersion = baseVersion;
	}

	@Version
	@Column(name = "revision", nullable = false)
	public int getRevision() {
		return revision;
	}

	protected void setRevision(int revision) {
		this.revision = revision;
	}

	@Lob
	@Column(name = "content", nullable = false, length = Integer.MAX_VALUE)
	public String getContent() {
		return content;
	}

	protected void setContent(String content) {
		this.content = content;
	}

	@Temporal(TemporalType.TIMESTAMP)
	@Column(name = "updated_at", nullable = false)
	public Date getUpdatedAt() {
		return updatedAt;
	}

	protected void setUpdatedAt(Date updatedAt) {
		this.updatedAt = updatedAt;
	}

	@ManyToOne(targetEntity = UserImpl.class, fetch = FetchType.LAZY)
	@JoinColumn(name = "updated_by_id")
	public User getUpdatedBy() {
		return updatedBy;
	}

	protected void setUpdatedBy(User updatedBy) {
		this.updatedBy = updatedBy;
	}

	/** Saves the file. The time makes each save a new revision, also one that changes nothing else. */
	public void write(String content, User by) {
		this.content = content;
		this.updatedAt = new Date();
		this.updatedBy = by;
	}
}
