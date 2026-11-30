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
package com.rreganjr.requel.cli;

import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.BaselineDto;
import java.text.SimpleDateFormat;
import java.util.List;
import picocli.CommandLine.Command;
import picocli.CommandLine.Parameters;

/**
 * {@code requel baselines <project>} (#500): the project's baselines, newest first.
 */
@Command(name = "baselines", description = QueryDescriptions.LIST_BASELINES)
public class BaselinesCommand extends AbstractQueryCommand {

    @Parameters(index = "0", paramLabel = "PROJECT", description = QueryDescriptions.PROJECT_NAME)
    String projectName;

    @Override
    protected Object query(QueryGateway gateway) {
        return gateway.listBaselines(projectName);
    }

    @Override
    @SuppressWarnings("unchecked")
    protected String renderText(Object result) {
        List<BaselineDto> baselines = (List<BaselineDto>) result;
        if (baselines.isEmpty()) {
            return "No baselines.";
        }
        SimpleDateFormat when = new SimpleDateFormat("yyyy-MM-dd HH:mm");
        StringBuilder sb = new StringBuilder();
        for (BaselineDto b : baselines) {
            if (sb.length() > 0) {
                sb.append('\n');
            }
            sb.append('#').append(b.id()).append("  ")
                    .append(b.createdAt() == null ? "" : when.format(b.createdAt())).append("  ")
                    .append(b.name() != null ? b.name() : "Automatic").append("  (")
                    .append(b.trigger())
                    .append(b.createdBy() != null ? ", " + b.createdBy() : "")
                    .append(", ").append(b.sizeBytes()).append(" bytes)");
        }
        return sb.toString();
    }
}
