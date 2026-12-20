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
package com.rreganjr.requel.utils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Date;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.ApplicationException;

/** Issue #565: a date parses, and one that doesn't falls back to the default or fails. */
class DateUtilsTest {

    @Test
    void aDateParses() throws Exception {
        assertThat(DateUtils.parseDate("2026-12-13"))
                .isEqualTo(DateUtils.standardDate.parse("2026-12-13"));
    }

    @Test
    void anUnreadableDateFallsBackToTheDefaultOrFails() {
        Date fallback = new Date(0);
        assertThat(DateUtils.parseDateOrDefault("next tuesday", fallback)).isSameAs(fallback);
        assertThatThrownBy(() -> DateUtils.parseDate("next tuesday"))
                .isInstanceOf(ApplicationException.class).hasMessageContaining("next tuesday");
    }
}
