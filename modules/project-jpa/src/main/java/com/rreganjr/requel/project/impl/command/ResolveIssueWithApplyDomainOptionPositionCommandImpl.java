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

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresAll;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.validator.EntityValidationException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.impl.command.ResolveIssueCommandImpl;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.impl.ApplyDomainOptionPosition;
import com.rreganjr.requel.project.impl.domain.DomainBundleCopier;
import com.rreganjr.requel.project.impl.domain.DomainQuestionRaiser;

/**
 * #515: resolves a domain question with one of its options: copies the option's bundle into the
 * project ({@link DomainBundleCopier}), raises the option's follow-on questions
 * ({@link DomainQuestionRaiser}), then resolves the issue.
 *
 * <p>
 * The option is the loaded domain's option with the position's ref. When a later version than
 * the question's was loaded since, the option is used if it still matches: by its id, or, for an
 * option named by its place in the file, by its place and its question's and its own text.
 * Otherwise the resolve is refused and nothing changes.
 *
 * <p>
 * Needs {@code Annotation[Edit]}, as any resolve does, and {@code Edit} on each type the bundle
 * may create, checked before anything changes.
 */
@Controller("resolveIssueWithApplyDomainOptionPositionCommandImpl")
@Scope("prototype")
public class ResolveIssueWithApplyDomainOptionPositionCommandImpl extends ResolveIssueCommandImpl {

	private final DomainRepository domainRepository;
	private final DomainBundleCopier copier;
	private final DomainQuestionRaiser raiser;

	@Autowired
	public ResolveIssueWithApplyDomainOptionPositionCommandImpl(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory, AnnotationRepository repository,
			DomainRepository domainRepository, DomainBundleCopier copier, DomainQuestionRaiser raiser) {
		super(commandHandler, annotationCommandFactory, repository);
		this.domainRepository = domainRepository;
		this.copier = copier;
		this.raiser = raiser;
	}

	private ApplyDomainOptionPosition applyPosition() {
		return (ApplyDomainOptionPosition) org.hibernate.Hibernate
				.unproxy(com.rreganjr.repository.jpa.EntityProxyInterceptor.unwrap(getPosition()));
	}

	@Override
	public void execute() throws Exception {
		validate();
		ApplyDomainOptionPosition position = applyPosition();
		Issue issue = getRepository().get(getIssue());
		Domain domain = domainRepository.findDomainByKey(position.getDomainKey())
				.orElseThrow(() -> refused("the domain '" + position.getDomainKey()
						+ "' isn't loaded, so its option can't be applied"));
		DomainOption option = option(domain, position, issue);
		Project project = getProject();
		User by = getRepository().get(getEditedBy());

		DomainBundleCopier.CopyResult copy = copier.copy(project, domain, option.getBundle(),
				domain.getDomainVersion() + "/" + option.getOptionRef(), by);
		// #581: scenarios the project already had, with other steps, are asked about
		for (DomainBundleCopier.DifferingSteps steps : copy.differing()) {
			raiser.raiseDifferingSteps(project, domain, steps, by);
		}
		List<DomainQuestion> raised = new ArrayList<>(option.getRaisedQuestions());
		raised.sort(Comparator.comparingInt(DomainQuestion::getOrdinal));
		for (DomainQuestion question : raised) {
			raiser.raise(project, domain, question, by);
		}
		super.execute();
	}

	/** The loaded domain's option the position names, refusing one that no longer matches. */
	private DomainOption option(Domain domain, ApplyDomainOptionPosition position, Issue issue) {
		String ref = position.getOptionRef();
		DomainOption option = domainRepository.findOption(domain.getKey(), ref).orElse(null);
		int raisedFrom = position.getDomainVersion() == null ? domain.getDomainVersion()
				: position.getDomainVersion();
		if (option == null) {
			throw refused(changed(domain, raisedFrom, position) + " has no option '" + ref + "'");
		}
		boolean byPlace = ref != null && ref.contains("/");
		if (raisedFrom != domain.getDomainVersion() && byPlace
				&& (!Objects.equals(option.getText(), position.getText())
						|| !Objects.equals(option.getQuestion().getText(), issue.getText()))) {
			throw refused(changed(domain, raisedFrom, position) + " asks a different question or"
					+ " offers a different answer at " + ref + " (\"" + option.getText() + "\")");
		}
		return option;
	}

	private static String changed(Domain domain, int raisedFrom, ApplyDomainOptionPosition position) {
		return "the question was raised from the domain '" + domain.getKey() + "' version "
				+ raisedFrom + ", and the loaded version " + domain.getDomainVersion()
				+ (raisedFrom == domain.getDomainVersion() ? "" : " (the answer was \""
						+ position.getText() + "\")");
	}

	private static EntityValidationException refused(String message) {
		return EntityValidationException.validationFailed(Issue.class, "positionId", message);
	}

	/**
	 * {@code Annotation[Edit]}, and {@code Edit} on each type the option's bundle may create, so
	 * an option that adds goals is refused, before anything changes, to someone without
	 * {@code Goal[Edit]}.
	 */
	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		AuthorizationRequirement resolve = super.getAuthorizationRequirement();
		if (getPosition() == null) {
			return resolve;
		}
		ApplyDomainOptionPosition position = applyPosition();
		List<DomainBundleMember> members = new ArrayList<>();
		for (DomainBundleMember.DomainEntityType type : domainRepository
				.findOptionBundleTypes(position.getDomainKey(), position.getOptionRef())) {
			members.add(new DomainBundleMember(type, 0L));
		}
		List<AuthorizationRequirement> all = new ArrayList<>();
		all.add(resolve);
		for (Class<?> type : DomainBundleCopier.typesCreatedBy(members)) {
			all.add(new RequiresStakeholderPermission(type, "Edit"));
		}
		return all.size() == 1 ? resolve : new RequiresAll(all);
	}
}
