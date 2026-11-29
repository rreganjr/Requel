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

import java.util.Optional;

/**
 * #501: where a requirement stands in review. {@code Draft} is the default; {@code InReview} is an
 * optional step before {@code Approved}. An approval is recorded on the entity (see
 * {@link Reviewable}).
 */
public enum ReviewStatus {
	Draft,
	InReview,
	Approved;

	/** Case-insensitive lookup that also accepts "In review" / "IN_REVIEW"; empty when unknown. */
	public static Optional<ReviewStatus> parse(String value) {
		if (value == null) {
			return Optional.empty();
		}
		String key = value.replace(" ", "").replace("_", "");
		for (ReviewStatus status : values()) {
			if (status.name().equalsIgnoreCase(key)) {
				return Optional.of(status);
			}
		}
		return Optional.empty();
	}
}
