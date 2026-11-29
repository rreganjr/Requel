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
package com.rreganjr.requel.project;

import java.util.Date;

import com.rreganjr.platform.identity.User;

/**
 * #501: a requirement that can be reviewed and approved: goals, stories, use cases, scenarios,
 * actors and glossary terms. Steps follow their scenario and are not reviewable on their own.
 * <p>
 * An approval stores who approved, when, and a fingerprint of the approved wording. The entity is
 * "changed since approval" while it is {@link ReviewStatus#Approved} and its current wording no
 * longer matches that fingerprint; editing it back to the approved wording clears the flag. The
 * flag is derived, never stored.
 */
public interface Reviewable extends TextEntity {

	ReviewStatus getReviewStatus();

	/** The approver, or null when not approved or when the approver is unknown (an import). */
	User getApprovedBy();

	/** When it was approved, or null when not approved. */
	Date getApprovedAt();

	/** The fingerprint of the wording that was approved, or null when not approved. */
	String getApprovalFingerprint();

	/** The fingerprint of the current wording. */
	String reviewFingerprint();

	/** Approved, and the current wording no longer matches what was approved. */
	default boolean isChangedSinceApproval() {
		return getReviewStatus() == ReviewStatus.Approved && getApprovalFingerprint() != null
				&& !getApprovalFingerprint().equals(reviewFingerprint());
	}

	/** Draft or InReview only; Approved goes through {@link #approve}. */
	void setReviewStatus(ReviewStatus status);

	/** Record an approval by {@code approver} now, of the current wording. */
	void approve(User approver, Date when);

	/** Back to Draft with no approval record. */
	void revokeApproval();
}
