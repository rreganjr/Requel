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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresAll;
import com.rreganjr.platform.command.AuthorizationRequirement.RequiresStakeholderPermission;
import com.rreganjr.platform.identity.User;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.impl.command.ResolveIssueCommandImpl;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.impl.UseDomainStepsPosition;
import com.rreganjr.requel.project.impl.domain.DomainBundleCopier;
import com.rreganjr.validator.EntityValidationException;

/**
 * #581: resolves "the domain has different steps for this scenario" with
 * {@link UseDomainStepsPosition}: gives the scenario the issue is on the steps of the loaded
 * domain's scenario of the position's name ({@link DomainBundleCopier#replaceSteps}), then
 * resolves the issue. Refused, with nothing changed, when the domain isn't loaded or no longer has
 * the scenario.
 *
 * <p>
 * Needs {@code Annotation[Edit]}, as any resolve does, {@code Scenario[Edit]}, and
 * {@code Actor[Edit]} for a named actor the project may lack.
 */
@Controller("resolveIssueWithUseDomainStepsPositionCommandImpl")
@Scope("prototype")
public class ResolveIssueWithUseDomainStepsPositionCommandImpl extends ResolveIssueCommandImpl {

	private final DomainRepository domainRepository;
	private final DomainBundleCopier copier;

	@Autowired
	public ResolveIssueWithUseDomainStepsPositionCommandImpl(CommandHandler commandHandler,
			AnnotationCommandFactory annotationCommandFactory, AnnotationRepository repository,
			DomainRepository domainRepository, DomainBundleCopier copier) {
		super(commandHandler, annotationCommandFactory, repository);
		this.domainRepository = domainRepository;
		this.copier = copier;
	}

	private UseDomainStepsPosition stepsPosition() {
		return (UseDomainStepsPosition) org.hibernate.Hibernate
				.unproxy(EntityProxyInterceptor.unwrap(getPosition()));
	}

	@Override
	public void execute() throws Exception {
		validate();
		UseDomainStepsPosition position = stepsPosition();
		Issue issue = getRepository().get(getIssue());
		Domain domain = domainRepository.findDomainByKey(position.getDomainKey())
				.orElseThrow(() -> refused("the domain '" + position.getDomainKey()
						+ "' isn't loaded, so its steps can't be used"));
		Scenario source = domainScenario(domain, position.getDomainScenarioName());
		Scenario target = scenarioOf(issue);
		User by = getRepository().get(getEditedBy());
		copier.replaceSteps(getProject(), domain, target, source, by);
		super.execute();
	}

	/** The loaded domain's scenario of this name. */
	private static Scenario domainScenario(Domain domain, String name) {
		for (ProjectOrDomainEntity entity : domain.getProjectEntities()) {
			Object real = org.hibernate.Hibernate.unproxy(EntityProxyInterceptor.unwrap(entity));
			if (real instanceof Scenario scenario && scenario.getName() != null
					&& scenario.getName().equalsIgnoreCase(name)) {
				return scenario;
			}
		}
		throw refused("the domain '" + domain.getKey() + "' version " + domain.getDomainVersion()
				+ " has no scenario \"" + name + "\"");
	}

	/** The scenario the issue is on. */
	private Scenario scenarioOf(Issue issue) {
		for (Annotatable annotatable : issue.getAnnotatables()) {
			if (org.hibernate.Hibernate.unproxy(annotatable) instanceof Scenario scenario) {
				return scenario;
			}
		}
		throw refused("issue " + issue.getId() + " isn't on a scenario");
	}

	private static EntityValidationException refused(String message) {
		return EntityValidationException.validationFailed(Issue.class, "positionId", message);
	}

	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new RequiresAll(List.of(super.getAuthorizationRequirement(),
				new RequiresStakeholderPermission(Scenario.class, "Edit"),
				new RequiresStakeholderPermission(Actor.class, "Edit")));
	}
}
