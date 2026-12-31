/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025, 2026 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.annotation.impl;

import java.util.concurrent.atomic.AtomicLong;

/**
 * Tells two rows apart that are the same in everything a reader sees: two notes, answers or
 * arguments with the same text. Saved ones differ by their id, and unsaved ones by the order they
 * were made in (#607, #703). Without it a sorted set keeps only one of them.
 */
final class UnsavedOrder {

	private static final AtomicLong LAST = new AtomicLong();

	private UnsavedOrder() {
	}

	/** A number for a new instance, higher than every one before it. */
	static long next() {
		return LAST.incrementAndGet();
	}

	/** By id. Saved ones come before unsaved ones, and those are in the order they were made. */
	static int compare(Long id, long order, Long otherId, long otherOrder) {
		if (id != null && otherId != null) {
			return id.compareTo(otherId);
		}
		if (id != null) {
			return -1;
		}
		if (otherId != null) {
			return 1;
		}
		return Long.compare(order, otherOrder);
	}
}
