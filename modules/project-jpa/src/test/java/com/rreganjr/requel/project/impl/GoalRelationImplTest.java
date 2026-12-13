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
package com.rreganjr.requel.project.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.HashSet;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalRelationType;
import com.rreganjr.requel.user.User;

/** Issue #565: two relations are the same one when they share an id, or their ends and type. */
class GoalRelationImplTest {

    private final Goal order = goal("order");
    private final Goal invoice = goal("invoice");
    private final Goal refund = goal("refund");
    private final User ron = mock(User.class);

    @Test
    void relationsWithTheSameEndsAndTypeAreEqual() {
        GoalRelationImpl a = new GoalRelationImpl(order, invoice, GoalRelationType.Supports, ron);
        GoalRelationImpl b = new GoalRelationImpl(order, invoice, GoalRelationType.Supports, ron);

        assertThat(a).isEqualTo(a).isEqualTo(b).isNotEqualTo(null).isNotEqualTo("order");
        assertThat(order.getRelationsFromThisGoal()).contains(a);
        assertThat(invoice.getRelationsToThisGoal()).contains(a);
    }

    @Test
    void aDifferentEndOrTypeMakesADifferentRelation() {
        GoalRelationImpl a = new GoalRelationImpl(order, invoice, GoalRelationType.Supports, ron);

        assertThat(a).isNotEqualTo(
                new GoalRelationImpl(refund, invoice, GoalRelationType.Supports, ron));
        assertThat(a).isNotEqualTo(
                new GoalRelationImpl(order, refund, GoalRelationType.Supports, ron));
        assertThat(a).isNotEqualTo(
                new GoalRelationImpl(order, invoice, GoalRelationType.Conflicts, ron));
    }

    @Test
    void theSameIdIsTheSameRelationWhateverItsEnds() {
        GoalRelationImpl a = new GoalRelationImpl(order, invoice, GoalRelationType.Supports, ron);
        GoalRelationImpl b = new GoalRelationImpl(refund, invoice, GoalRelationType.Conflicts, ron);
        a.setId(7L);
        b.setId(7L);

        assertThat(a).isEqualTo(b);
    }

    @Test
    void aMissingEndOrTypeOnlyMatchesAnotherMissingOne() {
        GoalRelationImpl empty = new GoalRelationImpl();
        GoalRelationImpl alsoEmpty = new GoalRelationImpl();
        GoalRelationImpl noTo = new GoalRelationImpl();
        noTo.setFromGoalInternal(order);
        GoalRelationImpl noType = new GoalRelationImpl();
        noType.setFromGoalInternal(order);
        noType.setToGoalInternal(invoice);

        assertThat(empty).isEqualTo(alsoEmpty).isNotEqualTo(noTo);
        assertThat(noTo).isNotEqualTo(empty);
        assertThat(noType).isNotEqualTo(noTo)
                .isNotEqualTo(new GoalRelationImpl(order, invoice, GoalRelationType.Supports, ron));
        assertThat(new GoalRelationImpl(order, invoice, GoalRelationType.Supports, ron))
                .isNotEqualTo(noType);
    }

    private static Goal goal(String name) {
        Goal goal = mock(Goal.class, name);
        when(goal.getRelationsFromThisGoal()).thenReturn(new HashSet<>());
        when(goal.getRelationsToThisGoal()).thenReturn(new HashSet<>());
        return goal;
    }
}
