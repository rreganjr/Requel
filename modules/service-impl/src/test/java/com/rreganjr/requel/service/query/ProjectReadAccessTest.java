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
package com.rreganjr.requel.service.query;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GoalRelation;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * Issue #565: who may read a project, and which project an entity belongs to. The read controllers
 * and the event stream's subscription check (#450) all decide through these.
 */
class ProjectReadAccessTest {

    private final User member = mock(User.class);
    private final User stranger = mock(User.class);
    private final User admin = mock(User.class);
    private final Project project = project(7L);

    ProjectReadAccessTest() {
        when(admin.hasRole(SystemAdminUserRole.class)).thenReturn(true);
        UserStakeholder memberStakeholder = mock(UserStakeholder.class);
        when(memberStakeholder.matchesUser(member)).thenReturn(true);
        Stakeholder nonUser = mock(Stakeholder.class);
        when(nonUser.matchesUser(stranger)).thenReturn(true);
        when(project.getStakeholders())
                .thenReturn(new java.util.LinkedHashSet<>(java.util.List.of(nonUser, memberStakeholder)));
    }

    private static Project project(Long id) {
        Project p = mock(Project.class);
        when(p.getId()).thenReturn(id);
        return p;
    }

    private static ProjectOrDomainEntity entityIn(Object owner) {
        ProjectOrDomainEntity e = mock(ProjectOrDomainEntity.class);
        when(e.getProjectOrDomain()).thenAnswer(i -> owner);
        return e;
    }

    @Test
    void aUserStakeholderAndASystemAdminReadAndNobodyElseDoes() {
        assertThat(ProjectReadAccess.canRead(project, member)).isTrue();
        assertThat(ProjectReadAccess.canRead(project, admin)).isTrue();
        // a stakeholder that matches but is not a user stakeholder grants nothing
        assertThat(ProjectReadAccess.canRead(project, stranger)).isFalse();
        assertThat(ProjectReadAccess.canRead(null, admin)).isFalse();
        assertThat(ProjectReadAccess.canRead(project, null)).isFalse();
    }

    @Test
    void anEntitysProjectIsItselfItsOwnerOrAGoalRelationsFromGoalsOwner() {
        assertThat(ProjectReadAccess.projectOf(project)).isSameAs(project);
        assertThat(ProjectReadAccess.projectOf(entityIn(project))).isSameAs(project);
        // a domain's entity has no project
        assertThat(ProjectReadAccess.projectOf(entityIn(mock(com.rreganjr.requel.project.Domain.class)))).isNull();

        Goal goal = mock(Goal.class);
        when(goal.getProjectOrDomain()).thenAnswer(i -> project);
        GoalRelation relation = mock(GoalRelation.class);
        when(relation.getFromGoal()).thenReturn(goal);
        assertThat(ProjectReadAccess.projectOf(relation)).isSameAs(project);
        assertThat(ProjectReadAccess.projectOf(mock(GoalRelation.class))).isNull();
        assertThat(ProjectReadAccess.projectOf(mock(Annotatable.class))).isNull();
    }

    @Test
    void aTaggedEntitysProjectAndWhetherAnEntityBelongsToAProject() {
        Project taggedProject = mock(Project.class, org.mockito.Mockito.withSettings().extraInterfaces(Taggable.class));
        assertThat(ProjectReadAccess.projectOfTagged((Taggable) taggedProject)).isSameAs(taggedProject);
        ProjectOrDomainEntity tagged = mock(ProjectOrDomainEntity.class,
                org.mockito.Mockito.withSettings().extraInterfaces(Taggable.class));
        when(tagged.getProjectOrDomain()).thenAnswer(i -> project);
        assertThat(ProjectReadAccess.projectOfTagged((Taggable) tagged)).isSameAs(project);
        assertThat(ProjectReadAccess.projectOfTagged(mock(Taggable.class))).isNull();

        assertThat(ProjectReadAccess.belongsTo(entityIn(project), project(7L))).isTrue();
        assertThat(ProjectReadAccess.belongsTo(entityIn(project), project(8L))).isFalse();
        assertThat(ProjectReadAccess.belongsTo(entityIn(project(null)), project)).isFalse();
        assertThat(ProjectReadAccess.belongsTo(mock(Annotatable.class), project)).isFalse();
        assertThat(ProjectReadAccess.belongsTo(entityIn(project), null)).isFalse();
    }
}
