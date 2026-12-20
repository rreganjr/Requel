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

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * #500: Requel's first scheduled job, the daily baseline. On unless
 * {@code requel.baselines.daily.enabled=false} (the tests turn it off and call
 * {@link BaselineService#runDaily()} directly). {@code requel.baselines.daily.cron} sets when it
 * runs, by default 03:17 server time.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "requel.baselines.daily.enabled", havingValue = "true",
		matchIfMissing = true)
public class BaselineSchedulingConfig {

	private final BaselineService baselineService;

	public BaselineSchedulingConfig(BaselineService baselineService) {
		this.baselineService = baselineService;
	}

	@Scheduled(cron = "${requel.baselines.daily.cron:0 17 3 * * *}")
	public void dailyBaselines() {
		baselineService.runDaily();
	}
}
