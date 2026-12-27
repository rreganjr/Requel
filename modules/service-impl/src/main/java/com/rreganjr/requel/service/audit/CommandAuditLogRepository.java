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
package com.rreganjr.requel.service.audit;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface CommandAuditLogRepository extends JpaRepository<CommandAuditLog, Long> {

    /** #678: when the last command on a project ran. */
    interface LastCommand {
        Long getProjectId();

        Instant getExecutedAt();
    }

    /**
     * #678: the last command on each of these projects, read from {@code idx_audit_project_time}. A
     * project with no commands has no entry.
     */
    @Query("select a.projectId as projectId, max(a.executedAt) as executedAt from CommandAuditLog a"
            + " where a.projectId in :projectIds group by a.projectId")
    List<LastCommand> findLastCommands(@Param("projectIds") Collection<Long> projectIds);
}
