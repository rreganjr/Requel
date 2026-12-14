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
package com.rreganjr.requel.annotation.impl;

import java.io.Serializable;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import org.hibernate.annotations.Any;
import org.hibernate.annotations.AnyDiscriminator;
import org.hibernate.annotations.AnyKeyJavaClass;
import org.hibernate.annotations.ManyToAny;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.user.impl.UserImpl;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorColumn;
import jakarta.persistence.DiscriminatorType;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Inheritance;
import jakarta.persistence.InheritanceType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Index;
import jakarta.persistence.JoinTable;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Temporal;
import jakarta.persistence.TemporalType;
import jakarta.persistence.Transient;
import jakarta.persistence.Version;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlID;
import jakarta.xml.bind.annotation.XmlIDREF;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;
import jakarta.xml.bind.annotation.adapters.XmlAdapter;
import jakarta.xml.bind.annotation.adapters.XmlJavaTypeAdapter;

/**
 * @author ron
 */
@Entity
@Table(name = "annotations")
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "annotation_type", discriminatorType = DiscriminatorType.STRING, length = 255)
@XmlType(namespace = "http://www.rreganjr.com/requel")
public abstract class AbstractAnnotation implements Annotation, Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private Object groupingObject;
	private String text;
	private String type;
	private Set<Annotatable> annotatables = new HashSet<>();
	private java.util.List<Object> exportStaleOn;
	// private Set<Annotation> annotations = new TreeSet<Annotation>();
	private User createdBy;
	private Date dateCreated = new Date();
	private String source;
	private String assistantIdempotencyKey;
	private int version = 1; // start at 1 so hibernate recognizes the new

	// instance as the initial value and not stale.

	protected AbstractAnnotation(String type, Object groupingObject, String text, User createdBy) {
		setType(type);
		setGroupingObject(groupingObject);
		setText(text);
		setCreatedBy(createdBy);
		setDateCreated(new Date());
	}

	protected AbstractAnnotation() {
		// for hibernate
	}

	/**
	 * Issue #275: export-only. The entities this annotation is stale on (#270: the entity changed
	 * since the finding behind it was raised), written as the {@code staleOn} IDREFS attribute and
	 * omitted when there are none. Set by the export for the length of one marshal; never read on
	 * import, because staleness is always derived.
	 */
	@Transient
	@XmlAttribute(name = "staleOn", required = false)
	@XmlIDREF
	public java.util.List<Object> getExportStaleOn() {
		return exportStaleOn == null || exportStaleOn.isEmpty() ? null : exportStaleOn;
	}

	public void setExportStaleOn(java.util.List<Object> exportStaleOn) {
		this.exportStaleOn = exportStaleOn;
	}

	@Override
	@Transient
	public String getDescription() {
		return getTypeName() + ":" + getId();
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

	@Column(name = "annotation_type", insertable = false, updatable = false)
	protected String getType() {
		return type;
	}

	protected void setType(String type) {
		this.type = type;
	}

	/**
	 * @return An object used as the "owner" of a group of annotations.
	 */
    @Column(name = "grouping_object_type", length = 255)
    @Any(optional = false)
    @AnyDiscriminator(DiscriminatorType.STRING)
    @AnyKeyJavaClass(Long.class)
	@JoinColumn(name = "grouping_object_id")
	@XmlTransient
	public Object getGroupingObject() {
		return groupingObject;
	}

	/**
	 * Set the object used as the "owner" of a group of annotations.
	 * 
	 * @param groupingObject
	 */
	// this needs to be public for JAXB import
	public void setGroupingObject(Object groupingObject) {
		this.groupingObject = groupingObject;
	}

	@Version
	@Override
	public int getVersion() {
		return version;
	}

	protected void setVersion(int version) {
		this.version = version;
	}

	/**
	 * @return the entity that is annotated by this annotation.
	 */
	// TODO: it would be better if this wasn't dependent on the classes being
	// mapped.
    @Column(name = "annotatable_type", length = 255, nullable = false)
    @ManyToAny(fetch = FetchType.LAZY)
    @AnyDiscriminator(DiscriminatorType.STRING)
    @AnyKeyJavaClass(Long.class)
	@JoinTable(name = "annotation_annotatable",
			joinColumns = @JoinColumn(name = "annotation_id"),
			inverseJoinColumns = @JoinColumn(name = "annotatable_id"),
			// #247: mirrors Flyway V16 so schema-generated (H2) databases match MySQL. Deletes by
			// annotated entity (DELETE ... WHERE annotatable_id = ?) must be index-range scans;
			// without this they full-scan and X-lock the whole join table under InnoDB.
			indexes = @Index(name = "idx_annotation_annotatable_annotatable",
					columnList = "annotatable_id, annotatable_type")
	)
	public Set<Annotatable> getAnnotatables() {
		return annotatables;
	}

	protected void setAnnotatables(Set<Annotatable> annotatables) {
		this.annotatables = annotatables;
	}

	@Lob
	@XmlElement(name = "text", namespace = "http://www.rreganjr.com/requel")
	public String getText() {
		return text;
	}

	public void setText(String text) {
		this.text = text;
	}

	/**
	 * Orders unsaved instances, which have no id to tell them apart: two notes or issues with the
	 * same text are still two annotations until they are saved (#607). Not mapped; property access
	 * maps only the getters.
	 */
	private static final AtomicLong UNSAVED_ORDER = new AtomicLong();
	private final transient long unsavedOrder = UNSAVED_ORDER.incrementAndGet();

	/**
	 * By type, then text, so a set of annotations reads in a stable order. Two different
	 * annotations never compare as 0, even with the same type and text (#607): saved ones fall
	 * back to their ids, and an unsaved one sorts after saved ones and in the order it was made.
	 * An import builds every annotation unsaved, and a position's issues are a sorted set, so
	 * comparing by text alone kept only one of each run of same-text issues on a shared position.
	 */
	@Override
	public int compareTo(Annotation o) {
		if (this == o) {
			return 0;
		}
		AbstractAnnotation other = (AbstractAnnotation) o;
		int compare = Comparator.nullsFirst(Comparator.<String> naturalOrder())
				.compare(getType(), other.getType());
		if (compare != 0) {
			return compare;
		}
		compare = Comparator.nullsFirst(Comparator.<String> naturalOrder())
				.compare(getText(), other.getText());
		if (compare != 0) {
			return compare;
		}
		Long id = getId();
		Long otherId = other.getId();
		if (id != null && otherId != null) {
			return id.compareTo(otherId);
		}
		if (id != null) {
			return -1;
		}
		if (otherId != null) {
			return 1;
		}
		return Long.compare(unsavedOrder, other.unsavedOrder);
	}

	private Integer tmpHashCode = null;

	@Override
	public int hashCode() {
		final int prime = 31;
		if (tmpHashCode == null) {
			if (getId() != null) {
				tmpHashCode = getId().hashCode();
			} else {
				int result = 1;
				result = prime * result + ((getType() == null) ? 0 : getType().hashCode());
				result = prime * result + ((getText() == null) ? 0 : getText().hashCode());
				tmpHashCode = Integer.valueOf(result);
			}
		}
		return tmpHashCode.intValue();
	}

	/**
	 * The same annotation: the same instance, or two with the same id (an entity and its proxy,
	 * say). Annotations share one table, so an id names one annotation whatever its type. Two
	 * unsaved annotations are never equal, whatever their text (#607); before, any two with the
	 * same text were, and a set kept only one of them.
	 */
	@Override
	public boolean equals(Object obj) {
		if (this == obj) {
			return true;
		}
		if (!(obj instanceof AbstractAnnotation other)) {
			return false;
		}
		Long id = getId();
		return id != null && id.equals(other.getId());
	}

	// #323: no REFRESH cascade up to the user - a refresh reloads the entity and what it owns,
	// nothing above it (the user's roles reach every project the user is on).
	@ManyToOne(targetEntity = UserImpl.class, cascade = { CascadeType.PERSIST }, optional = false)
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

	/**
	 * Provenance label for this annotation: {@code "HUMAN"} (or {@code null}) for
	 * user-created annotations, {@code "ASSISTANT:<assistantId>"} for ones created
	 * by the assistant result applicator. Drives source labeling in the UI and the
	 * "untouched" detection used by assistant finding cleanup, without joining the
	 * assistant tables. DB-only (not part of the project XML schema).
	 */
	@Column(name = "source", length = 100)
	@XmlTransient
	public String getSource() {
		return source;
	}

	public void setSource(String source) {
		this.source = source;
	}

	/**
	 * Duplicates the {@code AssistantFinding} idempotency key on the annotation row
	 * for fast reverse lookup (finding -> annotation) and source labeling.
	 * {@code null} for human-created annotations. DB-only (not part of the project
	 * XML schema).
	 */
	@Column(name = "assistant_idempotency_key", length = 255)
	@XmlTransient
	public String getAssistantIdempotencyKey() {
		return assistantIdempotencyKey;
	}

	public void setAssistantIdempotencyKey(String assistantIdempotencyKey) {
		this.assistantIdempotencyKey = assistantIdempotencyKey;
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
	 * This class is used by JAXB to convert the id of an entity into an xml id
	 * string that will be distinct from other entity xml id strings by the use
	 * of a prefix.
	 * 
	 * @author ron
	 */
	@XmlTransient
	protected static class IdAdapter extends XmlAdapter<String, Long> {
		private static final String prefix = "ANN_";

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
