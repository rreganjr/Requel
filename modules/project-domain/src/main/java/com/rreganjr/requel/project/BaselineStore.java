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
import java.util.List;
import java.util.Optional;

import com.rreganjr.platform.identity.User;

/**
 * #500: the baselines of each project. The interface is in the domain so the commands
 * (project-jpa) and the baseline service and reads (service-impl) share it; the JPA
 * implementation is in project-jpa.
 */
public interface BaselineStore {

	/** Store a baseline and its gzipped export. */
	Baseline save(Long projectId, String name, BaselineTrigger trigger, User createdBy,
			String contentFingerprint, String exportSha256, byte[] xmlGz);

	/**
	 * #649: a baseline from an archive.
	 *
	 * @param createdBy     the account here with {@code createdByName}, or null
	 * @param dateCreated   when it was taken, on whichever server that was
	 */
	record ImportedBaseline(String name, BaselineTrigger trigger, User createdBy,
			String createdByName, Date dateCreated, String contentFingerprint, String exportSha256,
			byte[] xmlGz) {
	}

	/** #649: store a baseline from an archive as it was taken. Only the history import uses this. */
	Baseline importBaseline(Long projectId, ImportedBaseline baseline);

	Optional<Baseline> find(Long projectId, Long id);

	/** The project's baselines, newest first. */
	List<Baseline> list(Long projectId);

	/** The project's newest baseline, of any trigger. */
	Optional<Baseline> latest(Long projectId);

	/** The gzipped export of a baseline in the project, if there is one. */
	Optional<byte[]> readXmlGz(Long projectId, Long id);

	/**
	 * Name or rename a baseline. Naming an automatic baseline keeps it from being pruned.
	 *
	 * @return the renamed baseline, empty when there is no such baseline in the project
	 */
	Optional<Baseline> rename(Long projectId, Long id, String name);

	/** @return true if a baseline of the project with this id was deleted. */
	boolean delete(Long projectId, Long id);

	/**
	 * Delete the project's automatic (unnamed) baselines beyond the newest {@code keep}, but never
	 * {@code justTaken}: with some imported (#649), it may not be among the newest by date, and it
	 * may be what a restore is undone with.
	 *
	 * @return how many were deleted
	 */
	int pruneAutomatic(Long projectId, int keep, Long justTaken);

	/** Delete every baseline of a project, when the project is deleted. */
	int deleteForProject(Long projectId);
}
