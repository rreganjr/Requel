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
import java.util.Set;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.validator.ValidationLimits;

/**
 * Issue #582: a solution element (Flyway V58, {@code solution_elements}). The tree is the
 * {@code parent_id} self-reference; {@code children} is its inverse and cascades nothing: the
 * delete command removes a subtree deepest first, and no REFRESH cascades upward. Exported nested,
 * each element with its children, under the project's {@code solutionElements}.
 */
@Entity
@Table(name = "solution_elements", uniqueConstraints = {
		@UniqueConstraint(name = "uk_solution_elements_entity_key", columnNames = {
				"projectordomain_id", "entity_key" }) })
@XmlRootElement(name = "solutionElement", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "solutionElement", namespace = "http://www.rreganjr.com/requel")
public class SolutionElementImpl extends AbstractKeyedEntity implements SolutionElement, Taggable {
	static final long serialVersionUID = 0L;

	private SolutionElementKind kind;
	private SolutionElement parent;
	private Set<SolutionElement> children = new HashSet<>();
	private String technology;
	private boolean external;

	public SolutionElementImpl(ProjectOrDomain projectOrDomain, User createdBy, String name,
			String text, SolutionElementKind kind, SolutionElement parent) {
		super(projectOrDomain, createdBy, name, text);
		this.kind = kind;
		this.parent = parent;
	}

	protected SolutionElementImpl() {
		// for hibernate
	}

	@Override
	@Column(nullable = false)
	@NotEmpty(message = "a name is required.")
	@XmlElement(name = "name", namespace = "http://www.rreganjr.com/requel")
	@Size(max = ValidationLimits.ARTIFACT_NAME_MAX, message = ValidationLimits.LENGTH_MESSAGE)
	public String getName() {
		return super.getName();
	}

	// JAXB sets the name through this, as for the other entities.
	@Override
	public void setName(String name) {
		super.setName(name);
	}

	@Transient
	@XmlID
	@XmlAttribute(name = "id")
	public String getXmlId() {
		return "SEL_" + getId();
	}

	@Override
	@Transient
	public String getDescription() {
		return (kind != null ? kind.name().charAt(0) + kind.name().substring(1).toLowerCase() : "Element")
				+ ": " + getName();
	}

	@Override
	@Enumerated(EnumType.STRING)
	@Column(name = "kind", length = 16, nullable = false, updatable = false)
	@XmlAttribute(name = "kind", required = true)
	public SolutionElementKind getKind() {
		return kind;
	}

	protected void setKind(SolutionElementKind kind) {
		this.kind = kind;
	}

	@Override
	@XmlTransient
	@ManyToOne(targetEntity = SolutionElementImpl.class, fetch = FetchType.LAZY)
	@JoinColumn(name = "parent_id")
	public SolutionElement getParent() {
		return parent;
	}

	/** For Hibernate and the move command. */
	public void setParent(SolutionElement parent) {
		this.parent = parent;
	}

	@Override
	@XmlTransient
	@OneToMany(targetEntity = SolutionElementImpl.class, mappedBy = "parent", fetch = FetchType.LAZY)
	public Set<SolutionElement> getChildren() {
		return children;
	}

	protected void setChildren(Set<SolutionElement> children) {
		this.children = children;
	}

	/** The children for the export, by name, each with its own children nested. */
	@Transient
	@XmlElement(name = "solutionElement", type = SolutionElementImpl.class,
			namespace = "http://www.rreganjr.com/requel")
	public java.util.List<SolutionElement> getExportChildren() {
		return children.stream().sorted(BY_NAME).toList();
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
	@Column(name = "is_external", nullable = false)
	@XmlAttribute(name = "external")
	public boolean isExternal() {
		return external;
	}

	@Override
	public void setExternal(boolean external) {
		this.external = external;
	}

	/**
	 * #645: by id, or the same object until it has one. The inherited name and project would make two
	 * elements of one name in different places equal, and a set would keep only the first.
	 */
	@Override
	public boolean equals(Object obj) {
		return this == obj || (obj instanceof SolutionElementImpl other && getId() != null
				&& getId().equals(other.getId()));
	}

	@Override
	public int hashCode() {
		return super.hashCode();
	}

	@Override
	public int compareTo(SolutionElement o) {
		return BY_NAME.compare(this, o);
	}
}
