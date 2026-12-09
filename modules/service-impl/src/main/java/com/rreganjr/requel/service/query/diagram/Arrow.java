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
package com.rreganjr.requel.service.query.diagram;

import java.util.List;

import com.rreganjr.requel.service.query.diagram.UmlModel.Flow;
import com.rreganjr.requel.service.query.diagram.UmlModel.Kind;
import com.rreganjr.requel.service.query.diagram.UmlModel.Step;

/**
 * #575: which way a step's message goes in a sequence diagram, the same for every language.
 * <ul>
 * <li>The primary actor's step, or one with no role: primary actor to the system.</li>
 * <li>A named actor's step: that actor answering the system.</li>
 * <li>The system's step: a step doesn't say whom the system addresses, so the next step decides.
 * Followed by a named actor's step, it calls that actor; last, or followed by the primary actor's
 * step, it answers the primary actor; followed by another system step, it is the system's own
 * work.</li>
 * </ul>
 *
 * @param from  the sending participant's id
 * @param to    the receiving participant's id
 * @param reply drawn as a reply (dashed)
 */
record Arrow(String from, String to, boolean reply) {

	static Arrow of(Flow f, List<Step> steps, int i) {
		Step step = steps.get(i);
		String primary = f.primary().id();
		String system = f.system().id();
		switch (step.kind()) {
		case NAMED:
			return new Arrow(step.actor().id(), system, true);
		case SYSTEM:
			Step next = i + 1 < steps.size() ? steps.get(i + 1) : null;
			if (next != null && next.kind() == Kind.NAMED) {
				return new Arrow(system, next.actor().id(), false);
			}
			if (next == null || next.kind() == Kind.PRIMARY || next.kind() == Kind.NONE) {
				return new Arrow(system, primary, true);
			}
			return new Arrow(system, system, false);
		default:
			return new Arrow(primary, system, false);
		}
	}
}
