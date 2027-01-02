/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2027 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.service.docimport;

import java.util.Arrays;

/** #718: why an import's update leaves a use case's steps as they are. */
enum StepsKept {

	/** This part of the source didn't give the use case its steps. */
	NOT_FROM_SOURCE("they were written in Requel or came from another import"),
	/** The review found no match by name, so nobody saw the steps next to the proposed ones. */
	NOT_SHOWN("the review didn't show them"),
	/** Its primary scenario is also another use case's, or a step of another scenario. */
	SHARED("another use case or scenario uses them too"),
	/** A step was made into a scenario, which a proposed step can't stand for. */
	NESTED("one of them has steps of its own"),
	/** A step that isn't proposed any more would be deleted with what people wrote on it. */
	DISCUSSED("one that would go has a note or an issue");

	private final String because;

	StepsKept(String because) {
		this.because = because;
	}

	/** What the review says about it. */
	String note() {
		return "This use case keeps its current steps, because " + because
				+ ". To use a proposed one, add it on the use case's own page.";
	}

	/** What the outcome of an update says about it. */
	String outcome() {
		return "It kept its own steps, because " + because + ". The proposed ones weren't applied.";
	}

	/** The {@link #outcome} that an earlier apply's message starts with, or null. */
	static String outcomeIn(String applyMessage) {
		return applyMessage == null ? null : Arrays.stream(values()).map(StepsKept::outcome)
				.filter(applyMessage::startsWith).findFirst().orElse(null);
	}
}
