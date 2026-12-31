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
package com.rreganjr.requel.assistant.core.persistence;

import java.time.Instant;
import java.util.Collection;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

/**
 * Spring Data repository for {@link AssistantRunEntity}.
 */
public interface AssistantRunRepository extends JpaRepository<AssistantRunEntity, String> {

	/**
	 * Issue #355: the newest run of one task type on a target (ties broken by id, so the answer is
	 * stable).
	 */
	Optional<AssistantRunEntity> findFirstByTargetTypeAndTargetIdAndTaskTypeOrderByCreatedAtDescIdDesc(
			String targetType, Long targetId, String taskType);

	/** Issue #610: the run, with its row locked until the transaction ends. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select r from AssistantRunEntity r where r.id = :id")
	Optional<AssistantRunEntity> findForUpdate(@Param("id") String id);

	/** Issue #610: cancel the project's runs that are in one of {@code unfinished}. */
	@Modifying(flushAutomatically = true)
	@Query("update AssistantRunEntity r set r.status = :cancelled, r.errorSummary = :reason,"
			+ " r.completedAt = :now, r.updatedAt = :now"
			+ " where r.projectId = :projectId and r.status in :unfinished")
	int cancelUnfinished(@Param("projectId") Long projectId, @Param("cancelled") String cancelled,
			@Param("unfinished") Collection<String> unfinished, @Param("reason") String reason,
			@Param("now") Instant now);
}
