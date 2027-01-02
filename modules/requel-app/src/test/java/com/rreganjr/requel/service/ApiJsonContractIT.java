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
package com.rreganjr.requel.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerAdapter;

import com.rreganjr.requel.Application;
import com.rreganjr.requel.service.api.CommandResult;
import com.rreganjr.requel.service.api.dto.BaselineDto;
import com.rreganjr.requel.service.api.dto.ErrorResponse;
import com.rreganjr.requel.service.api.dto.ProjectDto;

/**
 * #705: the JSON of the API, as its own converter writes and reads it. The UI, the CLI and MCP
 * clients of older versions read it, so a library upgrade must not change a date, an empty value,
 * an enum's name, the order of the fields or which input is refused. These expectations were true
 * on Spring Boot 3.5 with Jackson 2, where this test was written.
 */
@SpringBootTest(classes = Application.class)
@ActiveProfiles("test")
class ApiJsonContractIT {

	enum Kind {
		FIRST_KIND, SECOND_KIND;

		@Override
		public String toString() {
			return name().toLowerCase();
		}
	}

	record Inner(int count, Boolean flag) {
	}

	/** The fields are out of alphabetical order on purpose. */
	record Sample(String zeta, String alpha, Instant instant, Date date, LocalDate day, Duration duration, Kind kind,
			List<String> list, Map<String, Integer> map, Inner inner, double ratio, BigDecimal amount, Long big) {
	}

	/** Returns {@code out} and keeps what it is sent, with the converters of the API's controllers. */
	@RestController
	static class Echo {

		private Object out;
		private Sample in;

		@GetMapping("/echo")
		Object get() {
			return out;
		}

		@PostMapping("/echo")
		void post(@RequestBody Sample body) {
			in = body;
		}
	}

	private final Echo echo = new Echo();

	private MockMvc mvc;

	@BeforeEach
	void useTheApisConverters(
			@Autowired @Qualifier("requestMappingHandlerAdapter") RequestMappingHandlerAdapter adapter) {
		mvc = MockMvcBuilders.standaloneSetup(echo)
				.setMessageConverters(adapter.getMessageConverters().toArray(HttpMessageConverter<?>[]::new)).build();
	}

	@Test
	void valuesAreWrittenAsBefore() throws Exception {
		Map<String, Integer> map = new LinkedHashMap<>();
		map.put("zulu", 1);
		map.put("alpha", 2);
		Sample sample = new Sample("a \"quoted\" </tag> \u00e9", "", Instant.parse("2026-01-01T12:00:00.123456Z"),
				new Date(1767273600123L), LocalDate.of(2026, 1, 2), Duration.ofMillis(90500), Kind.SECOND_KIND,
				List.of(), map, new Inner(7, true), 1.5, new BigDecimal("12.3400"), 9_007_199_254_740_993L);

		assertThat(write(sample)).isEqualTo("{\"zeta\":\"a \\\"quoted\\\" </tag> \u00e9\",\"alpha\":\"\","
				+ "\"instant\":\"2026-01-01T12:00:00.123456Z\",\"date\":\"2026-01-01T13:20:00.123+00:00\","
				+ "\"day\":\"2026-01-02\",\"duration\":\"PT1M30.5S\",\"kind\":\"SECOND_KIND\",\"list\":[],"
				+ "\"map\":{\"zulu\":1,\"alpha\":2},\"inner\":{\"count\":7,\"flag\":true},\"ratio\":1.5,"
				+ "\"amount\":12.3400,\"big\":9007199254740993}");
	}

	@Test
	void emptyValuesAreWrittenAsNull() throws Exception {
		assertThat(write(new Sample(null, null, null, null, null, null, null, null, null, null, 0, null, null)))
				.isEqualTo("{\"zeta\":null,\"alpha\":null,\"instant\":null,\"date\":null,\"day\":null,"
						+ "\"duration\":null,\"kind\":null,\"list\":null,\"map\":null,\"inner\":null,"
						+ "\"ratio\":0.0,\"amount\":null,\"big\":null}");
	}

