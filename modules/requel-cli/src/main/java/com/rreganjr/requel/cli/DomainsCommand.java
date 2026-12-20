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

import java.util.List;

import com.rreganjr.requel.gateway.QueryDescriptions;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;

import picocli.CommandLine.Command;

/** {@code requel domains} (#514) — list the domains loaded on the server. */
@Command(name = "domains", description = QueryDescriptions.LIST_DOMAINS)
public class DomainsCommand extends AbstractQueryCommand {

    @Override
    protected Object query(QueryGateway gateway) {
        return gateway.listDomains();
    }

    @Override
    @SuppressWarnings("unchecked")
    protected String renderText(Object result) {
        List<DomainSummaryDto> domains = (List<DomainSummaryDto>) result;
        if (domains.isEmpty()) {
            return "No domains.";
        }
        int width = domains.stream().mapToInt(d -> d.key().length()).max().orElse(0);
        StringBuilder sb = new StringBuilder();
        for (DomainSummaryDto d : domains) {
            if (sb.length() > 0) {
                sb.append('\n');
            }
            sb.append(String.format("%-" + width + "s  v%d  %s  (entities=%d questions=%d)",
                    d.key(), d.version(), d.name(), d.entityCount(), d.questionCount()));
            if (d.hidden()) {
                sb.append("  hidden"); // #516: listed for a system administrator only
            }
        }
        return sb.toString();
    }
}
