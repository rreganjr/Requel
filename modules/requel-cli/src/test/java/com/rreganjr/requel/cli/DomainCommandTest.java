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
package com.rreganjr.requel.cli;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.rreganjr.requel.gateway.GatewayException;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.GatewayResult;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntitiesDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntityDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainOptionDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainQuestionDto;
import com.rreganjr.requel.service.api.dto.DomainLoadResultDto;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;

import picocli.CommandLine;

/** #514: {@code requel domains}, {@code requel domain show} and {@code requel domain load}. */
class DomainCommandTest {

	@TempDir
	Path dir;

	private final List<GatewayRequest> sent = new ArrayList<>();

	@Test
	void domainsListsEachKeyVersionAndCounts() {
		QueryGateway gw = mock(QueryGateway.class);
		when(gw.listDomains()).thenReturn(List.of(new DomainSummaryDto("web-application",
				"Web Application", null, 2, 12, 4, false, 5, 2)));
		DomainsCommand cmd = new DomainsCommand();
		cmd.parent = root(OutputFormat.TEXT);
		cmd.queryOverride = gw;

		String out = capture(() -> assertThat(cmd.call()).isEqualTo(ExitCode.SUCCESS));
		assertThat(out).contains("web-application  v2  Web Application  (entities=12 questions=4)");
	}

	@Test
	void noDomains() {
		QueryGateway gw = mock(QueryGateway.class);
		when(gw.listDomains()).thenReturn(List.of());
		DomainsCommand cmd = new DomainsCommand();
		cmd.parent = root(OutputFormat.TEXT);
		cmd.queryOverride = gw;

		assertThat(capture(() -> cmd.call())).contains("No domains.");
	}

	@Test
	void showPrintsStakeholdersElementsAndRelationships() {
		var base = new DomainEntitiesDto(List.of(), List.of(), List.of(), List.of(), List.of(), List.of(),
				List.of(new DomainEntityDto(1L, "STAKEHOLDER", "Finance Team", null, List.of(), List.of())),
				List.of(new DomainEntityDto(2L, "SOLUTION_ELEMENT", "Shop", null, List.of(), List.of(), "SYSTEM", null, null),
						new DomainEntityDto(3L, "SOLUTION_ELEMENT", "Web App", null, List.of(), List.of(), "CONTAINER", "Angular", "Shop")),
				List.of(new DomainEntityDto(4L, "MODEL_RELATIONSHIP", "Customer → Web App", null, List.of(), List.of())));

		assertThat(DomainCommand.Show.render(new DomainDto("shop", "Shop", null, 1, base, List.of())))
				.contains("Stakeholder: Finance Team", "Element: Shop (SYSTEM)", "Element: Web App (CONTAINER in Shop)",
						"Relationship: Customer → Web App");
	}

	/** #645, #720: a server from before the three lists, and a use case's scenarios, leaves them out. */
	@Test
	void showReadsAnOlderServersDomain() throws Exception {
		DomainDto older = new com.fasterxml.jackson.databind.ObjectMapper().readValue("""
				{"key":"shop","name":"Shop","version":1,"questions":[],"base":{"goals":[{"id":1,"type":"GOAL",
				"name":"Sell online","tags":[],"steps":[]}],"actors":[],"stories":[],"useCases":[],"scenarios":[],
				"glossaryTerms":[]}}""", DomainDto.class);

		assertThat(DomainCommand.Show.render(older)).contains("Goal: Sell online").doesNotContain("Stakeholder");
		assertThat(older.base().goals().get(0).scenarios()).isEmpty();
	}

	@Test
	void showPrintsTheBaseSetAndTheQuestionTree() {
		QueryGateway gw = mock(QueryGateway.class);
		when(gw.getDomain("web-application")).thenReturn(domain());
		DomainCommand parent = new DomainCommand();
		parent.parent = root(OutputFormat.TEXT);
		DomainCommand.Show show = new DomainCommand.Show();
		show.domainParent = parent;
		show.key = "web-application";
		show.queryOverride = gw;

		String out = capture(() -> assertThat(show.call()).isEqualTo(ExitCode.SUCCESS));
		assertThat(out).contains("Web Application  (web-application v2)")
				.contains("Base set:\n  Goal: Pages load fast")
				.contains("? [HIGH] Self-hosted or a site builder?")
				.contains("  - A site builder")
				.contains("+ Goal: Live within the plan  [constraint]")
				.contains("? [MEDIUM] Which builder?");
	}

