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
package com.rreganjr.requel.project.impl;

import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import jakarta.persistence.*;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;

import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.platform.identity.User;

import org.hibernate.annotations.ListIndexBase;

/**
 * @author ron
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.project.Scenario")
@XmlRootElement(name = "scenario", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "scenario", namespace = "http://www.rreganjr.com/requel")
public class ScenarioImpl extends StepImpl implements Scenario, Taggable {
	static final long serialVersionUID = 0L;

	private List<Step> steps = new ArrayList<>();
	private Set<UseCase> usedByUseCases = new TreeSet<>();
	private Set<com.rreganjr.requel.project.Story> realizedStories = new java.util.HashSet<>();

	/**
	 * Create a scenario.
	 * 
	 * @param projectOrDomain
	 * @param createdBy
	 * @param name
	 * @param text -
	 *            short text description
	 * @param scenarioType
	 */
	public ScenarioImpl(ProjectOrDomain projectOrDomain, User createdBy, String name, String text,
			ScenarioType scenarioType) {
		super(Scenario.class.getName(), projectOrDomain, createdBy, name, text, scenarioType);
		projectOrDomain.getScenarios().add(this);
	}

	protected ScenarioImpl() {
		// for hibernate
	}

	// hack Hibernate can't find projectOrDomain through inheritance but needs
	// them for "mappedBy"
	// for AbstractProjectOrDomain.scenarios
	@Override
	@XmlTransient
	@ManyToOne(targetEntity = AbstractProjectOrDomain.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, optional = false)
	@JoinColumn(name = "", insertable = false, updatable = false)
	public ProjectOrDomain getProjectOrDomain() {
		return super.getProjectOrDomain();
	}

	@Override
	protected void setProjectOrDomain(ProjectOrDomain projectOrDomain) {
		super.setProjectOrDomain(projectOrDomain);
	}

	/**
	 * @see com.rreganjr.platform.domain.Describable#getDescription()
	 */
	@XmlTransient
	@Transient
	@Override
	public String getDescription() {
		return "Scenario: " + getName();
	}

	@Override
	@XmlTransient
	@OneToMany(targetEntity = UseCaseImpl.class, cascade = { CascadeType.MERGE,
			CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "scenario")
	public Set<UseCase> getUsingUseCases() {
		return usedByUseCases;
	}

	protected void setUsingUseCases(Set<UseCase> usingUseCases) {
		this.usedByUseCases = usingUseCases;
	}

	/** #578: the stories this scenario realizes (the inverse of {@link StoryImpl#getScenarios()}). */
	@Override
	@XmlTransient
	@ManyToMany(targetEntity = StoryImpl.class, mappedBy = "scenarios", fetch = FetchType.LAZY)
	public Set<com.rreganjr.requel.project.Story> getRealizedStories() {
		return realizedStories;
	}

	protected void setRealizedStories(Set<com.rreganjr.requel.project.Story> realizedStories) {
		this.realizedStories = realizedStories;
	}

	/**
	 * #501: a scenario's approval covers its steps too: editing a step's text flags an approved
	 * scenario as changed since approval. The steps' text follows the name and text, in order.
	 */
	@Override
	protected String reviewFingerprintSource() {
		StringBuilder source = new StringBuilder(super.reviewFingerprintSource());
		for (Step step : getSteps()) {
			source.append(FINGERPRINT_SEPARATOR).append(nullToEmpty(step.getText()));
		}
		return source.toString();
	}

	@Override
	@XmlElementWrapper(name = "steps", namespace = "http://www.rreganjr.com/requel")
	@XmlIDREF
	@XmlElement(name = "stepRef", type = StepImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToMany(targetEntity = StepImpl.class, cascade = { CascadeType.MERGE, CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "scenario_steps", joinColumns = { @JoinColumn(name = "scenario_id") }, inverseJoinColumns = { @JoinColumn(name = "step_id") })
	@OrderColumn(name = "step_index") @ListIndexBase()
	public List<Step> getSteps() {
		return steps;
	}

	protected void setSteps(List<Step> steps) {
		this.steps = steps;
	}

	/**
	 * Internal helper for import to add a step.
	 */
	public void addStep(Step step) {
		if (step == null) {
			return;
		}
		steps.add(step);
	}

	@Override
	public boolean usesStep(Step stepToFind) {
		if (this.equals(stepToFind)) {
			return true;
		}
		Deque<Scenario> scenariosToExamine = new LinkedList<Scenario>();
		scenariosToExamine.add(this);
		while (!scenariosToExamine.isEmpty()) {
			Scenario scenario = scenariosToExamine.pop();
			for (Step step : scenario.getSteps()) {
				if (stepToFind.equals(step)) {
					return true;
				}
				if (step instanceof Scenario) {
					scenariosToExamine.add((Scenario) step);
				}
			}
		}
		return false;
	}

}
