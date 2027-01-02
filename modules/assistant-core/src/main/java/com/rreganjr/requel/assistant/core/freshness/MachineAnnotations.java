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
package com.rreganjr.requel.assistant.core.freshness;

import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.AnnotationAuthorship;

/**
 * Issue #270: who an annotation belongs to, for deciding what an assistant may retire and what
 * reaches a context pack. The rule is in {@link AnnotationAuthorship} (#718).
 */
public final class MachineAnnotations {

	private MachineAnnotations() {
	}

	/** See {@link AnnotationAuthorship#isAssistantSourced}. */
	public static boolean isAssistantSourced(Annotation annotation) {
		return AnnotationAuthorship.isAssistantSourced(annotation);
	}

	/** See {@link AnnotationAuthorship#isMachineGenerated}. */
	public static boolean isMachineGenerated(Annotation annotation) {
		return AnnotationAuthorship.isMachineGenerated(annotation);
	}

	/** See {@link AnnotationAuthorship#hasHumanDiscussion}. */
	public static boolean hasHumanDiscussion(Annotation annotation) {
		return AnnotationAuthorship.hasHumanDiscussion(annotation);
	}
}
