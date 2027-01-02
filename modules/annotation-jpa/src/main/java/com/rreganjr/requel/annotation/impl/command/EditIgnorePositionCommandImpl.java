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
package com.rreganjr.requel.annotation.impl.command;

import java.util.List;

import org.hibernate.Hibernate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Argument;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.EditIgnorePositionCommand;
import com.rreganjr.requel.annotation.impl.ArgumentImpl;
import com.rreganjr.requel.annotation.impl.IgnorePosition;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.annotation.impl.PositionTypes;

/**
 * Issue #320: attach an {@link IgnorePosition} to an issue. Like a plain position, one ignore
 * position with a given text serves every issue in the grouping object; the lowest-id match is
 * reused and a new one is created only when there is none.
 * <p>
 * #706: an open issue has one ignore position. The one attached takes the place of any other.
 */
@Controller("editIgnorePositionCommand")
@Scope("prototype")
public class EditIgnorePositionCommandImpl extends EditPositionCommandImpl implements
		EditIgnorePositionCommand {

	/** What 1.x offered on a complex sentence, with a plain position: it had no type for it. */
	private static final String IGNORE_TEXT_IN_1X = "Ignore this word.";

	@Autowired
	public EditIgnorePositionCommandImpl(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory, AnnotationRepository repository) {
		super(commandHandler, annotationCommandFactory, repository);
	}

	@Override
	public void execute() throws Exception {
		User editedBy = getRepository().get(getEditedBy());
		Issue issue = getRepository().get(getIssue());
		IgnorePosition position = (IgnorePosition) getPosition();
		if (position == null) {
			position = existingIgnorePosition(issue);
			if (position == null) {
				position = getRepository().persist(new IgnorePosition(getText(), editedBy));
			}
		} else {
			position.setText(getText());
			position = getRepository().merge(position);
		}
		if (issue != null) {
			position.getIssues().add(issue);
		}
		setPosition(position);
		// add the position to the issue after it has been merged so that if it is a proxy it will
		// be unwrapped by the framework.
		if (issue != null) {
			issue.getPositions().add(position);
			if (!issue.isResolved()) {
				replaceOtherIgnorePositions(issue, position);
			}
			setIssue(issue);
		}
	}

	/**
	 * #706: a complex sentence used to offer "Ignore this word.", the position a project's word
	 * issues share. So one that other issues have too leaves this issue only, and keeps its
	 * arguments there. The new one gets a copy of what people wrote. One that only this issue has is
	 * merged into the new one, and its arguments move along.
	 */
	private void replaceOtherIgnorePositions(Issue issue, IgnorePosition offered) {
		for (Position onIssue : List.copyOf(issue.getPositions())) {
			Position other = (Position) Hibernate.unproxy(onIssue);
			if (offered.getId().equals(other.getId()) || !isIgnore(other, offered)) {
				continue;
			}
			boolean shared = other.getIssues().size() > 1;
			takeArgumentsAlong(other, offered, shared);
			if (shared) {
				// By id, as DeletePositionCommandImpl does.
				other.getIssues().removeIf(linked -> issue.getId().equals(linked.getId()));
				issue.getPositions().removeIf(linked -> other.getId().equals(linked.getId()));
			} else {
				getAnnotationRepository().mergeDuplicatePositions(List.of(offered, other));
			}
		}
	}

	/**
	 * An issue that a person argued about still has to show it, and then no assistant removes the
	 * issue (#270). Several issues can leave a shared position, one after the other, so the new one
	 * can have the copy already. When the last one leaves, the merge would add the original to it.
	 */
	private void takeArgumentsAlong(Position other, IgnorePosition offered, boolean shared) {
		for (Argument argument : List.copyOf(other.getArguments())) {
			boolean copied = offered.getArguments().stream().anyMatch(each -> isCopy(each, argument));
			if (shared && !copied && !User.isAssistant(argument.getCreatedBy())) {
				ArgumentImpl copy = new ArgumentImpl(offered, argument.getText(),
						argument.getSupportLevel(), argument.getCreatedBy());
				// The constructor dates it now, and only the entity can set another date.
				copy.getDateCreated().setTime(argument.getDateCreated().getTime());
				offered.getArguments().add(getRepository().persist(copy));
			} else if (!shared && copied) {
				other.getArguments().remove(argument);
				getRepository().delete(argument);
			}
		}
	}

	/** Not by the date: an import gives an argument and its copy each a new one. */
	private static boolean isCopy(Argument one, Argument other) {
		return one.getCreatedBy().equals(other.getCreatedBy())
				&& one.getSupportLevel() == other.getSupportLevel()
				&& one.getText().equals(other.getText());
	}

	private static boolean isIgnore(Position other, IgnorePosition offered) {
		return other instanceof IgnorePosition
				|| (PositionTypes.isExactly(PositionImpl.class, other)
						&& IGNORE_TEXT_IN_1X.equals(other.getText())
						&& !IGNORE_TEXT_IN_1X.equals(offered.getText()));
	}

	private IgnorePosition existingIgnorePosition(Issue issue) {
		if (issue == null) {
			return null;
		}
		List<Position> matches = getAnnotationRepository().findPositions(issue.getGroupingObject(),
				getText());
		IgnorePosition best = null;
		for (Position match : matches) {
			Object unproxied = Hibernate.unproxy(match);
			if (unproxied instanceof IgnorePosition candidate
					&& (best == null || candidate.getId() < best.getId())) {
				best = candidate;
			}
		}
		return best;
	}
}
