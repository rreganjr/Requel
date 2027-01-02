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
import java.util.Date;
import java.util.List;
import java.util.Set;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.identity.User;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.project.AppliedDomain;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainAddResult;
import com.rreganjr.requel.project.DomainAddResult.Outcome;
import com.rreganjr.requel.project.DomainApplier;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.DomainVersionChangedException;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.impl.AppliedDomainImpl;
import com.rreganjr.requel.project.impl.DomainImpl;
import com.rreganjr.requel.project.impl.ProjectImpl;

/**
 * #516: adds a domain to a project: its base set through {@link DomainBundleCopier} (fragment
 * {@code <version>/base}), its first questions through {@link DomainQuestionRaiser}, and a
 * {@code project_domains} row. Hides and shows domains.
 */
@Component
@Transactional(propagation = Propagation.REQUIRED)
public class DomainApplierImpl implements DomainApplier {

	/** The provenance fragment of a domain's base set, after its version. */
	public static final String BASE_FRAGMENT = "base";

	private final DomainRepository domainRepository;
	private final DomainBundleCopier copier;
	private final DomainQuestionRaiser raiser;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	public DomainApplierImpl(DomainRepository domainRepository, DomainBundleCopier copier,
			DomainQuestionRaiser raiser) {
		this.domainRepository = domainRepository;
		this.copier = copier;
		this.raiser = raiser;
	}

	@Override
	public DomainAddResult add(Project project, String domainKey, Integer expectedVersion, User by)
			throws Exception {
		Domain domain = domainRepository.findDomainByKey(domainKey)
				.orElseThrow(() -> new IllegalArgumentException("No domain has the key '" + domainKey + "'."));
		if (domain.isHidden()) {
			throw new IllegalArgumentException("The domain '" + domainKey
					+ "' is hidden, so it can't be added to a project.");
		}
		if (expectedVersion != null && expectedVersion != domain.getDomainVersion()) {
			throw new DomainVersionChangedException(domain.getName(), expectedVersion,
					domain.getDomainVersion());
		}
		ProjectImpl target = managed(project);
		AppliedDomainImpl applied = find(target, domainKey);
		Integer previous = applied == null ? null : applied.getDomainVersion();
		int version = domain.getDomainVersion();
		if (previous != null && previous == version) {
			return new DomainAddResult(domain.getKey(), domain.getName(), version, previous,
					Outcome.UNCHANGED, 0, 0, 0);
		}
		DomainBundleCopier.CopyResult copy = copier.copy(target, domain, domain.getBaseSet(),
				version + "/" + BASE_FRAGMENT, by);
		// #581: a scenario whose steps differ from the domain's is asked about, not overwritten; on
		// an update every scenario the project has from the domain is checked, since the options it
		// chose aren't copied again.
		List<DomainBundleCopier.DifferingSteps> differing = new ArrayList<>(copy.differing());
		if (previous != null) {
			differing.addAll(copier.differingScenarios(target, domain));
			copier.fillActorKinds(target, domain, by); // #611: for the same reason
			copier.linkExisting(target, domain, by); // #720: and this
		}
		for (DomainBundleCopier.DifferingSteps steps : differing) {
			raiser.raiseDifferingSteps(target, domain, steps, by);
		}
		int raised = 0;
		for (DomainQuestion question : domain.getTopLevelQuestions()) {
			if (raiser.raise(target, domain, question, by) != null) {
				raised++;
			}
		}
		User user = managed(by);
		target = managed(project);
		applied = find(target, domainKey);
		if (applied == null) {
			target.getAppliedDomains().add(new AppliedDomainImpl(domain.getKey(), domain.getName(),
					version, new Date(), user));
		} else {
			applied.setDomainVersion(version);
			applied.setDomainName(domain.getName());
			applied.setAppliedAt(new Date());
			applied.setAppliedBy(user);
		}
		entityManager.flush();
		return new DomainAddResult(domain.getKey(), domain.getName(), version, previous,
				previous == null ? Outcome.ADDED : Outcome.UPDATED, copy.created().size(),
				copy.linked().size(), raised);
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Set<Class<?>> typesAddedBy(String domainKey) {
		return domainRepository.findDomainByKey(domainKey)
				.map(domain -> DomainBundleCopier.typesCreatedBy(domain.getBaseSet())).orElse(Set.of());
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public List<AppliedDomain> appliedDomains(Project project) {
		List<AppliedDomain> domains = new ArrayList<>();
		for (AppliedDomainImpl applied : managed(project).getAppliedDomains()) {
			domains.add(new AppliedDomain(applied.getDomainKey(), applied.getDomainName(),
					applied.getDomainVersion(), applied.getAppliedAt(), applied.getAppliedBy()));
		}
		domains.sort(Comparator.comparing(AppliedDomain::name, String.CASE_INSENSITIVE_ORDER));
		return domains;
	}

	@Override
	public void restore(Project project, AppliedDomain applied) {
		ProjectImpl target = managed(project);
		AppliedDomainImpl existing = find(target, applied.key());
		User user = managed(applied.appliedBy());
		if (existing == null) {
			target.getAppliedDomains().add(new AppliedDomainImpl(applied.key(), applied.name(),
					applied.version(), applied.appliedAt(), user));
		} else {
			existing.setDomainName(applied.name());
			existing.setDomainVersion(applied.version());
			existing.setAppliedAt(applied.appliedAt());
			existing.setAppliedBy(user);
		}
	}

	@Override
	public boolean setHidden(String domainKey, boolean hidden) {
		Domain domain = domainRepository.findDomainByKey(domainKey)
				.orElseThrow(() -> new IllegalArgumentException("No domain has the key '" + domainKey + "'."));
		DomainImpl impl = (DomainImpl) EntityProxyInterceptor.unwrap(domain);
		if (impl.isHidden() == hidden) {
			return false;
		}
		impl.setHidden(hidden);
		entityManager.flush();
		return true;
	}

	/** The user as this persistence context has it; a gateway's may be a detached proxy. */
	private User managed(User user) {
		if (user == null) {
			return null;
		}
		User real = EntityProxyInterceptor.unwrap(user);
		return real.getId() == null ? real
				: entityManager.find(com.rreganjr.requel.user.impl.UserImpl.class, real.getId());
	}

	private ProjectImpl managed(Project project) {
		Project real = EntityProxyInterceptor.unwrap(project);
		return entityManager.find(ProjectImpl.class, real.getId());
	}

	private static AppliedDomainImpl find(ProjectImpl project, String domainKey) {
		for (AppliedDomainImpl applied : project.getAppliedDomains()) {
			if (applied.getDomainKey().equals(domainKey)) {
				return applied;
			}
		}
		return null;
	}
}
