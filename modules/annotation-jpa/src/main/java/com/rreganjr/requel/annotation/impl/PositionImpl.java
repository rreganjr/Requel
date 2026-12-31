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
package com.rreganjr.requel.annotation.impl;

import java.io.Serializable;
import java.util.Comparator;
import java.util.Date;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;

import com.rreganjr.platform.identity.User;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorColumn;
import jakarta.persistence.DiscriminatorType;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Inheritance;
import jakarta.persistence.InheritanceType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Version;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlElementRef;
import jakarta.xml.bind.annotation.XmlElementWrapper;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;
import jakarta.xml.bind.annotation.adapters.XmlAdapter;
import jakarta.xml.bind.annotation.adapters.XmlJavaTypeAdapter;


import com.rreganjr.requel.annotation.Argument;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Position;

import com.rreganjr.requel.user.impl.UserImpl;

/**
 * @author ron
 */
@Entity
@Table(name = "positions")
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "position_type", discriminatorType = DiscriminatorType.STRING, length = 255)
@DiscriminatorValue(value = "com.rreganjr.requel.annotation.impl.PositionImpl")
@XmlRootElement(name = "position", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "position", namespace = "http://www.rreganjr.com/requel")
public class PositionImpl implements Position, Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private String type;
	private Set<Issue> issues = new TreeSet<Issue>();
	private String text;
	private Set<Argument> arguments = new TreeSet<Argument>();
	private User createdBy;
	private Date dateCreated = new Date();
	// start at 1 so hibernate recognizes the new
	// instance as the initial value and not stale.
	private int version = 1;

	/**
	 * @param text
	 * @param createdBy
	 */
	public PositionImpl(String text, User createdBy) {
		this(PositionImpl.class.getName(), text, createdBy);
	}

	/**
	 * Create a new position for the issue with the supplied text and the user.
	 * 
	 * @param type -
	 *            the class name of the issue used as the type discriminator in
	 *            the database.
	 * @param text
	 * @param createdBy
	 */
	protected PositionImpl(String type, String text, User createdBy) {
		setType(type);
		setText(text);
		setCreatedBy(createdBy);
		setDateCreated(new Date());
	}

	protected PositionImpl() {
		// for hibernate
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@XmlID
	@XmlAttribute(name = "id")
	@XmlJavaTypeAdapter(IdAdapter.class)
	public Long getId() {
		return id;
	}

	protected void setId(Long id) {
		this.id = id;
	}

	@Column(name = "position_type", insertable = false, updatable = false)
	public String getType() {
		return type;
	}

	protected void setType(String type) {
		this.type = type;
	}

	@Version
	@Override
	public int getVersion() {
		return version;
	}

	protected void setVersion(int version) {
		this.version = version;
	}

	@XmlTransient
	@ManyToMany(targetEntity = IssueImpl.class, cascade = { CascadeType.MERGE, CascadeType.PERSIST,
			CascadeType.REFRESH }, fetch = FetchType.LAZY)
	@JoinTable(name = "position_issue", joinColumns = { @JoinColumn(name = "position_id") }, inverseJoinColumns = { @JoinColumn(name = "issue_id") })
	public Set<Issue> getIssues() {
		return issues;
	}

	protected void setIssues(Set<Issue> issues) {
		this.issues = issues;
	}

	@Lob
	@XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
	public String getText() {
		return text;
	}

	public void setText(String text) {
		this.text = text;
	}

	@XmlElementWrapper(name = "arguments", namespace = "http://www.rreganjr.com/requel")
	@XmlElementRef(type = ArgumentImpl.class)
	@OneToMany(targetEntity = ArgumentImpl.class, mappedBy = "position", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
	public Set<Argument> getArguments() {
		return arguments;
	}

	protected void setArguments(Set<Argument> arguments) {
		this.arguments = arguments;
	}

	@Override
	public void resolveIssue(Issue issue, User resolvedByUser) throws Exception {
		issue.resolve(this, resolvedByUser);
	}

	@Override
	public void resolveAllIssue(User resolvedByUser) throws Exception {
		for (Issue issue : getIssues()) {
			issue.resolve(this, resolvedByUser);
		}
	}

    // #323: no REFRESH cascade up to the user - a refresh reloads the entity and what it owns,
    // nothing above it (the user's roles reach every project the user is on).
    @ManyToOne(targetEntity = UserImpl.class, optional = false)
    @XmlIDREF()
    @XmlAttribute(name = "createdBy")
    public User getCreatedBy() {
        return createdBy;
    }

	protected void setCreatedBy(User createdBy) {
		this.createdBy = createdBy;
	}

    @XmlAttribute(name = "dateCreated")
    @Column(updatable = false)
    @Temporal(TemporalType.TIMESTAMP)
    public Date getDateCreated() {
		return dateCreated;
	}

	protected void setDateCreated(Date dateCreated) {
		this.dateCreated = dateCreated;
	}

	/** Not mapped: property access maps only the getters. */
	private final transient long unsavedOrder = UnsavedOrder.next();

	/**
	 * By date, creator and text. Two different positions never compare as 0, even when all three are
	 * the same: an import makes every "Yes" at once, for the same user (#703).
	 */
	@Override
	public int compareTo(Position o) {
		if (this == o) {
			return 0;
		}
		PositionImpl other = (PositionImpl) o;
		int compare = Comparator.nullsFirst(Comparator.<Date> naturalOrder())
				.compare(getDateCreated(), other.getDateCreated());
		if (compare != 0) {
			return compare;
		}
		compare = Comparator.nullsFirst(Comparator.<User> naturalOrder())
				.compare(getCreatedBy(), other.getCreatedBy());
		if (compare != 0) {
			return compare;
		}
		compare = Comparator.nullsFirst(Comparator.<String> naturalOrder())
				.compare(getText(), other.getText());
		if (compare != 0) {
			return compare;
		}
		return UnsavedOrder.compare(getId(), unsavedOrder, other.getId(), other.unsavedOrder);
	}

	private Integer tmpHashCode = null;

	@Override
	public int hashCode() {
		if (tmpHashCode == null) {
			tmpHashCode = getId() != null ? getId().hashCode() : Objects.hashCode(getText());
		}
		return tmpHashCode.intValue();
	}

	/**
	 * The same position: the same instance, or two with the same id (an entity and its proxy, say),
	 * as for annotations (#607). Compared by text, the "Yes" of one question was the "Yes" of
	 * another, and an export kept only one of them (#703). A project's positions are still shared
	 * by text where a command looks for one to reuse, which is a query.
	 */
	@Override
	public boolean equals(Object obj) {
		if (this == obj) {
			return true;
		}
		if (!(obj instanceof PositionImpl other)) {
			return false;
		}
		return getId() != null && getId().equals(other.getId());
	}

	/**
	 * This is for JAXB to patchup the type
	 * 
	 * @see com.rreganjr.requel.utils.jaxb.UnmarshallerListener
	 */
	public void beforeUnmarshal() {
		setType(getClass().getName());
	}

	/**
	 * This is for JAXB to patchup the parent/child relationship.
	 * 
	 * @param userRepository
	 */
	/**
	 * This class is used by JAXB to convert the id of an entity into an xml id
	 * string that will be distinct from other entity xml id strings by the use
	 * of a prefix.
	 * 
	 * @author ron
	 */
	@XmlTransient
	public static class IdAdapter extends XmlAdapter<String, Long> {
		private static final String prefix = "POS_";

		@Override
		public Long unmarshal(String id) throws Exception {
			return null; // Long.valueOf(id.substring(prefix.length()));
		}

		@Override
		public String marshal(Long id) throws Exception {
			if (id != null) {
				return prefix + id.toString();
			}
			return "";
		}
	}

	/**
	 * Adapter for JAXB to convert interface Position to class PositionImpl and
	 * back.
	 */
	@XmlTransient
	public static class Position2PositionImplAdapter extends XmlAdapter<PositionImpl, Position> {
		private static final String prefix = "POS_";

		@Override
		public Position unmarshal(PositionImpl entity) throws Exception {
			return entity;
		}

		@Override
		public PositionImpl marshal(Position entity) throws Exception {
			return (PositionImpl) entity;
		}
	}
}
