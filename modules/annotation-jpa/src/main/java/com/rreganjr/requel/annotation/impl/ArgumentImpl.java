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

import com.rreganjr.platform.identity.User;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Version;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;
import jakarta.xml.bind.annotation.adapters.XmlAdapter;
import jakarta.xml.bind.annotation.adapters.XmlJavaTypeAdapter;

import com.rreganjr.requel.annotation.Argument;
import com.rreganjr.requel.annotation.ArgumentPositionSupportLevel;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.user.impl.UserImpl;
/**
 * @author ron
 */
@Entity
@Table(name = "arguments")
@XmlRootElement(name = "argument", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "argument", namespace = "http://www.rreganjr.com/requel")
public class ArgumentImpl implements Argument, Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private Position position;
	private String text;
	private ArgumentPositionSupportLevel supportLevel;
	private User createdBy;
	private Date dateCreated = new Date();
	// start at 1 so hibernate recognizes the new
	// instance as the initial value and not stale.
	private int version = 1;

	/**
	 * @param position
	 * @param text
	 * @param supportLevel
	 * @param createdBy
	 */
	public ArgumentImpl(Position position, String text, ArgumentPositionSupportLevel supportLevel,
			User createdBy) {
		setPosition(position);
		setText(text);
		setSupportLevel(supportLevel);
		setCreatedBy(createdBy);
		setDateCreated(new Date());
	}

	protected ArgumentImpl() {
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

	@Version
	@Override
	public int getVersion() {
		return version;
	}

	protected void setVersion(int version) {
		this.version = version;
	}

	@XmlTransient
	@ManyToOne(targetEntity = PositionImpl.class, cascade = { CascadeType.MERGE,
			CascadeType.PERSIST, CascadeType.REFRESH }, optional = false)
	public Position getPosition() {
		return position;
	}

	protected void setPosition(Position position) {
		this.position = position;
	}

	@Lob
	@XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
	public String getText() {
		return text;
	}

	public void setText(String text) {
		this.text = text;
	}

	@XmlAttribute(name = "supportLevel")
	public ArgumentPositionSupportLevel getSupportLevel() {
		return supportLevel;
	}

	public void setSupportLevel(ArgumentPositionSupportLevel supportLevel) {
		this.supportLevel = supportLevel;
	}

    @XmlIDREF()
    @XmlAttribute(name = "createdBy")
    // #323: no REFRESH cascade up to the user - a refresh reloads the entity and what it owns,
    // nothing above it (the user's roles reach every project the user is on).
    @ManyToOne(targetEntity = UserImpl.class, cascade = { CascadeType.PERSIST }, optional = false)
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
	 * By date, creator and text. Two different arguments never compare as 0, even when all three are
	 * the same: two people can write "I agree." (#703).
	 */
	@Override
	public int compareTo(Argument o) {
		if (this == o) {
			return 0;
		}
		ArgumentImpl other = (ArgumentImpl) o;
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
	 * The same argument: the same instance, or two with the same id (an entity and its proxy, say),
	 * as for annotations (#607). Compared by text, a second person's "I agree." was the first one's:
	 * it was saved, but nobody saw it, and an export left it out (#703).
	 */
	@Override
	public boolean equals(Object obj) {
		if (this == obj) {
			return true;
		}
		if (!(obj instanceof ArgumentImpl other)) {
			return false;
		}
		return getId() != null && getId().equals(other.getId());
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
		private static final String prefix = "ARG_";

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
}
