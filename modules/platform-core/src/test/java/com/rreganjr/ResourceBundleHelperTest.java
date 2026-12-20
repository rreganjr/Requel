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
package com.rreganjr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Locale;
import java.util.MissingResourceException;

import org.junit.jupiter.api.Test;

/**
 * Issue #565: the helper the NLP components read their settings through reads numbers, flags and
 * text from a properties bundle, and falls back to the default for a missing or bad value.
 */
class ResourceBundleHelperTest {

    private static final String BUNDLE = "com.rreganjr.ResourceBundleHelperTest";

    private final ResourceBundleHelper helper = new ResourceBundleHelper(BUNDLE);

    @Test
    void valuesAreReadFromTheirText() {
        assertThat(helper.getInteger("retries", 1)).isEqualTo(3);
        assertThat(helper.getDouble("ratio", 0.5)).isEqualTo(0.75);
        assertThat(helper.getBoolean("enabled", false)).isTrue();
        assertThat(helper.getString("greeting", "Hi")).isEqualTo("Hello");
        assertThat(helper.getString("greeting")).isEqualTo("Hello");
    }

    @Test
    void aMissingOrUnreadableValueIsTheDefault() {
        assertThat(helper.getInteger("greeting", 1)).isEqualTo(1);
        assertThat(helper.getDouble("greeting", 0.5)).isEqualTo(0.5);
        assertThat(helper.getInteger("absent", 7)).isEqualTo(7);
        assertThat(helper.getDouble("absent", 0.5)).isEqualTo(0.5);
        assertThat(helper.getBoolean("absent", true)).isTrue();
        assertThat(helper.getString("absent", "Hi")).isEqualTo("Hi");
        assertThatThrownBy(() -> helper.getString("absent"))
                .isInstanceOf(MissingResourceException.class);
    }

    @Test
    void aLocaleSwitchesTheBundle() {
        helper.setLocale(Locale.FRENCH);
        assertThat(helper.getString("greeting")).isEqualTo("Bonjour");
        assertThat(helper.getInteger("retries", 1)).isEqualTo(3);
    }

    @Test
    void aMissingBundleIsNamedAndEveryReadIsTheDefault() {
        ResourceBundleHelper missing = new ResourceBundleHelper("com.rreganjr.NoSuchBundle");

        assertThat(missing.getInteger("retries", 1)).isEqualTo(1);
        assertThat(missing.getBoolean("enabled", false)).isFalse();
        assertThatThrownBy(() -> missing.setLocale(Locale.FRENCH))
                .isInstanceOf(MissingResourceBundleException.class)
                .hasMessageContaining("'com.rreganjr.NoSuchBundle' could not be loaded")
                .hasCauseInstanceOf(MissingResourceException.class);
        assertThat(MissingResourceBundleException.missingResourceBundle())
                .hasMessage("No resource bundle was supplied.");
    }
}
