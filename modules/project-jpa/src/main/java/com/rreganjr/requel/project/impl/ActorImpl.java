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
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;

import jakarta.persistence.DiscriminatorType;

import org.hibernate.annotations.AnyDiscriminator;
import org.hibernate.annotations.AnyDiscriminatorValue;
import org.hibernate.annotations.AnyKeyJavaClass;
import org.hibernate.annotations.ManyToAny;
import org.hibernate.annotations.SortComparator;
import org.hibernate.annotations.SortNatural;
import jakarta.validation.constraints.NotEmpty;
import org.xml.sax.SAXException;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.requel.project.ActorContainer;
import com.rreganjr.requel.project.ActorKind;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;
/**
 * @author ron
 */
@Entity
@Table(name = "actors", uniqueConstraints = {
		@UniqueConstraint(columnNames = { "projectordomain_id", "name" }),
		@UniqueConstraint(name = "uk_actors_entity_key", columnNames = { "projectordomain_id",
				"entity_key" }) })
@XmlRootElement(name = "actor", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "actor", namespace = "http://www.rreganjr.com/requel")
public class ActorImpl extends AbstractKeyedEntity implements Actor, Taggable {
	static final long serialVersionUID = 0L;

	private Set<ActorContainer> referers = new TreeSet<ActorContainer>(ActorContainer.COMPARATOR);
	private Set<Goal> goals = new TreeSet<Goal>();
	private ActorKind chosenKind;

	/**
	 * @param projectOrDomain
	 * @param createdBy
	 * @param name
	 * @param description
	 */
	public ActorImpl(ProjectOrDomain projectOrDomain, User createdBy, String name,
			String description) {
		super(projectOrDomain, createdBy, name, description);
	}

	protected ActorImpl() {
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

	@Transient
	@XmlID
	@XmlAttribute(name = "id")
	public String getXmlId() {
		return "ACT_" + getId();
	}

	@Override
	@Transient
	@XmlTransient
	public ActorKind getKind() {
		return chosenKind == null ? ActorKind.PERSON : chosenKind;
	}

	@Override
	@Enumerated(EnumType.STRING)
	@Column(name = "kind", length = 16)
	@XmlAttribute(name = "kind")
	public ActorKind getChosenKind() {
		return chosenKind;
	}

	public void setChosenKind(ActorKind chosenKind) {
		this.chosenKind = chosenKind;
	}

	@Transient
	public String getDescription() {
		return "Actor: " + getName();
	}

	@XmlTransient
	@Column(name = "actorcontainer_type", length = 255, nullable = false)
	@ManyToAny(fetch = FetchType.LAZY)
	@AnyDiscriminator(DiscriminatorType.STRING)
	@AnyDiscriminatorValue(discriminator = "com.rreganjr.requel.project.Project", entity = ProjectImpl.class)
	@AnyDiscriminatorValue(discriminator = "com.rreganjr.requel.project.UseCase", entity = UseCaseImpl.class)
	@AnyDiscriminatorValue(discriminator = "com.rreganjr.requel.project.Goal", entity = GoalImpl.class)
	@AnyDiscriminatorValue(discriminator = "com.rreganjr.requel.project.Story", entity = StoryImpl.class)
	@AnyKeyJavaClass(Long.class)
	@JoinTable(
			name = "actor_actorcontainers",
			joinColumns = @JoinColumn(name = "actor_id"),
			inverseJoinColumns = @JoinColumn(name = "actorcontainer_id")
	)
	@SortComparator(ActorContainer.ActorContainerComparator.class)
	public Set<ActorContainer> getReferers() {
		return referers;
	}

	protected void setReferers(Set<ActorContainer> referers) {
		this.referers = referers;
	}

	@Override
	@XmlElementWrapper(name = "goals", namespace = "http://www.rreganjr.com/requel")
	@XmlIDREF
	@XmlElement(name = "goalRef", type = GoalImpl.class, namespace = "http://www.rreganjr.com/requel")
	@ManyToMany(targetEntity = GoalImpl.class, cascade = { CascadeType.PERSIST, CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "actor_goals", joinColumns = { @JoinColumn(name = "actor_id") }, inverseJoinColumns = { @JoinColumn(name = "goal_id") })
	@SortNatural
	public Set<Goal> getGoals() {
		return goals;
	}

	protected void setGoals(Set<Goal> goals) {
		this.goals = goals;
	}

	@Override
	public int compareTo(Actor o) {
		return getName().compareToIgnoreCase(o.getName());
	}
}
