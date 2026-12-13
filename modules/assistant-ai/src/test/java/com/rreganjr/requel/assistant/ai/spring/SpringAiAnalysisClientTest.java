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
package com.rreganjr.requel.assistant.ai.spring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ResponseEntity;
import org.springframework.ai.chat.metadata.ChatGenerationMetadata;
import org.springframework.ai.chat.metadata.ChatResponseMetadata;
import org.springframework.ai.chat.metadata.DefaultUsage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.beans.factory.ObjectProvider;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.assistant.ai.AiAnalysisException;
import com.rreganjr.requel.assistant.ai.AiAnalysisRequest;
import com.rreganjr.requel.assistant.ai.AiAnalysisResponse;
import com.rreganjr.requel.assistant.ai.AiProviderLocality;
import com.rreganjr.requel.assistant.ai.AiTypedResponse;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.ai.AiFindingDraft;
import com.rreganjr.requel.assistant.ai.AiProperties;
import com.rreganjr.requel.assistant.api.AssistantMessage;
import com.rreganjr.requel.assistant.ai.ReviewResultMapper.ReviewResult;
import com.rreganjr.requel.assistant.ai.ReviewResultMapper.ReviewResult.Finding;

/**
 * Network-free unit tests for the Spring AI client's
 * {@code ReviewResult -> AiAnalysisResponse} mapping: the reply half is delegated to
 * {@code ReviewResultMapper} (whose validation cases live in {@code ReviewResultMapperTest}), the
 * usage/metadata half is the client's own. The Spring AI call
 * itself ({@code chat.prompt()...responseEntity}) is covered separately against a stubbed
 * ChatClient; here we exercise the pure glue.
 */
class SpringAiAnalysisClientTest {

	private final AiProperties properties = properties();
	private final ObjectMapper objectMapper = new ObjectMapper();
	private final ChatClient chat = mock(ChatClient.class);
	private final SpringAiAnalysisClient client = new SpringAiAnalysisClient(
			chat, properties, objectMapper, Clock.systemUTC());

	private static AiProperties properties() {
		AiProperties p = new AiProperties();
		p.setProvider("openai");
		p.setModel("gpt-4o-mini");
		return p;
	}

	@Test
	void toResponseMapsSummaryFindingsAndWarnings() {
		ReviewResult result = new ReviewResult("a summary",
				List.of(new Finding("clarity", "HIGH", 0.9, List.of("g1", "g2"), "issue text",
						"note text", List.of("for", "against"))),
				List.of("watch out", "  "));

		AiAnalysisResponse response = client.toResponse(result, null, Duration.ofMillis(5));

		assertThat(response.summary()).isEqualTo("a summary");
		assertThat(response.structuredOutput().path("summary").asText()).isEqualTo("a summary");

		assertThat(response.findings()).hasSize(1);
		AiFindingDraft finding = response.findings().get(0);
		assertThat(finding.findingType()).isEqualTo("clarity");
		assertThat(finding.severity()).isEqualTo("HIGH");
		assertThat(finding.confidence()).isEqualTo(0.9);
		assertThat(finding.evidenceReferences()).containsExactly("g1", "g2");
		assertThat(finding.suggestedIssueText()).isEqualTo("issue text");
		assertThat(finding.suggestedNoteText()).isEqualTo("note text");
		assertThat(finding.suggestedPositions()).containsExactly("for", "against");

		// blank warnings are dropped
		assertThat(response.messages()).hasSize(1);
		AssistantMessage message = response.messages().get(0);
		assertThat(message.level()).isEqualTo(AssistantMessage.Level.WARNING);
		assertThat(message.text()).isEqualTo("watch out");
	}

