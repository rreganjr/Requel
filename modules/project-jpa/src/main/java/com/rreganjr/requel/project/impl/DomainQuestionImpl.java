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
import java.util.List;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainAnswerField;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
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

/**
 * A question a domain asks (#514). Owned by its domain; a question an option raises also names
 * that option as its parent.
 */
@Entity
@Table(name = "domain_questions")
public class DomainQuestionImpl implements DomainQuestion, Serializable {
	static final long serialVersionUID = 0L;

	private Long id;
	private Domain domain;
	private DomainOption parentOption;
	private int ordinal;
	private String text;
	private IssueSeverity severity;
	private String questionRef;
	private boolean openText;
	private DomainAnswerField answerField;
	private List<DomainOption> options = new ArrayList<>();

	public DomainQuestionImpl(DomainImpl domain, DomainOptionImpl parentOption, int ordinal,
			String text, IssueSeverity severity, String questionRef) {
		this.domain = domain;
		this.parentOption = parentOption;
		this.ordinal = ordinal;
		this.text = text;
		this.severity = severity;
		this.questionRef = questionRef;
		domain.getQuestions().add(this);
		if (parentOption != null) {
			parentOption.getRaisedQuestions().add(this);
		}
	}

	protected DomainQuestionImpl() {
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
	@ManyToOne(targetEntity = DomainImpl.class, fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "domain_id", nullable = false)
	public Domain getDomain() {
		return domain;
	}

	protected void setDomain(Domain domain) {
		this.domain = domain;
	}

	@Override
	@ManyToOne(targetEntity = DomainOptionImpl.class, fetch = FetchType.LAZY)
	@JoinColumn(name = "parent_option_id")
	public DomainOption getParentOption() {
		return parentOption;
	}

	protected void setParentOption(DomainOption parentOption) {
		this.parentOption = parentOption;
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
	@Enumerated(EnumType.STRING)
	@Column(name = "severity", length = 20, nullable = false)
	public IssueSeverity getSeverity() {
		return severity;
	}

	protected void setSeverity(IssueSeverity severity) {
		this.severity = severity;
	}

	@Override
	@Column(name = "question_ref", length = 100)
	public String getQuestionRef() {
		return questionRef;
	}

	protected void setQuestionRef(String questionRef) {
		this.questionRef = questionRef;
	}

	@Override
	@Column(name = "open_text", nullable = false)
	public boolean isOpenText() {
		return openText;
	}

	protected void setOpenText(boolean openText) {
		this.openText = openText;
	}

	@Override
	@Enumerated(EnumType.STRING)
	@Column(name = "answer_field", length = 40)
	public DomainAnswerField getAnswerField() {
		return answerField;
	}

	protected void setAnswerField(DomainAnswerField answerField) {
		this.answerField = answerField;
	}

	/** #647: the question is answered in writing, and the answer fills {@code field}, or nothing when null. */
	public void answeredInWriting(DomainAnswerField field) {
		setOpenText(true);
		setAnswerField(field);
	}

	@Override
	@OneToMany(targetEntity = DomainOptionImpl.class, mappedBy = "question",
			cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
	@OrderBy("ordinal")
	public List<DomainOption> getOptions() {
		return options;
	}

	protected void setOptions(List<DomainOption> options) {
		this.options = options;
	}
}
