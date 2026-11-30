/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025, 2026 Ron Regan Jr. All Rights Reserved.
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

import java.util.Comparator;
import java.util.Set;
import java.util.TreeSet;

import org.hibernate.annotations.SortNatural;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UseCase;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import jakarta.validation.constraints.NotEmpty;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;

/**
 * @author ron
 */
@Entity
@Table(name = "usecases", uniqueConstraints = {
		@UniqueConstraint(columnNames = { "projectordomain_id", "name" }),
		@UniqueConstraint(name = "uk_usecases_entity_key", columnNames = { "projectordomain_id",
				"entity_key" }) })
@XmlRootElement(name = "usecase", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "usecase", namespace = "http://www.rreganjr.com/requel")
public class UseCaseImpl extends AbstractKeyedEntity implements UseCase, Taggable {
	static final long serialVersionUID = 0L;

	private Actor primaryActor;
	private Set<Goal> goals = new TreeSet<>();
	private Set<Actor> actors = new TreeSet<>();
	private Set<Story> stories = new TreeSet<>();
	private Scenario scenario;
	private Set<Scenario> additionalScenarios = new TreeSet<>(Comparator.comparing(Scenario::getName, Comparator.nullsLast(Comparator.naturalOrder())));

	/**
	 * Create a use case.
	 * 
	 * @param projectOrDomain
	 * @param primaryActor
	 * @param createdBy
	 * @param name
	 * @param text -
	 *            short text description\
	 * @param scenario
	 */
	public UseCaseImpl(ProjectOrDomain projectOrDomain, Actor primaryActor, User createdBy,
			String name, String text, Scenario scenario) {
		super(projectOrDomain, createdBy, name, text);
		setPrimaryActor(primaryActor);
		setScenario(scenario);
		projectOrDomain.getUseCases().add(this);
	}

	protected UseCaseImpl() {
		// for hibernate
	}

	@Override
	@Column(nullable = false, unique = false)
	@NotEmpty(message = "a unique name is required.")
	@XmlElement(name = "name", namespace = "http://www.rreganjr.com/requel")
	@Size(max = ValidationLimits.ARTIFACT_NAME_MAX, message = ValidationLimits.LENGTH_MESSAGE)
	public String getName() {
		return super.getName();
	}

	// hack for JAXB to set the name, for some reason it won't use the inherited
	// method.
	@Override
	public void setName(String name) {
		super.setName(name);
	}

	/**
	 * @see com.rreganjr.requel.project.ProjectOrDomainEntity#getXmlId()
	 */
	@Transient
	@XmlID
	@XmlAttribute(name = "id")
	@Override
	public String getXmlId() {
		return "UC_" + getId();
	}

	/**
	 * @see com.rreganjr.platform.domain.Describable#getDescription()
	 */
	@XmlTransient
	@Transient
	@Override
	public String getDescription() {
		// TODO Auto-generated method stub
		return "UseCase: " + getName();
	}

	/**
	 * @see com.rreganjr.requel.project.UseCase#getPrimaryActor()
	 */
	@XmlIDREF
	@XmlElement(name = "primaryActorRef", type = ActorImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToOne(targetEntity = ActorImpl.class, cascade = { CascadeType.MERGE, CascadeType.PERSIST,
			CascadeType.REFRESH }, optional = false)
	@Override
	public Actor getPrimaryActor() {
		return primaryActor;
	}

	/**
	 * @param primaryActor
	 */
	public void setPrimaryActor(Actor primaryActor) {
		this.primaryActor = primaryActor;
	}

	/**
	 * @see com.rreganjr.requel.project.GoalContainer#getGoals()
	 */
	@Override
	@XmlElementWrapper(name = "goals", namespace = "http://www.rreganjr.com/requel")
	@XmlIDREF
	@XmlElement(name = "goalRef", type = GoalImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToMany(targetEntity = GoalImpl.class, cascade = { CascadeType.MERGE, CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "usecase_goals", joinColumns = { @JoinColumn(name = "usecase_id") }, inverseJoinColumns = { @JoinColumn(name = "goal_id") })
	@SortNatural
	public Set<Goal> getGoals() {
		return goals;
	}

	protected void setGoals(Set<Goal> goals) {
		this.goals = goals;
	}

	/**
	 * @see com.rreganjr.requel.project.ActorContainer#getActors()
	 */
	@Override
	@XmlElementWrapper(name = "actors", namespace = "http://www.rreganjr.com/requel")
	@XmlIDREF
	@XmlElement(name = "actorRef", type = ActorImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToMany(targetEntity = ActorImpl.class, cascade = { CascadeType.MERGE, CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "usecase_actors", joinColumns = { @JoinColumn(name = "usecase_id") }, inverseJoinColumns = { @JoinColumn(name = "actor_id") })
	@SortNatural
	public Set<Actor> getActors() {
		return actors;
	}

	protected void setActors(Set<Actor> actors) {
		this.actors = actors;
	}

	/**
	 * @see com.rreganjr.requel.project.StoryContainer#getStories()
	 */
	@Override
	@XmlElementWrapper(name = "stories", namespace = "http://www.rreganjr.com/requel")
	@XmlIDREF
	@XmlElement(name = "storyRef", type = StoryImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToMany(targetEntity = StoryImpl.class, cascade = { CascadeType.MERGE, CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "usecase_stories", joinColumns = { @JoinColumn(name = "usecase_id") }, inverseJoinColumns = { @JoinColumn(name = "story_id") })
	@SortNatural
	public Set<Story> getStories() {
		return stories;
	}

	protected void setStories(Set<Story> stories) {
		this.stories = stories;
	}

	/**
	 * 
	 */
	@Override
	@XmlIDREF
	@XmlElement(name = "scenarioRef", type = ScenarioImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToOne(targetEntity = ScenarioImpl.class, cascade = { CascadeType.MERGE,
			CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY)
	public Scenario getScenario() {
		return scenario;
	}

	public void setScenario(Scenario scenario) {
		this.scenario = scenario;
	}

	@Override
	@XmlTransient
	@ManyToMany(targetEntity = ScenarioImpl.class, cascade = { CascadeType.MERGE,
			CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "usecase_scenarios",
			joinColumns = @JoinColumn(name = "usecase_id"),
			inverseJoinColumns = @JoinColumn(name = "scenario_id"))
	public Set<Scenario> getAdditionalScenarios() {
		return additionalScenarios;
	}

	public void setAdditionalScenarios(Set<Scenario> additionalScenarios) {
		this.additionalScenarios = additionalScenarios;
	}

	/**
	 * Issue #275: the additional scenarios in the XML export, which dropped them before (the JPA
	 * property is {@code @XmlTransient}), so an export/import round trip lost them and an emitted
	 * document could not place them under their use case. Sorted by id so the export is stable.
	 */
	@Transient
	@XmlIDREF
	@XmlElementWrapper(name = "additionalScenarios", namespace = "http://www.rreganjr.com/requel")
	@XmlElement(name = "scenarioRef", type = ScenarioImpl.class, namespace = "http://www.rreganjr.com/requel")
	public java.util.List<Scenario> getExportAdditionalScenarios() {
		java.util.List<Scenario> sorted = new java.util.ArrayList<>(getAdditionalScenarios());
		sorted.sort(java.util.Comparator.comparing(Scenario::getId,
				java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())));
		return sorted;
	}

	public void setExportAdditionalScenarios(java.util.List<Scenario> scenarios) {
		// export only: the streaming import reads additionalScenarios itself
	}

	@Override
	public int compareTo(UseCase o) {
		return getName().compareToIgnoreCase(o.getName());
	}

}
