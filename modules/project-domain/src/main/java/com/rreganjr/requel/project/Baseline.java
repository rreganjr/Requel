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
package com.rreganjr.requel.project;

import java.util.Date;

import com.rreganjr.platform.identity.User;

/**
 * #500: a stored copy of a project's XML export. The XML itself is read through
 * {@link BaselineStore#readXmlGz(Long, Long)}, so listing baselines never loads it.
 */
public interface Baseline {

	Long getId();

	Long getProjectId();

	/** The baseline's name, or null for an automatic baseline nobody has named. */
	String getName();

	BaselineTrigger getTrigger();

	/** Who took it, or null for the daily job (and for a user since removed). */
	User getCreatedBy();

	/**
	 * #649: the username of who took it, kept as text for a user since removed and, on an imported
	 * baseline, one who has no account here. Null for the daily job.
	 */
	String getCreatedByName();

	Date getDateCreated();

	/**
	 * #649: when it was imported from a baseline history archive, or null when it was taken here.
	 * The user ids in an imported one's XML may be another server's.
	 */
	Date getDateImported();

	/** The Emit fingerprint (#275) of the project when the baseline was taken. */
	String getContentFingerprint();

	/** SHA-256 hex of the uncompressed export, compared by the daily job. */
	String getExportSha256();

	/** The gzipped size of the stored export, in bytes. */
	long getSizeBytes();

	/**
	 * An automatic baseline is one nobody named. Automatic baselines are pruned; naming one keeps
	 * it.
	 */
	default boolean isAutomatic() {
		return getName() == null;
	}
}