	@Test
	void loadSendsTheFileAsBase64AndSaysWhatHappened() throws Exception {
		byte[] xml = "<domain/>".getBytes(StandardCharsets.UTF_8);
		Path file = Files.write(dir.resolve("web.xml"), xml);
		DomainCommand.Load load = new DomainCommand.Load();
		load.parent = command(request -> new GatewayResult(request.commandType(),
				Map.of("key", "web-application", "version", 3, "outcome", "REPLACED",
						"previousVersion", 2)));
		load.file = file;

		String out = capture(() -> assertThat(load.call()).isEqualTo(ExitCode.SUCCESS));
		assertThat(sent.get(0).commandType()).isEqualTo("LoadDomain");
		assertThat(sent.get(0).input()).isEqualTo(
				Map.of("contentBase64", Base64.getEncoder().encodeToString(xml)));
		assertThat(out).contains("Loaded web-application v3, replacing v2.");
	}

	@Test
	void loadOfAMissingFileIsAUsageError() {
		DomainCommand.Load load = new DomainCommand.Load();
		load.parent = command(request -> {
			throw new AssertionError("nothing is sent");
		});
		load.file = dir.resolve("missing.xml");
		assertThat(load.call()).isEqualTo(ExitCode.USAGE);
	}

	@Test
	void loadRefusedByTheServerExitsWithItsKind() {
		DomainCommand.Load load = new DomainCommand.Load();
		load.parent = command(request -> {
			throw new GatewayException(GatewayException.Kind.UNAUTHORIZED, "SystemAdmin only");
		});
		load.file = writeQuietly("x.xml");
		assertThat(load.call()).isEqualTo(ExitCode.forKind(GatewayException.Kind.UNAUTHORIZED));
	}

	/** #517: an offline check of a domain file. */
	@Test
	void validatePrintsEachProblemWithItsLineAndExitsNonZero() throws Exception {
		Path file = Files.writeString(dir.resolve("bad.xml"), """
				<?xml version="1.0" encoding="UTF-8"?>
				<domain xmlns="http://www.rreganjr.com/requel" key="bad" version="1">
				    <name>Bad</name>
				    <goals>
				        <goal id="g1" revision="1"><name>A goal</name></goal>
				    </goals>
				    <questions>
				        <question severity="HIGH">
				            <text>Which?</text>
				            <option>
				                <text>This</text>
				                <adds><ref id="g9"/></adds>
				            </option>
				        </question>
				    </questions>
				</domain>
				""");
		DomainCommand.Validate validate = new DomainCommand.Validate();
		validate.parent = command(request -> {
			throw new AssertionError("validate never contacts the server");
		});
		validate.file = file;

		String out = capture(() -> assertThat(validate.call()).isEqualTo(ExitCode.REQUEST_ERROR));
		assertThat(out.strip()).isEqualTo(file + ":12: the option \"This\" adds 'g9', which no goal,"
				+ " actor, story, use case, scenario, glossary term, stakeholder, solution element or"
				+ " relationship in the file has");
	}

	/** #645: the new sections are checked offline too, each problem at its line. */
	@Test
	void validateChecksElementsAndRelationships() throws Exception {
		Path file = Files.writeString(dir.resolve("model.xml"), """
				<?xml version="1.0" encoding="UTF-8"?>
				<domain xmlns="http://www.rreganjr.com/requel" key="model" version="1">
				    <name>Model</name>
				    <solutionElements>
				        <solutionElement id="e1" kind="CONTAINER" revision="1"><name>Web App</name></solutionElement>
				    </solutionElements>
				    <relationships>
				        <relationship id="r1" from="e1" to="e9" revision="1"/>
				    </relationships>
				</domain>
				""");
		DomainCommand.Validate validate = new DomainCommand.Validate();
		validate.parent = command(request -> {
			throw new AssertionError("validate never contacts the server");
		});
		validate.file = file;

		String out = capture(() -> assertThat(validate.call()).isEqualTo(ExitCode.REQUEST_ERROR));
		assertThat(out.strip().lines()).containsExactly(
				file + ":5: the solution element \"Web App\" is a CONTAINER, which sits in a SYSTEM",
				file + ":8: the relationship 'r1' has the end 'e9', which no actor or solution element in the file has");
	}

	@Test
	void validateSaysAValidFileIsValid() throws Exception {
		DomainCommand.Validate validate = new DomainCommand.Validate();
		validate.parent = command(request -> {
			throw new AssertionError("validate never contacts the server");
		});
		validate.file = Files.writeString(dir.resolve("good.xml"), """
				<?xml version="1.0" encoding="UTF-8"?>
				<domain xmlns="http://www.rreganjr.com/requel" key="good" version="3">
				    <name>Good</name>
				</domain>
				""");
		String out = capture(() -> assertThat(validate.call()).isEqualTo(ExitCode.SUCCESS));
		assertThat(out).contains("good.xml is a valid domain file (good v3).");
	}

