/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project.imports;

import java.util.Date;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.util.StringUtils;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.imports.project.ReviewImportState;
import com.rreganjr.requel.project.ReviewStatus;
import com.rreganjr.requel.project.impl.AbstractReviewableEntity;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.utils.DateUtils;

/**
 * #501: put an imported requirement's review status and approval back as the export recorded
 * them. The fingerprint is kept as exported, so an entity changed after it was approved still
 * shows as changed. An approver unknown on this install leaves the approver empty and keeps the
 * status; an unknown status reads as Draft.
 */
final class ReviewImports {

	private static final Logger log = LoggerFactory.getLogger(ReviewImports.class);

	private ReviewImports() {
	}

	static void apply(AbstractReviewableEntity entity, ReviewImportState review,
			ImportUnitOfWork unitOfWork, UserRepository userRepository) {
		if (review == null) {
			return;
		}
		ReviewStatus status = ReviewStatus.parse(review.status()).orElseGet(() -> {
			if (review.status() != null) {
				log.warn("import: \"{}\" has an unknown reviewStatus '{}'; importing it as Draft",
						entity.getName(), review.status());
			}
			return ReviewStatus.Draft;
		});
		User approver = null;
		Date approvedAt = null;
		if (status == ReviewStatus.Approved) {
			approver = resolveApprover(review.approvedBy(), unitOfWork, userRepository);
			if (approver == null && StringUtils.hasText(review.approvedBy())) {
				log.info("import: approver '{}' of \"{}\" is not a user here; keeping the approval"
						+ " with the approver unknown", review.approvedBy(), entity.getName());
			}
			approvedAt = parseApprovedAt(review.approvedAt());
		}
		entity.restoreReview(status, approver, approvedAt, review.fingerprint());
	}

	/**
	 * Date and time first: {@link DateUtils#parseDateOrDefault} tries the date-only format first,
	 * which reads the date and ignores the time.
	 */
	private static Date parseApprovedAt(String value) {
		if (!StringUtils.hasText(value)) {
			return null;
		}
		try {
			return ((java.text.DateFormat) DateUtils.standardDateAndTime.clone()).parse(value);
		} catch (Exception notDateAndTime) {
			return DateUtils.parseDateOrDefault(value, null);
		}
	}

	private static User resolveApprover(String username, ImportUnitOfWork unitOfWork,
			UserRepository userRepository) {
		if (!StringUtils.hasText(username)) {
			return null;
		}
		Optional<User> resolved = unitOfWork.resolve(User.class, username);
		if (resolved.isPresent()) {
			return resolved.get();
		}
		try {
			return userRepository.findUserByUsername(username);
		} catch (Exception notFound) {
			return null;
		}
	}
}
