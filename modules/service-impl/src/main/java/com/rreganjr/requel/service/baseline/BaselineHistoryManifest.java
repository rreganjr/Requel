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
package com.rreganjr.requel.service.baseline;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * #649: {@code manifest.json} in a baseline history archive: the project it is of, and what the
 * database held about each baseline beside its XML. The archive's other entries are the gzipped
 * exports, exactly as stored.
 *
 * @param projectName the project's name when the archive was written
 * @param exportedAt  when that was, ISO-8601
 * @param baselines   oldest first
 */
@JsonIgnoreProperties(ignoreUnknown = true)
record BaselineHistoryManifest(String format, Integer formatVersion, String projectName,
		String exportedAt, List<Entry> baselines) {

	static final String FORMAT = "requel-baseline-history";

	/** Goes up when an older Requel could no longer read the archive correctly. */
	static final int FORMAT_VERSION = 1;

	static final String FILE_NAME = "manifest.json";

	/**
	 * @param file         the archive entry with the export
	 * @param name         null for an automatic baseline nobody named
	 * @param trigger      a {@link com.rreganjr.requel.project.BaselineTrigger} name
	 * @param createdAt    when it was taken, ISO-8601
	 * @param createdBy    the username of who took it, null for the daily job
	 * @param exportSha256 of the uncompressed export
	 * @param sizeBytes    of the gzipped export
	 */
	@JsonIgnoreProperties(ignoreUnknown = true)
	record Entry(String file, String name, String trigger, String createdAt, String createdBy,
			String contentFingerprint, String exportSha256, long sizeBytes) {

		/** What to call it in a message. */
		String label() {
			return name != null && !name.isBlank() ? name : createdAt != null ? createdAt : file;
		}
	}
}
