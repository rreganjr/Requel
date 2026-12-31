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
package com.rreganjr.requel.project.impl.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.identity.User;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.impl.IgnorePosition;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition;
import com.rreganjr.requel.project.impl.ApplyDomainOptionPosition;
import com.rreganjr.requel.project.impl.UseDomainStepsPosition;

/**
 * #515: raises a domain question as an issue on a project: the question's text and severity, one
 * {@link ApplyDomainOptionPosition} per option, and an Ignore position for a question that doesn't
 * apply. #516 raises a domain's first questions through it; applying an option raises its
 * follow-on questions. #581 raises, on a project scenario whose steps differ from the domain's, the
 * question whether to use the domain's steps. #647: an open-text question gets one
 * {@link AnswerDomainQuestionPosition} in place of the options.
 */
@Component
public class DomainQuestionRaiser {

	/** The Ignore position's text. */
	public static final String IGNORE_TEXT = "This question doesn't apply to this project.";

	/** #647: an open-text position's text until it is answered, when it becomes the answer. */
	public static final String ANSWER_TEXT = "Answer in your own words.";

	/** #581: the Keep position's text on a differing-steps issue. */
	public static final String KEEP_STEPS_TEXT = "Keep this scenario's steps.";

	private final AnnotationCommandFactory annotationCommands;
	private final CommandHandler commandHandler;
	private final AnnotationRepository annotationRepository;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	public DomainQuestionRaiser(AnnotationCommandFactory annotationCommands,
			CommandHandler commandHandler, AnnotationRepository annotationRepository) {
		this.annotationCommands = annotationCommands;
		this.commandHandler = commandHandler;
		this.annotationRepository = annotationRepository;
	}

	/**
	 * Raise {@code question} on {@code project}, unless an issue on the project already offers one
	 * of its options (open or resolved): a question is raised once per project. #647: an open-text
	 * question is known by its id.
	 *
	 * @return the new issue, or null when the question was raised before
	 */
	public Issue raise(Project project, Domain domain, DomainQuestion question, User by)
			throws Exception {
		List<DomainOption> options = new ArrayList<>(question.getOptions());
		options.sort(Comparator.comparingInt(DomainOption::getOrdinal));
		List<String> refs = new ArrayList<>();
		for (DomainOption option : options) {
			if (option.getOptionRef() != null) {
				refs.add(option.getOptionRef());
			}
		}
		if (question.isOpenText() ? raisedBefore(project, domain.getKey(), "domain_question_ref",
				List.of(question.getQuestionRef())) : raisedBefore(project, domain.getKey(), "domain_option_ref", refs)) {
			return null;
		}
		project = EntityProxyInterceptor.unwrap(annotationRepository.get(project));
		EditIssueCommand issueCommand = annotationCommands.newEditIssueCommand();
		issueCommand.setGroupingObject(project);
		issueCommand.setAnnotatable(project);
		issueCommand.setText(question.getText());
		issueCommand.setSeverity(question.getSeverity());
		issueCommand.setMustBeResolved(true);
		issueCommand.setEditedBy(by);
		Issue issue = commandHandler.execute(issueCommand).getIssue();

		// Unwrapped: outside a command the repository hands back proxies, and an element added to a
		// proxy's collection is lost (see TagImportHandlerImpl).
		User author = EntityProxyInterceptor.unwrap(annotationRepository.get(by));
		Issue managed = EntityProxyInterceptor.unwrap(annotationRepository.get(issue));
		List<PositionImpl> positions = new ArrayList<>();
		if (question.isOpenText()) {
			positions.add(new AnswerDomainQuestionPosition(ANSWER_TEXT, author, domain.getKey(),
					domain.getDomainVersion(), question.getQuestionRef(), question.getAnswerField()));
		}
		for (DomainOption option : options) {
			positions.add(new ApplyDomainOptionPosition(option.getText(), author, domain.getKey(),
					domain.getDomainVersion(), option.getOptionRef()));
		}
		positions.add(new IgnorePosition(IGNORE_TEXT, author));
		for (PositionImpl position : positions) {
			// one at a time, flushed, so the positions' ids follow the options' order, which is the
			// order the issue lists them in
			PositionImpl stored = EntityProxyInterceptor.unwrap(annotationRepository.persist(position));
			stored.getIssues().add(managed);
			managed.getPositions().add(stored);
			entityManager.flush();
		}
		return annotationRepository.get(issue);
	}

	/**
	 * #581: ask, on {@code differing}'s project scenario, whether to use the domain scenario's
	 * steps: a {@link UseDomainStepsPosition} and a Keep position. Raised once per scenario and
	 * domain version (open or resolved).
	 *
	 * @return the new issue, or null when it was raised before
	 */
	public Issue raiseDifferingSteps(Project project, Domain domain,
			DomainBundleCopier.DifferingSteps differing, User by) throws Exception {
		Scenario scenario = differing.projectScenario();
		String name = differing.domainScenario().getName();
		Number count = (Number) entityManager.createNativeQuery("SELECT COUNT(*) FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id"
				+ " JOIN annotations a ON a.id = pi.issue_id"
				+ " WHERE a.grouping_object_id = :project AND p.domain_key = :key"
				+ " AND p.domain_version = :version AND p.domain_scenario_name = :name")
				.setParameter("project", project.getId()).setParameter("key", domain.getKey())
				.setParameter("version", domain.getDomainVersion()).setParameter("name", name)
				.getSingleResult();
		if (count.longValue() > 0) {
			return null;
		}
		project = EntityProxyInterceptor.unwrap(annotationRepository.get(project));
		EditIssueCommand issueCommand = annotationCommands.newEditIssueCommand();
		issueCommand.setGroupingObject(project);
		issueCommand.setAnnotatable(EntityProxyInterceptor.unwrap(annotationRepository.get(scenario)));
		issueCommand.setText("The " + domain.getName() + " domain's version " + domain.getDomainVersion()
				+ " has different steps for this scenario.");
		issueCommand.setSeverity(IssueSeverity.LOW);
		issueCommand.setMustBeResolved(false);
		issueCommand.setEditedBy(by);
		Issue issue = commandHandler.execute(issueCommand).getIssue();

		User author = EntityProxyInterceptor.unwrap(annotationRepository.get(by));
		Issue managed = EntityProxyInterceptor.unwrap(annotationRepository.get(issue));
		List<PositionImpl> positions = List.of(
				new UseDomainStepsPosition("Use version " + domain.getDomainVersion() + "'s steps.", author,
						domain.getKey(), domain.getDomainVersion(), name),
				new IgnorePosition(KEEP_STEPS_TEXT, author));
		for (PositionImpl position : positions) {
			PositionImpl stored = EntityProxyInterceptor.unwrap(annotationRepository.persist(position));
			stored.getIssues().add(managed);
			managed.getPositions().add(stored);
			entityManager.flush();
		}
		return annotationRepository.get(issue);
	}

	/** Whether an issue on the project already has a position with one of the refs in {@code column}. */
	private boolean raisedBefore(Project project, String domainKey, String column, List<String> refs) {
		if (refs.isEmpty()) {
			return false;
		}
		Number count = (Number) entityManager.createNativeQuery("SELECT COUNT(*) FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id"
				+ " JOIN annotations a ON a.id = pi.issue_id"
				+ " WHERE a.grouping_object_id = :project AND p.domain_key = :key"
				+ " AND p." + column + " IN (:refs)")
				.setParameter("project", project.getId()).setParameter("key", domainKey)
				.setParameter("refs", refs).getSingleResult();
		return count.longValue() > 0;
	}
}
