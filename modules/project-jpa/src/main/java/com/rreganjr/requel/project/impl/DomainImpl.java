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
package com.rreganjr.requel.project.impl;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.ProjectOrDomainEntity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Transient;
import jakarta.xml.bind.annotation.XmlTransient;

/**
 * A domain (#514), in {@code pods} beside projects. Its key and content version come from its
 * file; {@code pods.version} stays the optimistic lock. Its questions are all owned here, the ones
 * an option raises included, so one cascade persists and removes the tree.
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.project.impl.DomainImpl")
@XmlTransient
public class DomainImpl extends AbstractProjectOrDomain implements Domain {
	static final long serialVersionUID = 0L;

	/** The longest domain key: lowercase words joined by hyphens. */
	public static final int KEY_MAX = 100;

	private String key;
	private Integer domainVersion;
	private List<DomainQuestion> questions = new ArrayList<>();
	private Boolean hidden = Boolean.FALSE;

	public DomainImpl(String key, int domainVersion, String name, User createdBy) {
		super(DomainImpl.class.getName(), name, createdBy);
		setDomainKey(key);
		setDomainVersion(domainVersion);
	}

	protected DomainImpl() {
		// for hibernate
	}

	@Override
	@Transient
	public String getDescription() {
		return "Domain: " + getName();
	}

	@Override
	@Transient
	public String getKey() {
		return key;
	}

	/** Mapped under another name: {@code key} is a word in JPQL. */
	@Column(name = "domain_key", length = KEY_MAX, unique = true)
	protected String getDomainKey() {
		return key;
	}

	protected void setDomainKey(String key) {
		this.key = key;
	}

	@Column(name = "domain_version")
	protected Integer getDomainVersionColumn() {
		return domainVersion;
	}

	protected void setDomainVersionColumn(Integer domainVersion) {
		this.domainVersion = domainVersion;
	}

	@Override
	@Transient
	public int getDomainVersion() {
		return domainVersion == null ? 0 : domainVersion;
	}

	public void setDomainVersion(int domainVersion) {
		this.domainVersion = domainVersion;
	}

	@Override
	@OneToMany(targetEntity = DomainQuestionImpl.class, mappedBy = "domain",
			cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
	public List<DomainQuestion> getQuestions() {
		return questions;
	}

	protected void setQuestions(List<DomainQuestion> questions) {
		this.questions = questions;
	}

	@Override
	@Transient
	public List<DomainQuestion> getTopLevelQuestions() {
		List<DomainQuestion> top = new ArrayList<>();
		for (DomainQuestion question : getQuestions()) {
			if (question.getParentOption() == null) {
				top.add(question);
			}
		}
		top.sort(Comparator.comparingInt(DomainQuestion::getOrdinal));
		return top;
	}

	@Override
	@Transient
	public boolean isHidden() {
		return Boolean.TRUE.equals(hidden);
	}

	/** #516: projects share pods, and leave the column at its default. */
	@Column(name = "domain_hidden")
	protected Boolean getHiddenColumn() {
		return hidden;
	}

	protected void setHiddenColumn(Boolean hidden) {
		this.hidden = hidden;
	}

	public void setHidden(boolean hidden) {
		this.hidden = hidden;
	}

	@Override
	@Transient
	public Set<DomainBundleMember> getBaseSet() {
		Set<DomainBundleMember> bundled = new HashSet<>();
		for (DomainQuestion question : getQuestions()) {
			for (DomainOption option : question.getOptions()) {
				bundled.addAll(option.getBundle());
			}
		}
		Set<DomainBundleMember> base = new LinkedHashSet<>();
		List<ProjectOrDomainEntity> entities = new ArrayList<>();
		entities.addAll(getGlossaryTerms());
		entities.addAll(getActors());
		entities.addAll(getGoals());
		entities.addAll(getStories());
		entities.addAll(getScenarios());
		entities.addAll(getUseCases());
		entities.addAll(getStakeholders()); // #645
		entities.addAll(getSolutionElements());
		entities.addAll(getModelRelationships());
		for (ProjectOrDomainEntity entity : entities) {
			DomainBundleMember.DomainEntityType.of(entity).ifPresent(type -> {
				DomainBundleMember member = new DomainBundleMember(type, entity.getId());
				if (!bundled.contains(member)) {
					base.add(member);
				}
			});
		}
		return base;
	}
}
