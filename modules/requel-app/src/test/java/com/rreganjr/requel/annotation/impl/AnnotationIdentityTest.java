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
package com.rreganjr.requel.annotation.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Issue;

/**
 * Issue #607: two annotations are the same one only when they are the same instance or share an
 * id. Two unsaved issues with the same text are two issues, in a hash set and in a sorted one.
 */
class AnnotationIdentityTest {

    private final User ron = mock(User.class);
    private final Object project = new Object();

    @Test
    void unsavedIssuesWithTheSameTextAreTwoIssues() {
        IssueImpl onPrint = new IssueImpl(project, "The word is vague.", false, ron);
        IssueImpl onMail = new IssueImpl(project, "The word is vague.", false, ron);

        assertThat(onPrint).isEqualTo(onPrint).isNotEqualTo(onMail).isNotEqualTo(null)
                .isNotEqualTo("The word is vague.");
        assertThat(onPrint.compareTo(onMail)).isNegative();
        assertThat(onMail.compareTo(onPrint)).isPositive();
        assertThat(onPrint.compareTo(onPrint)).isZero();
        Set<Issue> sorted = new TreeSet<>(List.of(onPrint, onMail));
        Set<Issue> hashed = new HashSet<>(List.of(onPrint, onMail));
        assertThat(sorted).hasSize(2);
        assertThat(hashed).hasSize(2);
    }

    @Test
    void savedAnnotationsAreTheSameOneWhenTheirIdsMatch() {
        IssueImpl stored = new IssueImpl(project, "Who signs off?", true, ron);
        stored.setId(7L);
        IssueImpl sameRow = new IssueImpl(project, "Who signs off?", true, ron);
        sameRow.setId(7L);
        IssueImpl otherRow = new IssueImpl(project, "Who signs off?", true, ron);
        otherRow.setId(8L);
        IssueImpl unsaved = new IssueImpl(project, "Who signs off?", true, ron);

        assertThat(stored).isEqualTo(sameRow).isNotEqualTo(otherRow).isNotEqualTo(unsaved);
        assertThat(unsaved).isNotEqualTo(stored);
        assertThat(stored.compareTo(sameRow)).isZero();
        assertThat(stored.compareTo(otherRow)).isNegative();
        assertThat(stored.compareTo(unsaved)).as("saved before unsaved").isNegative();
        assertThat(unsaved.compareTo(stored)).isPositive();
        assertThat(stored.hashCode()).isEqualTo(sameRow.hashCode());
    }

    @Test
    void annotationsStillSortByTypeThenText() {
        NoteImpl note = new NoteImpl(project, "b note", ron);
        IssueImpl apple = new IssueImpl(project, "apple", false, ron);
        IssueImpl banana = new IssueImpl(project, "banana", false, ron);
        NoteImpl untitled = new NoteImpl(project, null, ron);

        assertThat(apple.compareTo(banana)).isNegative();
        assertThat(Integer.signum(apple.compareTo(note)))
                .isEqualTo(Integer.signum(apple.getType().compareTo(note.getType())));
        assertThat(untitled.compareTo(note)).as("no text sorts first").isNegative();
        // A note and an issue with one id are one annotation: annotations share a table.
        note.setId(3L);
        apple.setId(3L);
        assertThat(note).isEqualTo(apple);
    }
}
