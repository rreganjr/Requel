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

/**
 * Provider-neutral AI analysis boundary. Implementations may call a remote AI
 * provider, a local model, or a deterministic noop/fake.
 */
public interface AiAnalysisClient {

	AiAnalysisResponse analyze(AiAnalysisRequest request) throws AiAnalysisException;

	/**
	 * #503: a request whose reply is the output schema's object itself rather than review
	 * findings (a document import's candidates), read into {@code type}. The same data-handling
	 * rules apply. A provider that can't do it refuses.
	 *
	 * @throws AiAnalysisException when the provider fails, refuses, or the reply doesn't parse
	 */
	default <T> AiTypedResponse<T> analyzeAs(AiAnalysisRequest request, Class<T> type)
			throws AiAnalysisException {
		throw new AiAnalysisException("The configured AI provider can't run "
				+ request.taskType());
	}
}
