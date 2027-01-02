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

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.ai.model.anthropic.autoconfigure.AnthropicChatAutoConfiguration;
import org.springframework.ai.model.anthropic.autoconfigure.AnthropicConnectionProperties;
import org.springframework.ai.model.chat.client.autoconfigure.ChatClientAutoConfiguration;
import org.springframework.ai.model.openai.autoconfigure.OpenAiChatAutoConfiguration;
import org.springframework.ai.model.openai.autoconfigure.OpenAiCommonProperties;
import org.springframework.ai.model.tool.autoconfigure.ToolCallingAutoConfiguration;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

import com.rreganjr.requel.assistant.ai.AiAnalysisClient;
import com.rreganjr.requel.assistant.ai.AiAnalysisRequest;
import com.rreganjr.requel.assistant.ai.AiAnalysisResponse;
import com.rreganjr.requel.assistant.ai.AiConfiguration;
import com.rreganjr.requel.assistant.ai.spring.SpringAiClientConfiguration;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * #705: each AI profile that calls a model over HTTP makes a review with a stand-in model. The
 * shipped property files are loaded as the application loads them, so this fails when a Spring AI
 * upgrade renames a property or changes how it builds the address. The {@code ai-cli} profile runs a
 * program instead, and has {@code CliProviderReviewIT}.
 */
class AiProfilesStandInTest {

	private static final String REVIEW = """
			{"summary":"Two goals overlap.","findings":[{"findingType":"clarity","severity":"HIGH",\
			"confidence":0.9,"evidenceReferences":["goal-1"],"suggestedIssueText":"Which loan limit?",\
			"suggestedNoteText":null,"suggestedPositions":["Three tools"]}],"warnings":[]}""";

	/** One request as the stand-in saw it. */
	private record Seen(String path, String authorization, JsonNode body) {
	}

	@Configuration
	@Import({ AiConfiguration.class, SpringAiClientConfiguration.class })
	@ImportAutoConfiguration({ JacksonAutoConfiguration.class, ToolCallingAutoConfiguration.class,
			OpenAiChatAutoConfiguration.class, AnthropicChatAutoConfiguration.class,
			ChatClientAutoConfiguration.class })
	static class AiOnly {
	}

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final List<Seen> seen = new CopyOnWriteArrayList<>();
	private volatile int failures;
	private HttpServer server;

	@BeforeEach
	void startTheStandIn() throws Exception {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		server.createContext("/", exchange -> {
			JsonNode body = objectMapper.readTree(exchange.getRequestBody().readAllBytes());
			String path = exchange.getRequestURI().getPath();
			seen.add(new Seen(path, exchange.getRequestHeaders().getFirst("Authorization"), body));
			boolean fail = seen.size() <= failures;
			byte[] reply = (fail ? "{}" : reply(path, body.path("model").asString()))
					.getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders().set("Content-Type", "application/json");
			exchange.sendResponseHeaders(fail ? 500 : 200, reply.length);
			exchange.getResponseBody().write(reply);
			exchange.close();
		});
		server.start();
	}

	@AfterEach
	void stopTheStandIn() {
		server.stop(0);
	}

	@ParameterizedTest
	@CsvSource({ "ai-openai, '', /v1/chat/completions, gpt-4o-mini, 0.7",
			"ai-ollama, '', /v1/chat/completions, llama3.1, 0.7",
			"ai-gemini, /v1beta/openai, /v1beta/openai/chat/completions, gemini-3.6-flash, 0.7",
			"ai-anthropic, '', /v1/messages, claude-sonnet-5-5, ''" })
	void aProfileMakesAReview(String profile, String root, String path, String model,
			String temperature) throws Exception {
		AiAnalysisResponse response;
		try (ConfigurableApplicationContext context = start(profile, root,
				"--REQUEL_AI_MODEL=" + model)) {
			response = context.getBean(AiAnalysisClient.class).analyze(request());
		}

		assertThat(seen).singleElement().satisfies(request -> {
			assertThat(request.path()).isEqualTo(path);
			assertThat(request.body().path("model").asString()).isEqualTo(model);
			assertThat(request.body().path("max_tokens").asInt()).isEqualTo(1234);
			assertThat(request.body().path("temperature").asString()).isEqualTo(temperature);
			assertThat(request.body().toString()).contains("Review the goals.", "Lend tools");
			assertThat(request.authorization()).isEqualTo("Bearer stand-in-key");
		});
		assertThat(response.summary()).isEqualTo("Two goals overlap.");
		assertThat(response.findings()).singleElement()
				.satisfies(f -> assertThat(f.suggestedIssueText()).isEqualTo("Which loan limit?"));
		assertThat(response.usage().inputTokens()).isEqualTo(120);
		assertThat(response.usage().outputTokens()).isEqualTo(30);
	}

