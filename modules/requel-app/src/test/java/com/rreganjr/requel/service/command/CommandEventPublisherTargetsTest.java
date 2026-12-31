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
package com.rreganjr.requel.service.command;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.rreganjr.requel.project.command.UpsertFromSourceCommand;
import com.rreganjr.requel.service.api.dto.UpsertFromSourceResultDto;
import com.rreganjr.requel.service.stream.StreamEventPublisher;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * Issue #660: a change is published under the name the item's page listens for. An upsert from a
 * source names the kind of stakeholder ({@code NonUserStakeholder}), and no page listens for that.
 */
class CommandEventPublisherTargetsTest {

    private final StreamEventPublisher stream = mock(StreamEventPublisher.class);
    private final CommandEventPublisher publisher = new CommandEventPublisher(stream);

    private void publishUpsertOf(String status, String entityType) {
        publisher.publish(mock(UpsertFromSourceCommand.class), new UpsertFromSourceResultDto(status,
                entityType, 40L, "A", null, false, null, null, null), null, "session-of-the-actor");
    }

    @Test
    void anUpsertedStakeholderIsPublishedAsAStakeholder() {
        publishUpsertOf("UPDATED", "NonUserStakeholder");

        verify(stream).publishTargetUpdate(eq("Stakeholder"), eq(40L), eq(Map.of("type", "refresh")),
                eq("session-of-the-actor"));
        verify(stream, never()).publishTargetUpdate(eq("NonUserStakeholder"), anyLong(), any(), anyString());
    }

    @Test
    void anyOtherUpsertedItemKeepsItsOwnName() {
        publishUpsertOf("UPDATED", "Goal");

        verify(stream).publishTargetUpdate(eq("Goal"), eq(40L), eq(Map.of("type", "refresh")),
                eq("session-of-the-actor"));
    }

    @Test
    void anUpsertThatChangedNothingIsNotPublished() {
        publishUpsertOf("UNCHANGED", "NonUserStakeholder");

        verify(stream, never()).publishTargetUpdate(anyString(), eq(40L), any(), any());
    }
}
