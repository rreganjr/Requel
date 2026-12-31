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

import java.util.ArrayList;
import java.util.List;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.impl.PositionImpl;
import com.rreganjr.requel.project.StepMerge;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.DiscriminatorValue;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Transient;
import jakarta.xml.bind.annotation.XmlAttribute;
import jakarta.xml.bind.annotation.XmlElement;
import jakarta.xml.bind.annotation.XmlRootElement;
import jakarta.xml.bind.annotation.XmlTransient;
import jakarta.xml.bind.annotation.XmlType;

/**
 * #613: a position that makes several merges of a scenario's steps in one go, each as a
 * {@link MergeStepsPosition} makes its one. The merges are in step order. Three steps in a row
 * that become one are two merges, the second expecting the name the first one gives.
 */
@Entity
@DiscriminatorValue(value = "com.rreganjr.requel.project.impl.MergeAllStepsPosition")
@XmlRootElement(name = "mergeAllStepsPosition", namespace = "http://www.rreganjr.com/requel")
@XmlType(name = "mergeAllStepsPosition", namespace = "http://www.rreganjr.com/requel")
public class MergeAllStepsPosition extends PositionImpl {
	static final long serialVersionUID = 0L;

	private List<Entry> entries = new ArrayList<>();

	public MergeAllStepsPosition(String text, User createdBy, List<StepMerge> merges) {
		super(MergeAllStepsPosition.class.getName(), text, createdBy);
		setMerges(merges);
	}

	protected MergeAllStepsPosition() {
		super();
		// for hibernate
	}

	/** The merges, in the order they are made. */
	@Transient
	@XmlTransient
	public List<StepMerge> getMerges() {
		return getEntries().stream().map(entry -> new StepMerge(entry.getProposedName(),
				entry.getExpectedName(), entry.getExpectedSecondName())).toList();
	}

	public void setMerges(List<StepMerge> merges) {
		// Only when they changed: a re-run of the check that finds the same merges writes nothing.
		if (merges.equals(getMerges())) {
			return;
		}
		getEntries().clear();
		merges.forEach(merge -> getEntries().add(new Entry(merge)));
	}

	@ElementCollection
	@CollectionTable(name = "position_step_merges", joinColumns = @JoinColumn(name = "position_id"))
	@OrderColumn(name = "ordinal")
	@XmlElement(name = "merge", namespace = "http://www.rreganjr.com/requel")
	protected List<Entry> getEntries() {
		return entries;
	}

	protected void setEntries(List<Entry> entries) {
		this.entries = entries;
	}

	/** A merge as it is stored and exported. */
	@Embeddable
	@XmlType(name = "stepMerge", namespace = "http://www.rreganjr.com/requel")
	public static class Entry implements java.io.Serializable {
		private static final long serialVersionUID = 0L;

		private String proposedName;
		private String expectedName;
		private String expectedSecondName;

		protected Entry() {
			// for hibernate and jaxb
		}

		Entry(StepMerge merge) {
			this.proposedName = merge.proposedName();
			this.expectedName = merge.expectedName();
			this.expectedSecondName = merge.expectedSecondName();
		}

		@Column(name = "proposed_name", nullable = false)
		@XmlAttribute(name = "proposedName")
		public String getProposedName() {
			return proposedName;
		}

		protected void setProposedName(String proposedName) {
			this.proposedName = proposedName;
		}

		@Column(name = "expected_name", nullable = false)
		@XmlAttribute(name = "expectedName")
		public String getExpectedName() {
			return expectedName;
		}

		protected void setExpectedName(String expectedName) {
			this.expectedName = expectedName;
		}

		@Column(name = "expected_second_name", nullable = false)
		@XmlAttribute(name = "expectedSecondName")
		public String getExpectedSecondName() {
			return expectedSecondName;
		}

		protected void setExpectedSecondName(String expectedSecondName) {
			this.expectedSecondName = expectedSecondName;
		}
	}
}
