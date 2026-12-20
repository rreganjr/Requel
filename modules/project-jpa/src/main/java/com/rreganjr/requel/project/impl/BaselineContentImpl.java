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
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

/**
 * #500: a row of {@code project_baseline_contents} (Flyway V47): the gzipped project export of the
 * {@link BaselineImpl} with the same id. On MySQL the row goes with its baseline by
 * {@code ON DELETE CASCADE}; the store deletes it explicitly as well, because the H2 test schema
 * is generated from these entities and has no such cascade.
 */
@Entity
@Table(name = "project_baseline_contents")
public class BaselineContentImpl {

	private Long baselineId;
	private byte[] xmlGz;

	public BaselineContentImpl(Long baselineId, byte[] xmlGz) {
		this.baselineId = baselineId;
		this.xmlGz = xmlGz;
	}

	protected BaselineContentImpl() {
		// for hibernate
	}

	@Id
	@Column(name = "baseline_id", nullable = false)
	public Long getBaselineId() {
		return baselineId;
	}

	protected void setBaselineId(Long baselineId) {
		this.baselineId = baselineId;
	}

	@Lob
	@Column(name = "xml_gz", nullable = false, length = Integer.MAX_VALUE)
	public byte[] getXmlGz() {
		return xmlGz;
	}

	protected void setXmlGz(byte[] xmlGz) {
		this.xmlGz = xmlGz;
	}
}
