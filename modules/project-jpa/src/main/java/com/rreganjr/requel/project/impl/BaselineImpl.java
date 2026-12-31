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

import java.util.Date;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Transient;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.user.impl.UserImpl;

/**
 * #500: a row of {@code project_baselines} (Flyway V47, V63). The project is referred to by id with no
 * foreign key, like {@code ignored_findings}; DeleteProject removes the rows explicitly. The
 * gzipped export is in {@link BaselineContentImpl}, so listing never reads it.
 */
@Entity
@Table(name = "project_baselines",
		indexes = @Index(name = "idx_project_baselines_project", columnList = "project_id, date_created"))
public class BaselineImpl implements Baseline {

	private Long id;
	private Long projectId;
	private String name;
	private BaselineTrigger trigger;
	private User createdBy;
	private String createdByName;
	private Date dateCreated;
	private Date dateImported;
	private String contentFingerprint;
	private String exportSha256;
	private long sizeBytes;

	public BaselineImpl(Long projectId, String name, BaselineTrigger trigger, User createdBy,
			String contentFingerprint, String exportSha256, long sizeBytes) {
		this.projectId = projectId;
		this.name = name;
		this.trigger = trigger;
		this.createdBy = createdBy;
		this.contentFingerprint = contentFingerprint;
		this.exportSha256 = exportSha256;
		this.sizeBytes = sizeBytes;
		this.createdByName = createdBy == null ? null : createdBy.getUsername();
		this.dateCreated = new Date();
	}

	/** #649: one from an archive, as it was taken. */
	public BaselineImpl(Long projectId, BaselineStore.ImportedBaseline imported) {
		this(projectId, imported.name(), imported.trigger(), imported.createdBy(),
				imported.contentFingerprint(), imported.exportSha256(), imported.xmlGz().length);
		this.createdByName = imported.createdByName();
		this.dateCreated = imported.dateCreated();
		this.dateImported = new Date();
	}

	protected BaselineImpl() {
		// for hibernate
	}

	@Override
	@Id
	@Column(name = "id", unique = true, nullable = false)
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	public Long getId() {
		return id;
	}

	protected void setId(Long id) {
		this.id = id;
	}

	@Override
	@Column(name = "project_id", nullable = false)
	public Long getProjectId() {
		return projectId;
	}

	protected void setProjectId(Long projectId) {
		this.projectId = projectId;
	}

	@Override
	@Column(name = "name", nullable = true, length = 255)
	public String getName() {
		return name;
	}

	public void setName(String name) {
		this.name = name;
	}

	@Override
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	@Column(name = "trigger_type", nullable = false, length = 16)
	public BaselineTrigger getTrigger() {
		return trigger;
	}

	protected void setTrigger(BaselineTrigger trigger) {
		this.trigger = trigger;
	}

	@Override
	@ManyToOne(targetEntity = UserImpl.class, optional = true)
	@JoinColumn(name = "created_by_id", nullable = true)
	public User getCreatedBy() {
		return createdBy;
	}

	protected void setCreatedBy(User createdBy) {
		this.createdBy = createdBy;
	}

	@Override
	@Column(name = "created_by_name", nullable = true, length = 255)
	public String getCreatedByName() {
		return createdByName;
	}

	protected void setCreatedByName(String createdByName) {
		this.createdByName = createdByName;
	}

	@Override
	@Column(name = "date_imported", nullable = true)
	@Temporal(TemporalType.TIMESTAMP)
	public Date getDateImported() {
		return dateImported;
	}

	protected void setDateImported(Date dateImported) {
		this.dateImported = dateImported;
	}

	@Override
	@Column(name = "date_created", nullable = false)
	@Temporal(TemporalType.TIMESTAMP)
	public Date getDateCreated() {
		return dateCreated;
	}

	protected void setDateCreated(Date dateCreated) {
		this.dateCreated = dateCreated;
	}

	@Override
	@Column(name = "content_fingerprint", nullable = true, length = 64)
	public String getContentFingerprint() {
		return contentFingerprint;
	}

	protected void setContentFingerprint(String contentFingerprint) {
		this.contentFingerprint = contentFingerprint;
	}

	@Override
	@Column(name = "export_sha256", nullable = false, length = 64)
	public String getExportSha256() {
		return exportSha256;
	}

	protected void setExportSha256(String exportSha256) {
		this.exportSha256 = exportSha256;
	}

	@Override
	@Column(name = "size_bytes", nullable = false)
	public long getSizeBytes() {
		return sizeBytes;
	}

	protected void setSizeBytes(long sizeBytes) {
		this.sizeBytes = sizeBytes;
	}

	@Override
	@Transient
	public boolean isAutomatic() {
		return Baseline.super.isAutomatic();
	}
}
