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

import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlType;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.project.DomainAnswerField;

/**
 * #647: the written answer to a domain's open-text question raised as an issue on a project. It is
 * there from the start, so that the issue is known by the domain's key and the question's id, and
 * says what the answer fills as the version it was raised from had it. Resolving the issue with it
 * makes its text the answer and, when the answer filled an item's field, records that item's key,
 * which an export and a restore keep.
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition")
@XmlRootElement(name = "answerDomainQuestionPosition", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "answerDomainQuestionPosition", namespace = "http://www.rreganjr.com/requel")
public class AnswerDomainQuestionPosition extends PositionImpl {
	static final long serialVersionUID = 0L;

	private String domainKey;
	private Integer domainVersion;
	private String questionRef;
	private DomainAnswerField answerField;
	private String itemKey;

	public AnswerDomainQuestionPosition(String text, User createdBy, String domainKey,
			Integer domainVersion, String questionRef, DomainAnswerField answerField) {
		super(AnswerDomainQuestionPosition.class.getName(), text, createdBy);
		setDomainKey(domainKey);
		setDomainVersion(domainVersion);
		setQuestionRef(questionRef);
		setAnswerField(answerField);
	}

	protected AnswerDomainQuestionPosition() {
		super();
		// for hibernate
	}

	@Column(name = "domain_key", length = 100)
	@XmlAttribute(name = "domainKey")
	public String getDomainKey() {
		return domainKey;
	}

	public void setDomainKey(String domainKey) {
		this.domainKey = domainKey;
	}

	/** The version of the domain the question was raised from. */
	@Column(name = "domain_version")
	@XmlAttribute(name = "domainVersion")
	public Integer getDomainVersion() {
		return domainVersion;
	}

	public void setDomainVersion(Integer domainVersion) {
		this.domainVersion = domainVersion;
	}

	@Column(name = "domain_question_ref", length = 100)
	@XmlAttribute(name = "questionRef")
	public String getQuestionRef() {
		return questionRef;
	}

	public void setQuestionRef(String questionRef) {
		this.questionRef = questionRef;
	}

	/** What the answer fills, or null when it is only kept with the question. */
	@Enumerated(EnumType.STRING)
	@Column(name = "domain_answer_field", length = 40)
	@XmlAttribute(name = "fills")
	public DomainAnswerField getAnswerField() {
		return answerField;
	}

	public void setAnswerField(DomainAnswerField answerField) {
		this.answerField = answerField;
	}

	/** The key of the item the answer filled, or null. */
	@Column(name = "domain_answer_item_key", length = 9)
	@XmlAttribute(name = "itemKey")
	public String getItemKey() {
		return itemKey;
	}

	public void setItemKey(String itemKey) {
		this.itemKey = itemKey;
	}
}