	/** A few of the API's own types, among them two that leave empty values out. */
	@Test
	void theApisOwnTypesAreWrittenAsBefore() throws Exception {
		assertThat(write(CommandResult.success(Map.of("id", 1), "Goal")))
				.isEqualTo("{\"success\":true,\"entity\":{\"id\":1},\"entityType\":\"Goal\"}");
		assertThat(write(new ErrorResponse("NOT_FOUND", null, Instant.parse("2026-01-01T12:00:00Z"))))
				.isEqualTo("{\"error\":\"NOT_FOUND\",\"timestamp\":\"2026-01-01T12:00:00Z\"}");
		assertThat(write(new BaselineDto(4L, "Tool library 1", "MANUAL", "project", new Date(1767273600000L), null, 12,
				null, null)))
				.isEqualTo("{\"id\":4,\"name\":\"Tool library 1\",\"trigger\":\"MANUAL\",\"createdBy\":\"project\","
						+ "\"createdAt\":\"2026-01-01T13:20:00.000+00:00\",\"contentFingerprint\":null,"
						+ "\"sizeBytes\":12,\"createdByName\":null,\"importedAt\":null}");
		assertThat(write(new ProjectDto(2L, 1, "Tool library", null, "The library", "project", "New", 1, 2, 3, 4, 5, 6,
				7, 8, 9, 10, true, null, 11, 12, new Date(1767273600123L))))
				.isEqualTo("{\"id\":2,\"version\":1,\"name\":\"Tool library\",\"organizationName\":\"The library\","
						+ "\"createdBy\":\"project\",\"status\":\"New\",\"stakeholderCount\":1,\"goalCount\":2,"
						+ "\"storyCount\":3,\"actorCount\":4,\"useCaseCount\":5,\"scenarioCount\":6,\"stepCount\":7,"
						+ "\"glossaryTermCount\":8,\"reportGeneratorCount\":9,\"dictionaryWordCount\":10,"
						+ "\"canDelete\":true,\"solutionElementCount\":11,\"modelRelationshipCount\":12,"
						+ "\"lastActivityAt\":\"2026-01-01T13:20:00.123+00:00\"}");
	}

	@Test
	void whatIsWrittenIsReadBack() throws Exception {
		Sample sample = new Sample("z", "a", Instant.parse("2026-01-01T12:00:00.123456Z"), new Date(1767273600123L),
				LocalDate.of(2026, 1, 2), Duration.ofMillis(90500), Kind.SECOND_KIND, List.of("one"),
				Map.of("one", 1), new Inner(7, true), 1.5, new BigDecimal("12.3400"), 5L);

		assertThat(read(write(sample))).isEqualTo(sample);
	}

	/** A client may send a field this version doesn't know, leave one out, or send null for a number. */
	@ParameterizedTest
	@ValueSource(strings = { "{}", "{\"noSuchField\":{\"a\":1}}", "{\"ratio\":null}", "{\"ratio\":\"\"}",
			"{\"instant\":\"\",\"date\":\"\"}", "{\"zeta\":null} true" })
	void lenientInputIsAccepted(String body) throws Exception {
		assertThat(read(body)).isEqualTo(
				new Sample(null, null, null, null, null, null, null, null, null, null, 0, null, null));
	}

	@Test
	void valuesAreReadAsBefore() throws Exception {
		Sample sample = read("{\"zeta\":1,\"instant\":\"2026-01-02T03:04:05.123+00:00\",\"date\":1767273600123,"
				+ "\"kind\":1,\"list\":[1],\"inner\":{\"count\":null},\"ratio\":\"1\"}");

		assertThat(sample.zeta()).isEqualTo("1");
		assertThat(sample.instant()).isEqualTo(Instant.parse("2026-01-02T03:04:05.123Z"));
		assertThat(sample.date()).isEqualTo(new Date(1767273600123L));
		assertThat(sample.kind()).isEqualTo(Kind.SECOND_KIND);
		assertThat(sample.list()).containsExactly("1");
		assertThat(sample.inner()).isEqualTo(new Inner(0, null));
		assertThat(sample.ratio()).isEqualTo(1.0);
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', value = { "kind | \"first_kind\"", "kind | \"THIRD_KIND\"", "kind | \"\"",
			"list | \"one\"", "list | {}", "inner | []", "inner | \"\"", "zeta | {}", "ratio | true", "date | 1.5",
			"instant | \"yesterday\"" })
	void wrongInputIsRefused(String field, String value) throws Exception {
		mvc.perform(send("{\"" + field + "\":" + value + "}")).andExpect(status().isBadRequest());
	}

	private String write(Object value) throws Exception {
		echo.out = value;
		return mvc.perform(get("/echo").accept(MediaType.APPLICATION_JSON)).andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
	}

	private Sample read(String body) throws Exception {
		mvc.perform(send(body)).andExpect(status().isOk());
		return echo.in;
	}

	private static RequestBuilder send(String body) {
		return post("/echo").contentType(MediaType.APPLICATION_JSON)
				.content(body.getBytes(StandardCharsets.UTF_8));
	}
}
