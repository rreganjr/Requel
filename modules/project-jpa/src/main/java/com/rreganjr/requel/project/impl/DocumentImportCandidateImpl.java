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
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.ImportCandidateDecision;

/**
 * #503: one extracted candidate of an import session (V49 {@code import_candidates}).
 */
@Entity
@Table(name = "import_candidates",
		indexes = @Index(name = "idx_import_candidates_session", columnList = "session_id, ordinal"))
public class DocumentImportCandidateImpl implements DocumentImportCandidate {

	private Long id;
	private DocumentImportSessionImpl session;
	private int ordinal;
	private String entityType;
	private String payloadJson;
	private String editedPayloadJson;
	private String fragment;
	private String fragmentText;
	private String assumption;
	private Long matchedEntityId;
	private ImportCandidateDecision decision;
	private String applyStatus;
	private String applyMessage;
	private Long appliedEntityId;

	public DocumentImportCandidateImpl(DocumentImportSessionImpl session, int ordinal,
			String entityType, String payloadJson, String fragment, String fragmentText,
			Long matchedEntityId, String assumption) {
		this.assumption = assumption;
		this.session = session;
		this.ordinal = ordinal;
		this.entityType = entityType;
		this.payloadJson = payloadJson;
		this.fragment = fragment;
		this.fragmentText = fragmentText;
		this.matchedEntityId = matchedEntityId;
		this.decision = ImportCandidateDecision.PENDING;
	}

	protected DocumentImportCandidateImpl() {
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

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "session_id", nullable = false)
	public DocumentImportSessionImpl getSession() {
		return session;
	}

	protected void setSession(DocumentImportSessionImpl session) {
		this.session = session;
	}

	@Override
	@Transient
	public Long getSessionId() {
		return session == null ? null : session.getId();
	}

	@Override
	@Column(name = "ordinal", nullable = false)
	public int getOrdinal() {
		return ordinal;
	}

	protected void setOrdinal(int ordinal) {
		this.ordinal = ordinal;
	}

	@Override
	@Column(name = "entity_type", nullable = false, length = 32)
	public String getEntityType() {
		return entityType;
	}

	protected void setEntityType(String entityType) {
		this.entityType = entityType;
	}

	@Override
	@Lob
	@Column(name = "payload_json", nullable = false, length = Integer.MAX_VALUE)
	public String getPayloadJson() {
		return payloadJson;
	}

	protected void setPayloadJson(String payloadJson) {
		this.payloadJson = payloadJson;
	}

	@Override
	@Lob
	@Column(name = "edited_payload_json", nullable = true, length = Integer.MAX_VALUE)
	public String getEditedPayloadJson() {
		return editedPayloadJson;
	}

	public void setEditedPayloadJson(String editedPayloadJson) {
		this.editedPayloadJson = editedPayloadJson;
	}

	@Override
	@Column(name = "fragment", nullable = false, length = 255)
	public String getFragment() {
		return fragment;
	}

	protected void setFragment(String fragment) {
		this.fragment = fragment;
	}

	@Override
	@Lob
	@Column(name = "fragment_text", nullable = true, length = Integer.MAX_VALUE)
	public String getFragmentText() {
		return fragmentText;
	}

	protected void setFragmentText(String fragmentText) {
		this.fragmentText = fragmentText;
	}

	@Override
	@Column(name = "assumption", nullable = true, length = 2000)
	public String getAssumption() {
		return assumption;
	}

	protected void setAssumption(String assumption) {
		this.assumption = assumption;
	}

	@Override
	@Column(name = "matched_entity_id", nullable = true)
	public Long getMatchedEntityId() {
		return matchedEntityId;
	}

	protected void setMatchedEntityId(Long matchedEntityId) {
		this.matchedEntityId = matchedEntityId;
	}

	@Override
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	@Column(name = "decision", nullable = false, length = 16)
	public ImportCandidateDecision getDecision() {
		return decision;
	}

	public void setDecision(ImportCandidateDecision decision) {
		this.decision = decision;
	}

	@Override
	@Column(name = "apply_status", nullable = true, length = 16)
	public String getApplyStatus() {
		return applyStatus;
	}

	public void setApplyStatus(String applyStatus) {
		this.applyStatus = applyStatus;
	}

	@Override
	@Column(name = "apply_message", nullable = true, length = 1000)
	public String getApplyMessage() {
		return applyMessage;
	}

	public void setApplyMessage(String applyMessage) {
		this.applyMessage = applyMessage;
	}

	@Override
	@Column(name = "applied_entity_id", nullable = true)
	public Long getAppliedEntityId() {
		return appliedEntityId;
	}

	public void setAppliedEntityId(Long appliedEntityId) {
		this.appliedEntityId = appliedEntityId;
	}
}
