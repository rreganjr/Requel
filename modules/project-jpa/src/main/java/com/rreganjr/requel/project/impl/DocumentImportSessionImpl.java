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

import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Transient;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.user.impl.UserImpl;

/**
 * #503: a document import session (V49 {@code import_sessions}).
 */
@Entity
@Table(name = "import_sessions",
		indexes = @Index(name = "idx_import_sessions_project", columnList = "project_id, date_created"))
public class DocumentImportSessionImpl implements DocumentImportSession {

	private Long id;
	private Long projectId;
	private ImportMode mode;
	private String sourceTitle;
	private String fileName;
	private String mediaType;
	private String text;
	private DocumentImportStatus status;
	private String runId;
	private String errorSummary;
	private String warningsJson;
	private User createdBy;
	private Date dateCreated;
	private Date dateUpdated;
	private List<DocumentImportCandidateImpl> candidateImpls = new ArrayList<>();

	public DocumentImportSessionImpl(Long projectId, ImportMode mode, String sourceTitle,
			String fileName, String mediaType, String text, User createdBy) {
		this.projectId = projectId;
		this.mode = mode == null ? ImportMode.EXTRACT : mode;
		this.sourceTitle = sourceTitle;
		this.fileName = fileName;
		this.mediaType = mediaType;
		this.text = text;
		this.createdBy = createdBy;
		this.status = DocumentImportStatus.EXTRACTING;
		this.dateCreated = new Date();
		this.dateUpdated = this.dateCreated;
	}

	protected DocumentImportSessionImpl() {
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
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	@Column(name = "mode", nullable = false, length = 16)
	public ImportMode getMode() {
		return mode;
	}

	protected void setMode(ImportMode mode) {
		this.mode = mode;
	}

	@Override
	@Column(name = "source_title", nullable = false, length = 255)
	public String getSourceTitle() {
		return sourceTitle;
	}

	protected void setSourceTitle(String sourceTitle) {
		this.sourceTitle = sourceTitle;
	}

	@Override
	@Column(name = "file_name", nullable = true, length = 255)
	public String getFileName() {
		return fileName;
	}

	protected void setFileName(String fileName) {
		this.fileName = fileName;
	}

	@Override
	@Column(name = "media_type", nullable = false, length = 128)
	public String getMediaType() {
		return mediaType;
	}

	protected void setMediaType(String mediaType) {
		this.mediaType = mediaType;
	}

	@Override
	@Lob
	@Column(name = "text", nullable = false, length = Integer.MAX_VALUE)
	public String getText() {
		return text;
	}

	protected void setText(String text) {
		this.text = text;
	}

	@Override
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	@Column(name = "status", nullable = false, length = 16)
	public DocumentImportStatus getStatus() {
		return status;
	}

	/** Hibernate's setter: no side effects (property access calls it on every load). */
	protected void setStatus(DocumentImportStatus status) {
		this.status = status;
	}

	/** Change the status, and mark the session changed now. */
	public void changeStatus(DocumentImportStatus status) {
		this.status = status;
		touch();
	}

	@Override
	@Column(name = "run_id", nullable = true, length = 36)
	public String getRunId() {
		return runId;
	}

	public void setRunId(String runId) {
		this.runId = runId;
	}

	@Override
	@Column(name = "error_summary", nullable = true, length = 1000)
	public String getErrorSummary() {
		return errorSummary;
	}

	public void setErrorSummary(String errorSummary) {
		this.errorSummary = errorSummary;
	}

	@Override
	@Lob
	@Column(name = "warnings_json", nullable = true, length = Integer.MAX_VALUE)
	public String getWarningsJson() {
		return warningsJson;
	}

	public void setWarningsJson(String warningsJson) {
		this.warningsJson = warningsJson;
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
	@Column(name = "date_created", nullable = false)
	@Temporal(TemporalType.TIMESTAMP)
	public Date getDateCreated() {
		return dateCreated;
	}

	protected void setDateCreated(Date dateCreated) {
		this.dateCreated = dateCreated;
	}

	@Override
	@Column(name = "date_updated", nullable = false)
	@Temporal(TemporalType.TIMESTAMP)
	public Date getDateUpdated() {
		return dateUpdated;
	}

	protected void setDateUpdated(Date dateUpdated) {
		this.dateUpdated = dateUpdated;
	}

	/** Mark the session as changed now (retention counts from the last change). */
	public void touch() {
		this.dateUpdated = new Date();
	}

	@OneToMany(mappedBy = "session", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("ordinal ASC")
	public List<DocumentImportCandidateImpl> getCandidateImpls() {
		return candidateImpls;
	}

	protected void setCandidateImpls(List<DocumentImportCandidateImpl> candidateImpls) {
		this.candidateImpls = candidateImpls;
	}

	@Override
	@Transient
	public List<DocumentImportCandidate> getCandidates() {
		return List.copyOf(candidateImpls);
	}
}
