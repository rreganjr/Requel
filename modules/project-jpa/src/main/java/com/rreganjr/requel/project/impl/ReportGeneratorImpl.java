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

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlType;

import jakarta.validation.constraints.NotEmpty;

import com.rreganjr.requel.project.EntityKeys;
import com.rreganjr.requel.project.ProjectOrDomain;
import com.rreganjr.requel.project.ReportGenerator;
import com.rreganjr.platform.identity.User;
import com.rreganjr.validator.ValidationLimits;
import jakarta.validation.constraints.Size;

/**
 * Generate a report for the project by transforming the project xml via an
 * xslt.
 * 
 * @author ron
 */
@Entity
@Table(name = "reports", uniqueConstraints = {
		@UniqueConstraint(columnNames = { "projectordomain_id", "name" }),
		@UniqueConstraint(name = "uk_reports_entity_key", columnNames = { "projectordomain_id",
				"entity_key" }) })
@XmlRootElement(name = "report", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "report", namespace = "http://www.rreganjr.com/requel")
public class ReportGeneratorImpl extends AbstractTextEntity implements ReportGenerator, KeyHolder {
	static final long serialVersionUID = 0L;

	/**
	 * @param projectOrDomain
	 * @param createdBy
	 * @param name
	 * @param text
	 */
	public ReportGeneratorImpl(ProjectOrDomain projectOrDomain, User createdBy, String name,
			String text) {
		super(projectOrDomain, createdBy, name, text);
	}

	private String builtinKey;
	private String entityKey;

	/** #648: the key the report is cited and linked by, as {@link AbstractKeyedEntity} has. */
	@Override
	@Column(name = "entity_key", length = EntityKeys.MAX_LENGTH, updatable = false)
	@XmlAttribute(name = "key")
	public String getEntityKey() {
		return entityKey;
	}

	@Override
	public void setEntityKey(String entityKey) {
		this.entityKey = entityKey;
	}

	@PrePersist
	protected void assignEntityKey() {
		KeyHolder.assignKey(this);
	}

	/**
	 * Issue #275: see {@link ReportGenerator#getBuiltinKey()}. Exported as the {@code builtin}
	 * attribute so an import keeps the link to the bundled template.
	 */
	@Override
	@Column(name = "builtin_key", length = 64, nullable = true)
	@XmlAttribute(name = "builtin", required = false)
	public String getBuiltinKey() {
		return builtinKey;
	}

	public void setBuiltinKey(String builtinKey) {
		this.builtinKey = builtinKey;
	}

	protected ReportGeneratorImpl() {
		super();
		// for reflection (hibernate, jaxb, etc.)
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
		return "RPT_" + getId();
	}

	@Override
	@Transient
	public String getDescription() {
		return "Report Generator: " + getName();
	}

	@Override
	public int compareTo(ReportGenerator o) {
		return getName().compareToIgnoreCase(o.getName());
	}
}
