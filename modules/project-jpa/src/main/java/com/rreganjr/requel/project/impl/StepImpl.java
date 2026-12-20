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

import java.util.Set;
import java.util.TreeSet;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorColumn;
import jakarta.persistence.DiscriminatorType;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Inheritance;
import jakarta.persistence.InheritanceType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;
import jakarta.xml.bind.annotation.adapters.XmlAdapter;
import jakarta.xml.bind.annotation.adapters.XmlJavaTypeAdapter;

import org.hibernate.annotations.SortNatural;
import jakarta.validation.constraints.NotEmpty;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.Step;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;

/**
 * @author ron
 */
@Entity
@Table(name = "scenarios", uniqueConstraints = {
		@UniqueConstraint(columnNames = { "projectordomain_id", "name" }),
		@UniqueConstraint(name = "uk_scenarios_entity_key", columnNames = { "projectordomain_id",
				"entity_key" }) })
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "type", discriminatorType = DiscriminatorType.STRING, length = 255)
@DiscriminatorValue(value = "com.rreganjr.requel.project.Step")
@XmlRootElement(name = "step", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "step", namespace = "http://www.rreganjr.com/requel")
public class StepImpl extends AbstractKeyedEntity implements Step {
	static final long serialVersionUID = 0L;

	private ScenarioType scenarioType = ScenarioType.Primary;
	private Set<Scenario> usedBy = new TreeSet<Scenario>();
	private String type;
	private ActorRole actorRole;
	private Actor actor;

	/**
	 * @param projectOrDomain
	 * @param createdBy
	 * @param name
	 * @param text
	 * @param scenarioType
	 */
	public StepImpl(ProjectOrDomain projectOrDomain, User createdBy, String name, String text,
			ScenarioType scenarioType) {
		this(Step.class.getName(), projectOrDomain, createdBy, name, text, scenarioType);
	}

	protected StepImpl(String type, ProjectOrDomain projectOrDomain, User createdBy, String name,
			String text, ScenarioType scenarioType) {
		super(projectOrDomain, createdBy, name, text);
		setInstanceType(type);
		setType(scenarioType);
	}

	protected StepImpl() {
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

	// access to the descriminator
	@Column(name = "type", insertable = false, updatable = false)
	protected String getInstanceType() {
		return type;
	}

	protected void setInstanceType(String type) {
		this.type = type;
	}

	@Override
	@XmlTransient
	@ManyToMany(targetEntity = ScenarioImpl.class, cascade = { CascadeType.MERGE,
			CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY, mappedBy = "steps")
	//@JoinTable(name = "scenario_steps", joinColumns = { @JoinColumn(name = "step_id") }, inverseJoinColumns = { @JoinColumn(name = "scenario_id") })
	@SortNatural
	public Set<Scenario> getUsingScenarios() {
		return usedBy;
	}

	protected void setUsingScenarios(Set<Scenario> usedBy) {
		this.usedBy = usedBy;
	}

	@Override
	@Enumerated(EnumType.STRING)
	@XmlAttribute(name = "scenarioType")
	@Column(name = "scenario_type")
	@XmlJavaTypeAdapter(ScenarioTypeAdapter.class)
	public ScenarioType getType() {
		return scenarioType;
	}

	public void setType(ScenarioType scenarioType) {
		this.scenarioType = scenarioType;
	}

	/**
	 * #468: who does the step; null when its wording names the actor.
	 */
	@Override
	@Enumerated(EnumType.STRING)
	@Column(name = "actor_role", length = 32)
	@XmlAttribute(name = "actorRole")
	public ActorRole getActorRole() {
		return actorRole;
	}

	@Override
	public void setActorRole(ActorRole actorRole) {
		this.actorRole = actorRole;
		if (actorRole != ActorRole.NAMED) {
			this.actor = null;
		}
	}

	/**
	 * #468: the actor a NAMED step names. No cascade: deleting the actor turns its steps back into
	 * plain wording first (DeleteActorCommandImpl).
	 */
	@Override
	@ManyToOne(targetEntity = ActorImpl.class, fetch = FetchType.LAZY)
	@JoinColumn(name = "actor_id")
	@XmlIDREF
	@XmlElement(name = "actorRef", type = ActorImpl.class, namespace = "http://www.rreganjr.com/requel")
	public Actor getActor() {
		return actor;
	}

	@Override
	public void setActor(Actor actor) {
		this.actor = actor;
		if (actor != null) {
			this.actorRole = ActorRole.NAMED;
		}
	}

	/**
	 * @see com.rreganjr.requel.project.ProjectOrDomainEntity#getXmlId()
	 */
	@Transient
	@XmlID
	@XmlAttribute(name = "id")
	@Override
	public String getXmlId() {
		// TODO Auto-generated method stub
		return "SCN_" + getId();
	}

	@Override
	@Transient
	@XmlTransient
	public String getDescription() {
		// TODO Auto-generated method stub
		return "Step: " + getName();
	}

	@Override
	public int compareTo(Step o) {
		return getName().compareToIgnoreCase(o.getName());
	}


	/**
	 * This class is used by JAXB to convert the ScenarioType of a Scenario into
	 * a string for an attribute in the xml file and the reverse when
	 * unmartialling.
	 * 
	 * @author ron
	 */
	@XmlTransient
	public static class ScenarioTypeAdapter extends XmlAdapter<String, ScenarioType> {

		@Override
		public ScenarioType unmarshal(String typeString) throws Exception {
			return ScenarioType.valueOf(typeString);
		}

		@Override
		public String marshal(ScenarioType type) throws Exception {
			return type.toString();
		}
	}
}
