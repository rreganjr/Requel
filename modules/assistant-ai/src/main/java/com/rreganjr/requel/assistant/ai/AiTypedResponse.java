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
package com.rreganjr.requel.assistant.ai;

import java.util.Map;
import java.util.Objects;

/**
 * #503: a provider's reply read as the output type the request asked for, with its usage.
 */
public record AiTypedResponse<T>(T value, AiUsage usage, Map<String, Object> providerMetadata) {

	public AiTypedResponse {
		Objects.requireNonNull(value, "value");
		Objects.requireNonNull(usage, "usage");
		providerMetadata = providerMetadata == null ? Map.of() : Map.copyOf(providerMetadata);
	}
}
