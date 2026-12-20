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

import java.io.Serializable;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;

/**
 * One answer to a domain question (#514). Its bundle is stored as (type, id) rows in
 * {@code domain_option_entities}; the questions it raises are owned by the domain and point back
 * here, so this side doesn't cascade to them.
 */
@Entity
@Table(name = "domain_options")
public class DomainOptionImpl implements DomainOption, Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private DomainQuestion question;
	private int ordinal;
	private String text;
	private String optionRef;
	private Set<BundleEntry> bundleEntries = new HashSet<>();
	private List<DomainQuestion> raisedQuestions = new ArrayList<>();

	public DomainOptionImpl(DomainQuestionImpl question, int ordinal, String text, String optionRef) {
		this.question = question;
		this.ordinal = ordinal;
		this.text = text;
		this.optionRef = optionRef;
		question.getOptions().add(this);
	}

	protected DomainOptionImpl() {
		// for hibernate
	}

	@Override
	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	public Long getId() {
		return id;
	}

	protected void setId(Long id) {
		this.id = id;
	}

	@Override
	@ManyToOne(targetEntity = DomainQuestionImpl.class, fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "question_id", nullable = false)
	public DomainQuestion getQuestion() {
		return question;
	}

	protected void setQuestion(DomainQuestion question) {
		this.question = question;
	}

	@Override
	@Column(name = "ordinal", nullable = false)
	public int getOrdinal() {
		return ordinal;
	}

	protected void setOrdinal(int ordinal) {
		this.ordinal = ordinal;
	}

	@Override
	@Lob
	@Column(name = "text", nullable = false)
	public String getText() {
		return text;
	}

	protected void setText(String text) {
		this.text = text;
	}

	@Override
	@Column(name = "option_ref", length = 100)
	public String getOptionRef() {
		return optionRef;
	}

	public void setOptionRef(String optionRef) {
		this.optionRef = optionRef;
	}

	@ElementCollection(fetch = FetchType.LAZY)
	@CollectionTable(name = "domain_option_entities", joinColumns = @JoinColumn(name = "option_id"))
	protected Set<BundleEntry> getBundleEntries() {
		return bundleEntries;
	}

	protected void setBundleEntries(Set<BundleEntry> bundleEntries) {
		this.bundleEntries = bundleEntries;
	}

	@Override
	@Transient
	public Set<DomainBundleMember> getBundle() {
		Set<DomainBundleMember> bundle = new LinkedHashSet<>();
		for (BundleEntry entry : bundleEntries) {
			bundle.add(new DomainBundleMember(entry.getEntityType(), entry.getEntityId()));
		}
		return bundle;
	}

	public void addToBundle(DomainBundleMember member) {
		bundleEntries.add(new BundleEntry(member.entityType(), member.entityId()));
	}

	@Override
	@OneToMany(targetEntity = DomainQuestionImpl.class, mappedBy = "parentOption",
			fetch = FetchType.LAZY)
	@OrderBy("ordinal")
	public List<DomainQuestion> getRaisedQuestions() {
		return raisedQuestions;
	}

	protected void setRaisedQuestions(List<DomainQuestion> raisedQuestions) {
		this.raisedQuestions = raisedQuestions;
	}

	/**
	 * A row of {@code domain_option_entities}.
	 */
	@Embeddable
	public static class BundleEntry implements Serializable {
		static final long serialVersionUID = 0L;

		private DomainBundleMember.DomainEntityType entityType;
		private Long entityId;

		public BundleEntry(DomainBundleMember.DomainEntityType entityType, Long entityId) {
			this.entityType = entityType;
			this.entityId = entityId;
		}

		protected BundleEntry() {
			// for hibernate
		}

		@Enumerated(EnumType.STRING)
		@Column(name = "entity_type", length = 20, nullable = false)
		public DomainBundleMember.DomainEntityType getEntityType() {
			return entityType;
		}

		protected void setEntityType(DomainBundleMember.DomainEntityType entityType) {
			this.entityType = entityType;
		}

		@Column(name = "entity_id", nullable = false)
		public Long getEntityId() {
			return entityId;
		}

		protected void setEntityId(Long entityId) {
			this.entityId = entityId;
		}

		@Override
		public boolean equals(Object o) {
			return o instanceof BundleEntry other && entityType == other.entityType
					&& java.util.Objects.equals(entityId, other.entityId);
		}

		@Override
		public int hashCode() {
			return java.util.Objects.hash(entityType, entityId);
		}
	}
}
