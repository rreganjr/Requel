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
package com.rreganjr.requel.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.annotation.command.EditRewriteNamePositionCommand;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.validator.EntityValidationException;

/**
 * Issue #565: choosing a rewrite-name position (#459) renames the entity the issue is on, and
 * is refused once the name has changed since the rewrite was proposed.
 */
public class RewriteNamePositionIT extends AbstractLexicalAssistantTest {

    @Test
    void choosingTheRewriteRenamesTheGoalAndResolvesTheIssue() throws Exception {
        User user = projectUser();
        Project project = newProject("Rewrite");
        Goal goal = newGoal(project, user, "order approval", "Orders are approved.");
        Issue issue = issueOn(project, goal, user);
        Position rewrite = rewrite(issue, user, "order approval", "Approve the order");

        resolve(issue, rewrite, goal, user);

        assertThat(freshGoalName(goal.getId())).isEqualTo("Approve the order");
        assertThat(getAnnotationRepository().findAnnotationById(issue.getId()).isResolved())
                .isTrue();
    }

    @Test
    void withNoEntityNamedEveryEntityTheIssueIsOnIsRenamed() throws Exception {
        User user = projectUser();
        Project project = newProject("Rewrite");
        Goal goal = newGoal(project, user, "invoice sending", "Invoices are sent.");
        Issue issue = issueOn(project, goal, user);
        Position rewrite = rewrite(issue, user, "invoice sending", "Send the invoice");

        resolve(issue, rewrite, null, user);

        assertThat(freshGoalName(goal.getId())).isEqualTo("Send the invoice");
    }

    @Test
    void aRewriteIsRefusedOnceTheNameHasChanged() throws Exception {
        User user = projectUser();
        Project project = newProject("Rewrite");
        Goal goal = newGoal(project, user, "report export", "Reports are exported.");
        Issue issue = issueOn(project, goal, user);
        Position rewrite = rewrite(issue, user, "report export", "Export the report");
        editGoal(goal, user, "report download", "Reports are exported.");

        assertThatThrownBy(() -> resolve(issue, rewrite, goal, user))
                .isInstanceOf(EntityValidationException.class)
                .hasMessageContaining("report download");
        assertThat(freshGoalName(goal.getId())).isEqualTo("report download");
    }

    private Issue issueOn(Project project, Goal goal, User user) throws Exception {
        EditIssueCommand command = getAnnotationCommandFactory().newEditIssueCommand();
        command.setEditedBy(user);
        command.setGroupingObject(project);
        command.setAnnotatable(goal);
        command.setText("The name is not a verb phrase " + stamp());
        command.setMustBeResolved(false);
        return getCommandHandler().execute(command).getIssue();
    }

    private Position rewrite(Issue issue, User user, String expectedName, String proposedName)
            throws Exception {
        EditRewriteNamePositionCommand command = getAnnotationCommandFactory()
                .newEditRewriteNamePositionCommand();
        command.setEditedBy(user);
        command.setIssue(issue);
        command.setText("Rename it \"" + proposedName + "\".");
        command.setExpectedName(expectedName);
        command.setProposedName(proposedName);
        return getCommandHandler().execute(command).getPosition();
    }
}
