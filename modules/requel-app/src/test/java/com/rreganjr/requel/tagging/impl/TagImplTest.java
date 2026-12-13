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
package com.rreganjr.requel.tagging.impl;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/**
 * Issue #565: a stored tag is identified by its id; an unsaved one by its category, value and
 * project, so the same tag on two projects is two tags.
 */
class TagImplTest {

    @Test
    void unsavedTagsAreEqualOnCategoryValueAndProject() {
        TagImpl priority = new TagImpl("priority", "high", 1L, null);

        assertThat(priority).isEqualTo(priority).isEqualTo(new TagImpl("priority", "high", 1L, null))
                .isNotEqualTo(new TagImpl("priority", "low", 1L, null))
                .isNotEqualTo(new TagImpl("risk", "high", 1L, null))
                .isNotEqualTo(new TagImpl("priority", "high", 2L, null))
                .isNotEqualTo(null).isNotEqualTo("priority=high");
        assertThat(priority.hashCode())
                .isEqualTo(new TagImpl("priority", "high", 1L, null).hashCode());
        assertThat(new TagImpl(null, "urgent", null, null))
                .isEqualTo(new TagImpl(null, "urgent", null, null))
                .isNotEqualTo(priority);
        assertThat(priority.getDescription()).isEqualTo("priority=high");
        assertThat(new TagImpl(null, "urgent", null, null).getDescription()).isEqualTo("urgent");
        assertThat(new TagImpl(null, null, null, null).hashCode())
                .isEqualTo(new TagImpl(null, null, null, null).hashCode());
    }

    @Test
    void aSavedTagIsItsId() {
        TagImpl stored = new TagImpl("priority", "high", 1L, null);
        stored.setId(4L);
        TagImpl renamed = new TagImpl("priority", "urgent", 1L, null);
        renamed.setId(4L);
        TagImpl unsaved = new TagImpl("priority", "high", 1L, null);

        assertThat(stored).isEqualTo(renamed).isNotEqualTo(unsaved);
        assertThat(unsaved).isNotEqualTo(stored);
        assertThat(stored.hashCode()).isEqualTo(Long.valueOf(4L).hashCode());
        assertThat(stored.toString()).contains("id=4", "priority=high", "projectId=1");
    }
}
