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

import java.util.HashSet;
import java.util.List;
import java.util.Set;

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
import jakarta.validation.constraints.Size;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ModelRelationshipEnds;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.validator.ValidationLimits;

/**
 * Issue #583: a relationship (Flyway V59, {@code model_relationships}). Each end is two nullable
 * foreign keys, one to {@code actors} and one to {@code solution_elements}, exactly one set, so
 * the database keeps both ends real. The name is derived from the ends ("Customer → Web App")
 * and not stored. Exported under the project's {@code relationships}, the ends as the ids of the
 * actor or element.
 */
@Entity
@Table(name = "model_relationships", uniqueConstraints = {
		@UniqueConstraint(name = "uk_model_relationships_entity_key", columnNames = {
				"projectordomain_id", "entity_key" }) })
@XmlRootElement(name = "relationship", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "relationship", namespace = "http://www.rreganjr.com/requel")
public class ModelRelationshipImpl extends AbstractKeyedEntity implements ModelRelationship, Taggable {
	static final long serialVersionUID = 0L;

	private Actor fromActor;
	private SolutionElement fromElement;
	private Actor toActor;
	private SolutionElement toElement;
	private String technology;
	private Set<UseCase> useCases = new HashSet<>();

	public ModelRelationshipImpl(ProjectOrDomain projectOrDomain, User createdBy,
			ProjectOrDomainEntity from, ProjectOrDomainEntity to, String text) {
		super(projectOrDomain, createdBy, null, text);
		if (from instanceof Actor actor) {
			this.fromActor = actor;
		} else {
			this.fromElement = (SolutionElement) from;
		}
		if (to instanceof Actor actor) {
			this.toActor = actor;
		} else {
			this.toElement = (SolutionElement) to;
		}
	}

	protected ModelRelationshipImpl() {
		// for hibernate
	}

	/**
	 * #609: new ends, for a swap or a changed end; the caller has checked them against the end
	 * rules. The key, description, technology and cited use cases stay.
	 */
	public void changeEnds(ProjectOrDomainEntity from, ProjectOrDomainEntity to) {
		this.fromActor = from instanceof Actor actor ? actor : null;
		this.fromElement = from instanceof Actor ? null : (SolutionElement) from;
		this.toActor = to instanceof Actor actor ? actor : null;
		this.toElement = to instanceof Actor ? null : (SolutionElement) to;
	}

	/**
	 * Derived from the ends, never stored. The ends are fetched with the relationship so the name
	 * reads outside a session too; a detached copy whose ends weren't loaded reads by its id.
	 */
	@Override
	@Transient
	@XmlTransient
	public String getName() {
		ProjectOrDomainEntity from = getFrom();
		ProjectOrDomainEntity to = getTo();
		if (from == null || to == null) {
			return super.getName();
		}
		try {
			return ModelRelationshipEnds.label(from, to);
		} catch (org.hibernate.LazyInitializationException e) {
			return "Relationship " + getId();
		}
	}

	@Transient
	@XmlID
	@XmlAttribute(name = "id")
	public String getXmlId() {
		return "REL_" + getId();
	}

	@Override
	@Transient
	public String getDescription() {
		return "Relationship: " + getName();
	}

	@Override
	@Transient
	@XmlTransient
	public ProjectOrDomainEntity getFrom() {
		return fromActor != null ? fromActor : fromElement;
	}

	@Override
	@Transient
	@XmlTransient
	public ProjectOrDomainEntity getTo() {
		return toActor != null ? toActor : toElement;
	}

	/** The id of the actor or element the arrow starts at, for the export. */
	@Transient
	@XmlAttribute(name = "from", required = true)
	public String getXmlFrom() {
		ProjectOrDomainEntity from = getFrom();
		return from == null ? null : from.getXmlId();
	}

	/** The id of the actor or element the arrow points to, for the export. */
	@Transient
	@XmlAttribute(name = "to", required = true)
	public String getXmlTo() {
		ProjectOrDomainEntity to = getTo();
		return to == null ? null : to.getXmlId();
	}

	/*
	 * #585: the end columns are not updatable=false. An import inserts a relationship before the
	 * elements it points at have ids, and Hibernate fills the key in by a later UPDATE; with
	 * updatable=false that UPDATE never ran and the import lost every element end. The ends still
	 * can't change: EditModelRelationship refuses it, and the setters are not public.
	 */
	@XmlTransient
	@ManyToOne(targetEntity = ActorImpl.class, fetch = FetchType.EAGER)
	@JoinColumn(name = "from_actor_id")
	public Actor getFromActor() {
		return fromActor;
	}

	protected void setFromActor(Actor fromActor) {
		this.fromActor = fromActor;
	}

	@XmlTransient
	@ManyToOne(targetEntity = SolutionElementImpl.class, fetch = FetchType.EAGER)
	@JoinColumn(name = "from_element_id")
	public SolutionElement getFromElement() {
		return fromElement;
	}

	protected void setFromElement(SolutionElement fromElement) {
		this.fromElement = fromElement;
	}

	@XmlTransient
	@ManyToOne(targetEntity = ActorImpl.class, fetch = FetchType.EAGER)
	@JoinColumn(name = "to_actor_id")
	public Actor getToActor() {
		return toActor;
	}

	protected void setToActor(Actor toActor) {
		this.toActor = toActor;
	}

	@XmlTransient
	@ManyToOne(targetEntity = SolutionElementImpl.class, fetch = FetchType.EAGER)
	@JoinColumn(name = "to_element_id")
	public SolutionElement getToElement() {
		return toElement;
	}

	protected void setToElement(SolutionElement toElement) {
		this.toElement = toElement;
	}

	@Override
	@Column(name = "technology", length = 255)
	@Size(max = 255, message = ValidationLimits.LENGTH_MESSAGE)
	@XmlElement(name = "technology", namespace = "http://www.rreganjr.com/requel")
	public String getTechnology() {
		return technology;
	}

	@Override
	public void setTechnology(String technology) {
		this.technology = technology;
	}

	@Override
	@XmlTransient
	@ManyToMany(targetEntity = UseCaseImpl.class, fetch = FetchType.LAZY)
	@JoinTable(name = "model_relationship_use_cases",
			joinColumns = @JoinColumn(name = "relationship_id"),
			inverseJoinColumns = @JoinColumn(name = "use_case_id"))
	public Set<UseCase> getUseCases() {
		return useCases;
	}

	protected void setUseCases(Set<UseCase> useCases) {
		this.useCases = useCases;
	}

	/** The use cases for the export, by name. */
	@Transient
	@XmlIDREF
	@XmlElementWrapper(name = "useCases", namespace = "http://www.rreganjr.com/requel")
	@XmlElement(name = "useCaseRef", type = UseCaseImpl.class, namespace = "http://www.rreganjr.com/requel")
	public List<UseCase> getExportUseCases() {
		return useCases.stream()
				.sorted(java.util.Comparator.comparing(UseCase::getName,
						java.util.Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
				.toList();
	}

	/**
	 * #645: by id, or the same object until it has one. The name is made of the ends' names, which two
	 * relationships share when their ends have the same name in different places.
	 */
	@Override
	public boolean equals(Object obj) {
		return this == obj || (obj instanceof ModelRelationshipImpl other && getId() != null
				&& getId().equals(other.getId()));
	}

	@Override
	public int hashCode() {
		return super.hashCode();
	}

	@Override
	public int compareTo(ModelRelationship o) {
		return BY_ENDS.compare(this, o);
	}
}
