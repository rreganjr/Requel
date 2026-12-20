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
package com.rreganjr.requel.service.baseline;

import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.service.api.dto.BaselineDto;

/**
 * #500: {@link Baseline} to {@link BaselineDto}.
 */
public final class BaselineDtos {

	private BaselineDtos() {
	}

	public static BaselineDto of(Baseline baseline) {
		if (baseline == null) {
			return null;
		}
		return new BaselineDto(baseline.getId(), baseline.getName(), baseline.getTrigger().name(),
				baseline.getCreatedBy() != null ? baseline.getCreatedBy().getDisplayName() : null,
				baseline.getDateCreated(), baseline.getContentFingerprint(),
				baseline.getSizeBytes());
	}
}
