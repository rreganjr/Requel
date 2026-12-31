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
package com.rreganjr.requel.service.gateway;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.InstanceOfAssertFactories.type;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.requel.gateway.CommandPolicy;
import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.PolicyDecision;
import com.rreganjr.requel.service.api.CommandRegistry;
import com.rreganjr.requel.service.command.ApiCommandFactory;
import com.rreganjr.requel.service.command.CommandEventPublisher;
import org.junit.jupiter.api.Test;

/**
 * #659: how the gateway reports a command that kept losing a race with another transaction. The
 * other kinds are covered through the application by {@code CommandGatewayIT}.
 */
class InProcessCommandGatewayTest {

	@Test
	void aCommandThatKeptLosingARaceIsAConflictThatSaysToTryAgain() throws Exception {
		CommandPolicy policy = mock(CommandPolicy.class);
		when(policy.evaluate(any(), any())).thenReturn(PolicyDecision.allow());
		CommandRegistry registry = mock(CommandRegistry.class);
		when(registry.isRegistered("EditGoal")).thenReturn(true);
		ApiCommandFactory factory = mock(ApiCommandFactory.class);
		doReturn(Void.class).when(factory).getInputType("EditGoal");
		CommandHandler handler = new CommandHandler() {
			@Override
			public <T extends Command> T execute(T command) {
				throw EntityLockException.concurrentUpdate(null, null, null,
						EntityExceptionActionType.Updating);
			}
		};
		InProcessCommandGateway gateway = new InProcessCommandGateway(policy, registry, factory, handler,
				new ObjectMapper(), mock(CommandEventPublisher.class));

		assertThatThrownBy(() -> gateway.execute(new GatewayRequest("EditGoal", null)))
				.hasMessageContaining("This item is being updated. Try again in a moment.")
				.asInstanceOf(type(GatewayException.class))
				.extracting(GatewayException::getKind).isEqualTo(GatewayException.Kind.CONFLICT);
	}
}