	@Test
	void validateAsJsonListsTheProblems() throws Exception {
		DomainCommand.Validate validate = new DomainCommand.Validate();
		validate.parent = command(request -> {
			throw new AssertionError("validate never contacts the server");
		});
		validate.parent.parent.output = OutputFormat.JSON;
		validate.file = Files.writeString(dir.resolve("empty.xml"), "");
		String out = capture(() -> assertThat(validate.call()).isEqualTo(ExitCode.REQUEST_ERROR));
		var json = new com.fasterxml.jackson.databind.ObjectMapper().readTree(out);
		assertThat(json.path("valid").asBoolean()).isFalse();
		assertThat(json.path("problems").get(0).path("message").asText())
				.isEqualTo("the domain file is empty");
		assertThat(json.path("key").isNull()).isTrue();
	}

	@Test
	void validateOfAMissingFileIsAUsageError() {
		DomainCommand.Validate validate = new DomainCommand.Validate();
		validate.parent = command(request -> {
			throw new AssertionError("nothing is sent");
		});
		validate.file = dir.resolve("missing.xml");
		assertThat(validate.call()).isEqualTo(ExitCode.USAGE);
	}

	@Test
	void eachOutcomeReadsAsASentence() {
		assertThat(DomainCommand.Load.describe(new DomainLoadResultDto("k", 1, "LOADED", null)))
				.isEqualTo("Loaded k v1.");
		assertThat(DomainCommand.Load.describe(new DomainLoadResultDto("k", 1, "UNCHANGED", 1)))
				.isEqualTo("k v1 is already loaded; nothing changed.");
		assertThat(DomainCommand.Load.describe(new DomainLoadResultDto("k", 1, "OLDER", 2)))
				.isEqualTo("k v2 is loaded, newer than v1; nothing changed.");
	}

	@Test
	void theyAreSubcommandsOfTheRoot() {
		CommandLine root = new CommandLine(new RequelCli());
		assertThat(root.getSubcommands()).containsKeys("domains", "domain");
		assertThat(root.getSubcommands().get("domain").getSubcommands())
				.containsKeys("show", "validate", "load");
	}

	private Path writeQuietly(String name) {
		try {
			return Files.writeString(dir.resolve(name), "<domain/>");
		} catch (java.io.IOException e) {
			throw new java.io.UncheckedIOException(e);
		}
	}

	private DomainCommand command(com.rreganjr.requel.gateway.CommandGateway gateway) {
		DomainCommand command = new DomainCommand();
		command.parent = root(OutputFormat.TEXT);
		command.commandGatewayOverride = request -> {
			sent.add(request);
			return gateway.execute(request);
		};
		return command;
	}

	private static RequelCli root(OutputFormat output) {
		RequelCli root = new RequelCli();
		root.url = "http://localhost:8080";
		root.output = output;
		return root;
	}

	/** #647: a question answered in writing has no options to list. */
	@Test
	void aQuestionAnsweredInWritingSaysSo() {
		StringBuilder shown = new StringBuilder();
		DomainCommand.Show.question(shown, new DomainQuestionDto(1L, "Who approves refunds?", "LOW", List.of(), true,
				"STAKEHOLDER_NAME"), "");
		DomainCommand.Show.question(shown, new DomainQuestionDto(2L, "What is it for?", "LOW", List.of(), true, null), "");
		assertThat(shown.toString()).isEqualTo("\n? [LOW] Who approves refunds?\n  = answered in writing, can fill a stakeholder's name"
				+ "\n? [LOW] What is it for?\n  = answered in writing");
	}

	private static DomainDto domain() {
		DomainEntitiesDto none = new DomainEntitiesDto(List.of(), List.of(), List.of(), List.of(),
				List.of(), List.of());
		DomainEntitiesDto base = new DomainEntitiesDto(List.of(new DomainEntityDto(1L, "GOAL",
				"Pages load fast", null, List.of(), List.of())), List.of(), List.of(), List.of(),
				List.of(), List.of());
		DomainEntitiesDto adds = new DomainEntitiesDto(List.of(new DomainEntityDto(2L, "GOAL",
				"Live within the plan", null, List.of("constraint"), List.of())), List.of(),
				List.of(), List.of(), List.of(), List.of());
		DomainQuestionDto which = new DomainQuestionDto(3L, "Which builder?", "MEDIUM",
				List.of(new DomainOptionDto(4L, "Wix", none, List.of())));
		DomainQuestionDto hosting = new DomainQuestionDto(5L, "Self-hosted or a site builder?",
				"HIGH", List.of(new DomainOptionDto(6L, "Self-hosted", none, List.of()),
						new DomainOptionDto(7L, "A site builder", adds, List.of(which))));
		return new DomainDto("web-application", "Web Application", null, 2, base, List.of(hosting));
	}

	private interface Body {
		void run() throws Exception;
	}

	private static String capture(Body body) {
		PrintStream original = System.out;
		ByteArrayOutputStream buffer = new ByteArrayOutputStream();
		System.setOut(new PrintStream(buffer, true, StandardCharsets.UTF_8));
		try {
			body.run();
		} catch (Exception e) {
			throw new IllegalStateException(e);
		} finally {
			System.setOut(original);
		}
		return buffer.toString(StandardCharsets.UTF_8);
	}
}