	@Test
	void toResponseCoalescesNullListsAndUsageWhenNoChatResponse() {
		ReviewResult result = new ReviewResult("s",
				List.of(new Finding("clarity", null, null, null, null, null, null)),
				null);

		AiAnalysisResponse response = client.toResponse(result, null, Duration.ofMillis(1));

		AiFindingDraft finding = response.findings().get(0);
		assertThat(finding.evidenceReferences()).isEmpty();
		assertThat(finding.suggestedPositions()).isEmpty();
		assertThat(finding.metadata()).isEmpty();
		assertThat(response.messages()).isEmpty();

		// usage falls back to configured provider/model with null token counts when no ChatResponse
		assertThat(response.usage().provider()).isEqualTo("openai");
		assertThat(response.usage().model()).isEqualTo("gpt-4o-mini");
		assertThat(response.usage().inputTokens()).isNull();
		assertThat(response.usage().outputTokens()).isNull();
		assertThat(response.providerMetadata())
				.containsEntry("provider", "openai")
				.containsEntry("model", "gpt-4o-mini");
	}

	/** #262: a remote provider refuses before the ChatClient is touched. */
	@Test
	void aRemoteProviderRefusesARequestThatDoesNotAllowIt() {
		AiAnalysisRequest refused = new AiAnalysisRequest("a", UUID.randomUUID(), "T",
				EntityRef.of("Goal", 1L), EntityRef.of("Project", 3L), Locale.US, List.of(), "n",
				"1", objectMapper.createObjectNode(), Map.of("externalProviderAllowed", false),
				Map.of());

		assertThatThrownBy(() -> client.analyze(refused)).isInstanceOf(AiAnalysisException.class)
				.hasMessageContaining("Project 3 does not allow");
		verifyNoInteractions(chat);
	}

	/** #262: openai-compat on this machine is local, so the flag is not required. */
	@Test
	void aLocalProviderDoesNotNeedTheFlag() {
		client.setLocality(AiProviderLocality.LOCAL);
		AiAnalysisRequest local = new AiAnalysisRequest("a", UUID.randomUUID(), "T",
				EntityRef.of("Goal", 1L), EntityRef.of("Project", 3L), Locale.US, List.of(), "n",
				"1", objectMapper.createObjectNode(), Map.of(), Map.of());

		// the guard passes; the mocked ChatClient then fails, which proves the call was attempted
		assertThatThrownBy(() -> client.analyze(local)).isInstanceOf(AiAnalysisException.class)
				.hasMessageContaining("Spring AI chat request failed");
	}

	// ---- #565: the call itself, against a stubbed ChatClient ---------------------------------

	/** A typed reply for analyzeAs. */
	record Draft(String name) {
	}

	private AiAnalysisRequest allowedRequest() {
		return new AiAnalysisRequest("a", UUID.randomUUID(), "T", EntityRef.of("Goal", 1L),
				EntityRef.of("Project", 3L), Locale.US, List.of(), "n", "1",
				objectMapper.createObjectNode(), Map.of("externalProviderAllowed", true), Map.of());
	}

	private static ChatResponse chatResponse(Integer in, Integer out, String finishReason) {
		Generation generation = new Generation(
				new org.springframework.ai.chat.messages.AssistantMessage("{}"),
				ChatGenerationMetadata.builder().finishReason(finishReason).build());
		return new ChatResponse(List.of(generation),
				ChatResponseMetadata.builder().usage(new DefaultUsage(in, out)).build());
	}

	private static ChatClient stubbed(Class<?> type, Object entity, ChatResponse response) {
		ChatClient stub = mock(ChatClient.class, RETURNS_DEEP_STUBS);
		when(stub.prompt().system(anyString()).user(anyString()).call().responseEntity(type))
				.thenAnswer(i -> new ResponseEntity<>(response, entity));
		return stub;
	}

	@Test
	void analyzeSendsThePromptAndMapsTheReplyUsageAndFinishReason() throws Exception {
		ReviewResult result = new ReviewResult("all good", List.of(), List.of());
		SpringAiAnalysisClient live = new SpringAiAnalysisClient(
				stubbed(ReviewResult.class, result, chatResponse(120, 30, "STOP")), properties,
				objectMapper, Clock.systemUTC());

		AiAnalysisResponse response = live.analyze(allowedRequest());

		assertThat(response.summary()).isEqualTo("all good");
		assertThat(response.usage().inputTokens()).isEqualTo(120);
		assertThat(response.usage().outputTokens()).isEqualTo(30);
		assertThat(response.providerMetadata()).containsEntry("finishReason", "STOP");
	}

