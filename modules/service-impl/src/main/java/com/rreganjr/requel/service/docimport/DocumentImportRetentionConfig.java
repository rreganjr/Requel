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
package com.rreganjr.requel.service.docimport;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * #503: deletes document import sessions nobody has touched for
 * {@code requel.import.retention-days}, daily.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "requel.import.retention.enabled", havingValue = "true",
		matchIfMissing = true)
public class DocumentImportRetentionConfig {

	private final DocumentImportService service;

	public DocumentImportRetentionConfig(DocumentImportService service) {
		this.service = service;
	}

	@Scheduled(cron = "${requel.import.retention.cron:0 43 3 * * *}")
	public void deleteAbandonedSessions() {
		service.deleteAbandoned();
	}
}
