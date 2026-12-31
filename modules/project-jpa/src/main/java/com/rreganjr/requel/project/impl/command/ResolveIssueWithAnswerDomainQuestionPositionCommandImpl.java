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
package com.rreganjr.requel.project.impl.command;

import java.util.List;
import java.util.Objects;

import org.hibernate.Hibernate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresAll;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.exception.NoSuchEntityException;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.impl.command.ResolveIssueCommandImpl;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.command.AnswerDomainQuestionCommand;
import com.rreganjr.requel.project.command.EditNonUserStakeholderCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition;
import com.rreganjr.validator.EntityValidationException;
import com.rreganjr.validator.ValidationLimits;

/**
 * #647: resolves a domain's open-text question with a written answer. The answer becomes the
 * position's text. When it fills a stakeholder's name and the caller asks for it, the stakeholder is
 * added, or the project's own one of that name is linked, in the same transaction, so a refusal
 * leaves the question open and nothing added.
 *
 * <p>
 * An issue that was resolved since is refused, except by the same request again: a retry whose first
 * try went through changes nothing.
 *
 * <p>
 * Needs {@code Annotation[Edit]}, as any resolve does, and {@code Stakeholder[Edit]} to add or link a
 * stakeholder.
 */
@Controller("resolveIssueWithAnswerDomainQuestionPositionCommandImpl")
@Scope("prototype")
public class ResolveIssueWithAnswerDomainQuestionPositionCommandImpl extends ResolveIssueCommandImpl
		implements AnswerDomainQuestionCommand {

	/** The longest answer kept. */
	public static final int ANSWER_MAX = 4000;

	private final ProjectRepository projectRepository;
	private final ProjectCommandFactory projectCommands;
	private String answer;
	private Item item;

	@Autowired
	public ResolveIssueWithAnswerDomainQuestionPositionCommandImpl(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory, AnnotationRepository repository,
			ProjectRepository projectRepository, ProjectCommandFactory projectCommands) {
		super(commandHandler, annotationCommandFactory, repository);
		this.projectRepository = projectRepository;
		this.projectCommands = projectCommands;
	}

	@Override
	public void setAnswer(String answer) {
		this.answer = answer == null ? "" : answer.strip();
	}

	@Override
	public void setItem(Item item) {
		this.item = item;
	}

	@Override
	public void execute() throws Exception {
		validate();
		AnswerDomainQuestionPosition position = (AnswerDomainQuestionPosition) Hibernate
				.unproxy(EntityProxyInterceptor.unwrap(getRepository().get(getPosition())));
		Issue issue = getRepository().get(getIssue());
		if (issue.isResolved()) {
			if (answeredAlready(issue, position)) {
				return;
			}
			throw refused("issueId", "This question was answered since: \""
					+ issue.getResolvedByPosition().getText() + "\".");
		}
		if (item != null && position.getAnswerField() == null) {
			throw refused("answerItem", "This question's answer is only kept with it. It fills nothing in an item.");
		}
		position.setItemKey(item == null ? null : stakeholder().getEntityKey());
		position.setText(answer);
		super.execute();
	}

	private boolean answeredAlready(Issue issue, AnswerDomainQuestionPosition position) {
		return issue.getResolvedByPosition() != null
				&& Objects.equals(issue.getResolvedByPosition().getId(), position.getId())
				&& Objects.equals(position.getText(), answer) && (item != null) == (position.getItemKey() != null);
	}

	/** The project's stakeholder with the answer as its name: the one it has, or a new one. */
	private NonUserStakeholder stakeholder() throws Exception {
		if (answer.length() > ValidationLimits.ARTIFACT_NAME_MAX) {
			throw refused("answer", "A stakeholder's name can have " + ValidationLimits.ARTIFACT_NAME_MAX
					+ " characters. Shorten the answer, or save the answer only.");
		}
		Project project = getProject();
		NonUserStakeholder existing = null;
		try {
			existing = projectRepository.findStakeholderByProjectOrDomainAndName(project, answer);
		} catch (NoSuchEntityException none) {
			// a new one
		}
		if (item == Item.LINK) {
			if (existing == null) {
				throw refused("answerItem", "The project no longer has a stakeholder named \"" + answer + "\".");
			}
			return existing;
		}
		if (existing != null) {
			throw refused("answerItem", "The project already has a stakeholder named \"" + existing.getName() + "\".");
		}
		EditNonUserStakeholderCommand add = projectCommands.newEditNonUserStakeholderCommand();
		add.setProjectOrDomain(project);
		add.setName(answer);
		add.setEditedBy(getRepository().get(getEditedBy()));
		return getCommandHandler().execute(add).getStakeholder();
	}

	@Override
	protected void validate() {
		super.validate();
		if (answer == null || answer.isEmpty()) {
			throw refused("answer", "Write an answer.");
		}
		if (answer.length() > ANSWER_MAX) {
			throw refused("answer", "An answer can have " + ANSWER_MAX + " characters. This one has " + answer.length() + ".");
		}
	}

	private static EntityValidationException refused(String field, String message) {
		return EntityValidationException.validationFailed(Issue.class, field, message);
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		AuthorizationRequirement resolve = super.getAuthorizationRequirement();
		return item == null ? resolve
				: new RequiresAll(List.of(resolve, new RequiresStakeholderPermission(Stakeholder.class, "Edit")));
	}
}