	@Test
	void analyzeAsBindsTheTypedReplyAndItsUsage() throws Exception {
		SpringAiAnalysisClient live = new SpringAiAnalysisClient(
				stubbed(Draft.class, new Draft("Checkout"), chatResponse(7, 9, " ")), properties,
				objectMapper, Clock.systemUTC());

		AiTypedResponse<Draft> response = live.analyzeAs(allowedRequest(), Draft.class);

		assertThat(response.value()).isEqualTo(new Draft("Checkout"));
		assertThat(response.usage().inputTokens()).isEqualTo(7);
		assertThat(response.usage().outputTokens()).isEqualTo(9);
		assertThat(response.providerMetadata()).doesNotContainKey("finishReason")
				.containsEntry("provider", "openai");
	}

	@Test
	void analyzeAsRefusesAnEmptyReplyAndWrapsAProviderFailure() {
		SpringAiAnalysisClient empty = new SpringAiAnalysisClient(stubbed(Draft.class, null, null),
				properties, objectMapper, Clock.systemUTC());
		assertThatThrownBy(() -> empty.analyzeAs(allowedRequest(), Draft.class))
				.isInstanceOf(AiAnalysisException.class).hasMessage("model reply was empty");

		ChatClient failing = mock(ChatClient.class, RETURNS_DEEP_STUBS);
		when(failing.prompt().system(anyString()).user(anyString()).call().responseEntity(Draft.class))
				.thenThrow(new IllegalStateException("429 Too Many Requests"));
		SpringAiAnalysisClient down = new SpringAiAnalysisClient(failing, properties, objectMapper,
				Clock.systemUTC());
		assertThatThrownBy(() -> down.analyzeAs(allowedRequest(), Draft.class))
				.isInstanceOf(AiAnalysisException.class).hasMessage("Spring AI chat request failed")
				.hasRootCauseMessage("429 Too Many Requests");
	}

	@Test
	void analyzeAsRefusesARequestThatDoesNotAllowARemoteProvider() {
		AiAnalysisRequest refused = new AiAnalysisRequest("a", UUID.randomUUID(), "T",
				EntityRef.of("Goal", 1L), EntityRef.of("Project", 3L), Locale.US, List.of(), "n",
				"1", objectMapper.createObjectNode(), Map.of("externalProviderAllowed", false),
				Map.of());
		assertThatThrownBy(() -> client.analyzeAs(refused, Draft.class))
				.isInstanceOf(AiAnalysisException.class).hasMessageContaining("Project 3 does not allow");
		verifyNoInteractions(chat);
	}

	/** The production constructor builds the ChatClient on first use, once. */
	@Test
	@SuppressWarnings("unchecked")
	void theChatClientIsBuiltOnFirstUseAndKept() throws Exception {
		ReviewResult result = new ReviewResult("s", List.of(), List.of());
		ChatClient built = stubbed(ReviewResult.class, result, null);
		ChatClient.Builder builder = mock(ChatClient.Builder.class);
		when(builder.build()).thenReturn(built);
		ObjectProvider<ChatClient.Builder> provider = mock(ObjectProvider.class);
		when(provider.getObject()).thenReturn(builder);
		SpringAiAnalysisClient lazy = new SpringAiAnalysisClient(provider, properties, objectMapper);
		verifyNoInteractions(provider);

		lazy.analyze(allowedRequest());
		AiAnalysisResponse second = lazy.analyze(allowedRequest());

		verify(builder, org.mockito.Mockito.times(1)).build();
		assertThat(second.usage().inputTokens()).isNull();
	}
}