	/** An installation can change the temperature, also by the name it had in 2.3, or send none. */
	@ParameterizedTest
	@CsvSource({ "spring.ai.openai.chat.temperature, 0.2",
			"spring.ai.openai.chat.options.temperature, 0.2",
			"spring.ai.openai.chat.temperature, ''" })
	void theTemperatureCanBeChanged(String name, String temperature) throws Exception {
		try (ConfigurableApplicationContext context = start("ai-openai", "",
				"--" + name + "=" + temperature)) {
			context.getBean(AiAnalysisClient.class).analyze(request());
		}
		assertThat(seen).singleElement().satisfies(request -> assertThat(
				request.body().path("temperature").asString()).isEqualTo(temperature));
	}

	/** {@code REQUEL_AI_MAX_RETRIES} reaches both clients. */
	@ParameterizedTest
	@CsvSource({ "ai-openai", "ai-anthropic" })
	void aFailedCallIsTriedAgain(String profile) throws Exception {
		failures = 1;
		try (ConfigurableApplicationContext context = start(profile, "",
				"--REQUEL_AI_MAX_RETRIES=1")) {
			assertThat(context.getBean(AiAnalysisClient.class).analyze(request()).summary())
					.isEqualTo("Two goals overlap.");
		}
		assertThat(seen).hasSize(2);
	}

	/** A review by a local model can take minutes; Spring AI's own limit is 60 seconds. */
	@Test
	void aSlowModelHasHalfAnHour() {
		try (ConfigurableApplicationContext context = start("ai-ollama", "")) {
			assertThat(context.getBean(OpenAiCommonProperties.class).getTimeout())
					.isEqualTo(Duration.ofMinutes(30));
		}
		try (ConfigurableApplicationContext context = start("ai-anthropic", "")) {
			assertThat(context.getBean(AnthropicConnectionProperties.class).getTimeout())
					.isEqualTo(Duration.ofMinutes(30));
		}
	}

	private ConfigurableApplicationContext start(String profile, String root, String... more) {
		List<String> args = new ArrayList<>(List.of(
				"--REQUEL_AI_BASE_URL=http://localhost:" + server.getAddress().getPort() + root,
				"--REQUEL_AI_API_KEY=stand-in-key", "--REQUEL_AI_MAX_OUTPUT_TOKENS=1234"));
		args.addAll(List.of(more));
		return new SpringApplicationBuilder(AiOnly.class).web(WebApplicationType.NONE)
				.profiles(profile).run(args.toArray(String[]::new));
	}

	private AiAnalysisRequest request() {
		return new AiAnalysisRequest("a", UUID.randomUUID(), "T", EntityRef.of("Goal", 1L),
				EntityRef.of("Project", 3L), Locale.US, List.of(Map.of("goal", "Lend tools")), "n",
				"1", objectMapper.createObjectNode(), Map.of("externalProviderAllowed", true),
				Map.of(), "Review the goals.");
	}

	private String reply(String path, String model) {
		if (path.endsWith("/messages")) {
			return objectMapper.writeValueAsString(Map.of("id", "msg_1", "type", "message", "role",
					"assistant", "model", model, "content",
					List.of(Map.of("type", "text", "text", REVIEW)), "stop_reason", "end_turn",
					"usage", Map.of("input_tokens", 120, "output_tokens", 30)));
		}
		return objectMapper.writeValueAsString(Map.of("id", "chatcmpl-1", "object",
				"chat.completion", "created", 1767273600, "model", model, "choices",
				List.of(Map.of("index", 0, "finish_reason", "stop", "message",
						Map.of("role", "assistant", "content", REVIEW))),
				"usage", Map.of("prompt_tokens", 120, "completion_tokens", 30, "total_tokens", 150)));
	}
}
