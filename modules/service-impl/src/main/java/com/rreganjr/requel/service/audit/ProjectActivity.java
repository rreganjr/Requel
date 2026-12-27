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

import java.util.Collection;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.rreganjr.requel.project.Project;

/**
 * Issue #678: when each project last changed, for the sidebar's order and its "hide inactive
 * projects" setting. A change is a command somebody sent through the API, from the app, the CLI or
 * MCP, whoever it was. What an assistant writes on its own has no audit row and doesn't count.
 */
@Service
public class ProjectActivity {

    private final CommandAuditLogRepository auditLogRepository;

    public ProjectActivity(CommandAuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    /**
     * One query, however many projects there are.
     *
     * @return by project id: the last command, or the date the project was created when it has none
     */
    public Map<Long, Date> lastActivityOf(Collection<? extends Project> projects) {
        Map<Long, Date> lastActivity = new HashMap<>();
        if (projects.isEmpty()) {
            return lastActivity;
        }
        projects.forEach(project -> lastActivity.put(project.getId(), project.getDateCreated()));
        auditLogRepository.findLastCommands(List.copyOf(lastActivity.keySet()))
                .forEach(last -> lastActivity.put(last.getProjectId(), Date.from(last.getExecutedAt())));
        return lastActivity;
    }
}
