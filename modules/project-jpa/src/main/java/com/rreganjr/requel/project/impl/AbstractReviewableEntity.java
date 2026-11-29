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
package com.rreganjr.requel.project.impl;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Date;
import java.util.HexFormat;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ReviewStatus;
import com.rreganjr.requel.user.impl.UserImpl;
import com.rreganjr.requel.utils.jaxb.DateAdapter;

import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Transient;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.adapters.XmlJavaTypeAdapter;

/**
 * #501: the review status and approval record of a goal, story, use case, scenario, actor or
 * glossary term ({@link com.rreganjr.requel.project.Reviewable}). Steps share the scenarios table,
 * so {@link StepImpl} extends this too; a plain step is never reviewed and keeps the defaults.
 * <p>
 * {@code @XmlTransient} folds these properties into each entity's own XML type. Export writes
 * {@code reviewStatus}, {@code approvedBy} (a username), {@code approvedAt} and
 * {@code approvalFingerprint} as attributes, and omits them all for an unapproved draft, so a
 * project that never used review exports exactly as before.
 */
@MappedSuperclass
@XmlTransient
public abstract class AbstractReviewableEntity extends AbstractTextEntity {
	static final long serialVersionUID = 0L;

	/** Separates the parts of the fingerprinted wording; can't appear in typed text. */
	protected static final String FINGERPRINT_SEPARATOR = "\u0000";

	private ReviewStatus reviewStatus = ReviewStatus.Draft;
	private User approvedBy;
	private Date approvedAt;
	private String approvalFingerprint;

	protected AbstractReviewableEntity(ProjectOrDomain projectOrDomain, User createdBy, String name,
			String text) {
		super(projectOrDomain, createdBy, name, text);
	}

	protected AbstractReviewableEntity() {
		// for hibernate
	}

	@Transient
	@XmlTransient
	public ReviewStatus getReviewStatus() {
		return reviewStatus;
	}

	/** Draft or InReview; an approval goes through {@link #approve}, which also records it. */
	public void setReviewStatus(ReviewStatus reviewStatus) {
		if (reviewStatus == ReviewStatus.Approved) {
			throw new IllegalArgumentException("Approved is set by approve(), not setReviewStatus()");
		}
		this.reviewStatus = reviewStatus == null ? ReviewStatus.Draft : reviewStatus;
		clearApproval();
	}

	/**
	 * The persisted status. A separate property from {@link #getReviewStatus()} so Hibernate
	 * loads any stored value without going through the domain setter's rules.
	 */
	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	@Column(name = "review_status", length = 16, nullable = false)
	@XmlTransient
	protected ReviewStatus getStoredReviewStatus() {
		return reviewStatus;
	}

	protected void setStoredReviewStatus(ReviewStatus reviewStatus) {
		this.reviewStatus = reviewStatus == null ? ReviewStatus.Draft : reviewStatus;
	}

	// No REFRESH cascade up to the user (#247 / #323); no cascade at all - the user exists.
	@ManyToOne(targetEntity = UserImpl.class, optional = true)
	@JoinColumn(name = "approved_by_id")
	@XmlTransient
	public User getApprovedBy() {
		return approvedBy;
	}

	protected void setApprovedBy(User approvedBy) {
		this.approvedBy = approvedBy;
	}

	@Column(name = "approved_at")
	@Temporal(TemporalType.TIMESTAMP)
	@XmlTransient
	public Date getApprovedAt() {
		return approvedAt;
	}

	protected void setApprovedAt(Date approvedAt) {
		this.approvedAt = approvedAt;
	}

	@Column(name = "approval_fingerprint", length = 64)
	@XmlTransient
	public String getApprovalFingerprint() {
		return approvalFingerprint;
	}

	protected void setApprovalFingerprint(String approvalFingerprint) {
		this.approvalFingerprint = approvalFingerprint;
	}

	/** Record an approval of the current wording. Re-approving replaces the record. */
	public void approve(User approver, Date when) {
		this.reviewStatus = ReviewStatus.Approved;
		this.approvedBy = approver;
		this.approvedAt = when;
		this.approvalFingerprint = reviewFingerprint();
	}

	/** Back to Draft with no approval record. */
	public void revokeApproval() {
		this.reviewStatus = ReviewStatus.Draft;
		clearApproval();
	}

	/**
	 * Restore a status and approval exactly as an export recorded them (#501 import). The approver
	 * may be null (unknown on this install); the fingerprint is kept as exported so a change made
	 * after the export still shows as changed since approval.
	 */
	public void restoreReview(ReviewStatus status, User approver, Date when, String fingerprint) {
		this.reviewStatus = status == null ? ReviewStatus.Draft : status;
		if (this.reviewStatus == ReviewStatus.Approved) {
			this.approvedBy = approver;
			this.approvedAt = when;
			this.approvalFingerprint = fingerprint;
		} else {
			clearApproval();
		}
	}

	private void clearApproval() {
		this.approvedBy = null;
		this.approvedAt = null;
		this.approvalFingerprint = null;
	}

	/** SHA-256 hex of {@link #reviewFingerprintSource()}. */
	public String reviewFingerprint() {
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			return HexFormat.of().formatHex(
					digest.digest(reviewFingerprintSource().getBytes(StandardCharsets.UTF_8)));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 is required", e);
		}
	}

	/** The wording an approval covers: name and text. A scenario adds its steps. */
	protected String reviewFingerprintSource() {
		return nullToEmpty(getName()) + FINGERPRINT_SEPARATOR + nullToEmpty(getText());
	}

	protected static String nullToEmpty(String value) {
		return value == null ? "" : value;
	}

	@Transient
	@XmlTransient
	public boolean isChangedSinceApproval() {
		return reviewStatus == ReviewStatus.Approved && approvalFingerprint != null
				&& !approvalFingerprint.equals(reviewFingerprint());
	}

	// ---- XML: attributes, all omitted for an unapproved draft ----

	@Transient
	@XmlAttribute(name = "reviewStatus")
	protected String getReviewStatusXml() {
		return reviewStatus == null || reviewStatus == ReviewStatus.Draft ? null : reviewStatus.name();
	}

	protected void setReviewStatusXml(String value) {
		ReviewStatus.parse(value).ifPresent(status -> this.reviewStatus = status);
	}

	@Transient
	@XmlAttribute(name = "approvedBy")
	protected String getApprovedByXml() {
		return approvedBy == null ? null : approvedBy.getUsername();
	}

	protected void setApprovedByXml(String username) {
		// the streaming import resolves the approver by username (#501)
	}

	@Transient
	@XmlAttribute(name = "approvedAt")
	@XmlJavaTypeAdapter(DateAdapter.class)
	protected Date getApprovedAtXml() {
		return approvedAt;
	}

	protected void setApprovedAtXml(Date value) {
		this.approvedAt = value;
	}

	@Transient
	@XmlAttribute(name = "approvalFingerprint")
	protected String getApprovalFingerprintXml() {
		return approvalFingerprint;
	}

	protected void setApprovalFingerprintXml(String value) {
		this.approvalFingerprint = value;
	}
}
