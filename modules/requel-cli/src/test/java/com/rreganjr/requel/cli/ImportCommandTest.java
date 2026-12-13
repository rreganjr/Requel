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

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.rreganjr.requel.gateway.CommandGateway;
import com.rreganjr.requel.gateway.GatewayRequest;
import com.rreganjr.requel.gateway.GatewayResult;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;

/** #503: {@code requel import start|show|apply}. */
class ImportCommandTest {

	@TempDir
	Path dir;

	private final List<GatewayRequest> sent = new ArrayList<>();

	@Test
	void startSendsTheFileAndWaitsForTheExtraction() throws Exception {
		Path file = Files.writeString(dir.resolve("library.md"), "# Library\nTools come back.");
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 7L)).thenReturn(session("READY", List.of()));
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), queries);
		start.project = "Demo";
		start.file = file;
		start.waitForIt = true;
		start.pollMillis = 1;

		assertThat(start.call()).isEqualTo(ExitCode.SUCCESS);
		@SuppressWarnings("unchecked")
		Map<String, Object> input = (Map<String, Object>) sent.get(0).input();
		assertThat(input).containsEntry("sourceTitle", "library.md")
				.containsEntry("mediaType", "text/markdown")
				.containsEntry("text", "# Library\nTools come back.");
	}

	@Test
	void startRefusesAFileOfAnotherType() throws Exception {
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> {
			throw new AssertionError("nothing is sent");
		}, mock(QueryGateway.class));
		start.project = "Demo";
		start.file = Files.writeString(dir.resolve("deck.pptx"), "x");
		assertThat(start.call()).isEqualTo(ExitCode.USAGE);
	}

	@Test
	void startWithModeProposeDraftsFromTheIdea() throws Exception {
		Path file = Files.writeString(dir.resolve("idea.txt"), "A neighborhood tool library.");
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), mock(QueryGateway.class));
		start.project = "Demo";
		start.file = file;
		start.mode = "propose";

		assertThat(start.call()).isEqualTo(ExitCode.SUCCESS);
		@SuppressWarnings("unchecked")
		Map<String, Object> input = (Map<String, Object>) sent.get(0).input();
		assertThat(input).containsEntry("mode", "PROPOSE")
				.containsEntry("mediaType", "text/plain");
	}

	@Test
	void startSendsAWordOrPdfFileAsBase64() throws Exception {
		byte[] bytes = { 'P', 'K', 3, 4, 1, 2, 3 };
		Path file = Files.write(dir.resolve("Spec.DOCX"), bytes);
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), mock(QueryGateway.class));
		start.project = "Demo";
		start.file = file;

		assertThat(start.call()).isEqualTo(ExitCode.SUCCESS);
		@SuppressWarnings("unchecked")
		Map<String, Object> input = (Map<String, Object>) sent.get(0).input();
		assertThat(input).containsEntry("contentBase64",
				java.util.Base64.getEncoder().encodeToString(bytes))
				.containsEntry("mediaType", ImportCommand.DOCX)
				.containsEntry("fileName", "Spec.DOCX").doesNotContainKey("text");
		assertThat(ImportCommand.mediaType(Path.of("a.pdf"))).isEqualTo(ImportCommand.PDF);
	}

	@Test
	void startRefusesAWord97DocWithAHint() throws Exception {
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> {
			throw new AssertionError("nothing is sent");
		}, mock(QueryGateway.class));
		start.project = "Demo";
		start.file = Files.write(dir.resolve("old.doc"), new byte[] { 1 });

		java.io.PrintStream err = System.err;
		java.io.ByteArrayOutputStream printed = new java.io.ByteArrayOutputStream();
		System.setErr(new java.io.PrintStream(printed, true, StandardCharsets.UTF_8));
		try {
			assertThat(start.call()).isEqualTo(ExitCode.USAGE);
		} finally {
			System.setErr(err);
		}
		assertThat(printed.toString(StandardCharsets.UTF_8)).contains("save a .doc as .docx");
	}

	/** #587: --mode model sends no document, only the project, the mode and any title. */
	@Test
	void startWithModeModelProposesFromTheRequirementsWithoutAFile() throws Exception {
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), mock(QueryGateway.class));
		start.project = "Demo";
		start.mode = "model";

		assertThat(start.call()).isEqualTo(ExitCode.SUCCESS);
		@SuppressWarnings("unchecked")
		Map<String, Object> input = (Map<String, Object>) sent.get(0).input();
		assertThat(input).containsEntry("mode", "MODEL").containsEntry("projectName", "Demo")
				.doesNotContainKeys("text", "contentBase64", "mediaType", "sourceTitle");

		ImportCommand.Start withFile = new ImportCommand.Start();
		withFile.parent = command(request -> {
			throw new AssertionError("nothing is sent");
		}, mock(QueryGateway.class));
		withFile.project = "Demo";
		withFile.mode = "model";
		withFile.file = Files.writeString(dir.resolve("x.md"), "x");
		assertThat(withFile.call()).isEqualTo(ExitCode.USAGE);
	}

	/** #587: a proposed model element shows its reason, its sources and what was invented. */
	@Test
	void showGivesAModelCandidatesReasonSourcesAndInventions() {
		ImportCandidateDto till = new ImportCandidateDto(5L, 1, "SolutionElement", "Till", Map.of(),
				null, "SolutionElement:till", null, false, null, null, null, "PENDING", null, null,
				null, null, true, "Clerks ring up sales.", List.of("UC-ABC123"), false,
				List.of("technology"));
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 8L)).thenReturn(new ImportSessionDto(8L, "Demo",
				"C4 model", null, "text/markdown", "READY", null, "ron", new Date(0), new Date(0), 1,
				0, 0, 1, List.of(), List.of(till), "MODEL"));
		ImportCommand.Show show = new ImportCommand.Show();
		show.parent = command(request -> null, queries);
		show.project = "Demo";
		show.session = 8L;

		java.io.PrintStream out = System.out;
		java.io.ByteArrayOutputStream printed = new java.io.ByteArrayOutputStream();
		System.setOut(new java.io.PrintStream(printed, true, StandardCharsets.UTF_8));
		try {
			assertThat(show.call()).isEqualTo(ExitCode.SUCCESS);
		} finally {
			System.setOut(out);
		}
		assertThat(printed.toString(StandardCharsets.UTF_8))
				.contains("\"C4 model\" (model proposed from the requirements): READY")
				.contains("SolutionElement \"Till\"  [invented]")
				.contains("reason: Clerks ring up sales.")
				.contains("from: UC-ABC123  [a key is not in the requirements]")
				.contains("invented: technology")
				.doesNotContain("excerpt not in the document");
	}

	@Test
	void startRefusesAnUnknownMode() throws Exception {
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(request -> {
			throw new AssertionError("nothing is sent");
		}, mock(QueryGateway.class));
		start.project = "Demo";
		start.file = Files.writeString(dir.resolve("idea.md"), "x");
		start.mode = "guess";
		assertThat(start.call()).isEqualTo(ExitCode.USAGE);
	}

	@Test
	void showMarksAnInferredCandidateAndItsAssumption() {
		ImportCandidateDto inferred = new ImportCandidateDto(4L, 4, "Story", "Reserve a tool ahead",
				Map.of(), null, "Story:reserve a tool ahead", "", false, null, null, null,
				"PENDING", null, null, null, "Members plan weekend projects.", true);
		QueryGateway queries = mock(QueryGateway.class);
		ImportSessionDto drafted = new ImportSessionDto(7L, "Demo", "Library", null, "text/plain",
				"READY", null, "ron", new Date(0), new Date(0), 1, 0, 0, 1, List.of(),
				List.of(inferred), "PROPOSE");
		when(queries.getImportSession("Demo", 7L)).thenReturn(drafted);
		ImportCommand.Show show = new ImportCommand.Show();
		show.parent = command(request -> null, queries);
		show.project = "Demo";
		show.session = 7L;

		java.io.PrintStream out = System.out;
		java.io.ByteArrayOutputStream printed = new java.io.ByteArrayOutputStream();
		System.setOut(new java.io.PrintStream(printed, true, StandardCharsets.UTF_8));
		try {
			assertThat(show.call()).isEqualTo(ExitCode.SUCCESS);
		} finally {
			System.setOut(out);
		}
		assertThat(printed.toString(StandardCharsets.UTF_8))
				.contains("\"Library\" (drafted from an idea): READY")
				.contains("Story \"Reserve a tool ahead\"  [inferred]")
				.contains("assumes: Members plan weekend projects.")
				.doesNotContain("excerpt not in the document");
	}

	@Test
	void applyWithAcceptAllAcceptsThePendingCandidatesFirst() {
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 7L)).thenReturn(session("READY", List.of(
				candidate(1L, "PENDING"), candidate(2L, "REJECTED"), candidate(3L, "PENDING"))));
		ImportCommand.Apply apply = new ImportCommand.Apply();
		apply.parent = command(request -> new GatewayResult(request.commandType(),
				"ApplyDocumentImport".equals(request.commandType())
						? new ApplyDocumentImportResultDto(7L, false, 2, 0, 0, 0, 0, 0, 0, List.of())
						: null), queries);
		apply.project = "Demo";
		apply.session = 7L;
		apply.acceptAll = true;

		assertThat(apply.call()).isEqualTo(ExitCode.SUCCESS);
		assertThat(sent).extracting(GatewayRequest::commandType)
				.containsExactly("DecideImportCandidates", "ApplyDocumentImport");
		@SuppressWarnings("unchecked")
		Map<String, Object> decide = (Map<String, Object>) sent.get(0).input();
		assertThat(decide).containsEntry("candidateIds", List.of(1L, 3L))
				.containsEntry("decision", "ACCEPTED");
	}

	private ImportCommand command(CommandGateway commands, QueryGateway queries) {
		RequelCli root = new RequelCli();
		root.url = "http://localhost:8080";
		root.output = OutputFormat.TEXT;
		ImportCommand command = new ImportCommand();
		command.parent = root;
		command.commandGatewayOverride = request -> {
			sent.add(request);
			return commands.execute(request);
		};
		command.queryGatewayOverride = queries;
		return command;
	}

	private static ImportSessionDto session(String status, List<ImportCandidateDto> candidates) {
		return new ImportSessionDto(7L, "Demo", "library.md", "library.md", "text/markdown",
				status, null, "ron", new Date(0), new Date(0), candidates.size(), 0, 0,
				candidates.size(), List.of(), candidates, "EXTRACT");
	}

	private static ImportCandidateDto candidate(Long id, String decision) {
		return new ImportCandidateDto(id, id.intValue(), "Goal", "Goal " + id, Map.of(), null,
				"Goal:goal " + id, "x", true, null, null, null, decision, null, null, null, null, false);
	}
}
