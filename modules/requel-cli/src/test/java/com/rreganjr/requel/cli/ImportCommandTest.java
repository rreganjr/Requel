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

	// ---- #565: output formats, failures and the wait ------------------------------------------

	/** Runs {@code body} with System.out and System.err captured; returns {out, err}. */
	private static String[] captured(java.util.concurrent.Callable<Integer> body, int expectedExit)
			throws Exception {
		java.io.PrintStream out = System.out;
		java.io.PrintStream err = System.err;
		java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
		java.io.ByteArrayOutputStream e = new java.io.ByteArrayOutputStream();
		System.setOut(new java.io.PrintStream(o, true, StandardCharsets.UTF_8));
		System.setErr(new java.io.PrintStream(e, true, StandardCharsets.UTF_8));
		try {
			assertThat(body.call()).isEqualTo(expectedExit);
		} finally {
			System.setOut(out);
			System.setErr(err);
		}
		return new String[] { o.toString(StandardCharsets.UTF_8), e.toString(StandardCharsets.UTF_8) };
	}

	private ImportCommand.Start start(CommandGateway commands, QueryGateway queries) {
		ImportCommand.Start start = new ImportCommand.Start();
		start.parent = command(commands, queries);
		start.project = "Demo";
		start.timeoutSeconds = 600;
		return start;
	}

	@Test
	void theBareCommandPrintsItsUsageAndTheDefaultGatewaysAreRest() throws Exception {
		ImportCommand bare = new ImportCommand();
		bare.parent = new RequelCli();
		bare.parent.url = "http://localhost:8080";
		String[] printed = captured(() -> {
			bare.run();
			return 0;
		}, 0);
		assertThat(printed[1]).contains("Use: requel import start|show|apply");
		assertThat(bare.commands()).isInstanceOf(com.rreganjr.requel.gateway.rest.RestCommandGateway.class);
		assertThat(bare.queries()).isInstanceOf(com.rreganjr.requel.gateway.rest.RestQueryGateway.class);
	}

	@Test
	void startNeedsAFileExceptForAModelAndSaysWhenItCannotReadOne() throws Exception {
		ImportCommand.Start noFile = start(request -> {
			throw new AssertionError("nothing is sent");
		}, mock(QueryGateway.class));
		assertThat(captured(noFile::call, ExitCode.USAGE)[1]).contains("--file is required");

		ImportCommand.Start missing = start(request -> {
			throw new AssertionError("nothing is sent");
		}, mock(QueryGateway.class));
		missing.file = dir.resolve("gone.md");
		assertThat(captured(missing::call, ExitCode.USAGE)[1]).contains("Could not read").contains("gone.md");
	}

	@Test
	void startUsesTheGivenTitleAndAModelKeepsItsTitle() throws Exception {
		ImportCommand.Start titled = start(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), mock(QueryGateway.class));
		titled.file = Files.writeString(dir.resolve("v2.md"), "x");
		titled.title = "Library spec";
		titled.mode = " Extract ";
		captured(titled::call, ExitCode.SUCCESS);

		ImportCommand.Start model = start(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), mock(QueryGateway.class));
		model.mode = "MODEL";
		model.title = "Shop model";
		captured(model::call, ExitCode.SUCCESS);

		@SuppressWarnings("unchecked")
		Map<String, Object> first = (Map<String, Object>) sent.get(0).input();
		@SuppressWarnings("unchecked")
		Map<String, Object> second = (Map<String, Object>) sent.get(1).input();
		assertThat(first).containsEntry("sourceTitle", "Library spec").containsEntry("mode", "EXTRACT");
		assertThat(second).containsEntry("sourceTitle", "Shop model").containsEntry("mode", "MODEL");
	}

	@Test
	void startPrintsJsonWhenAskedAndTheReviewHintWhenReady() throws Exception {
		ImportCommand.Start json = start(request -> new GatewayResult(request.commandType(),
				session("READY", List.of())), mock(QueryGateway.class));
		json.file = Files.writeString(dir.resolve("a.md"), "x");
		json.parent.parent.output = OutputFormat.JSON;
		String out = captured(json::call, ExitCode.SUCCESS)[0];
		assertThat(out).contains("\"status\" : \"READY\"").contains("\"id\" : 7");

		ImportCommand.Start text = start(request -> new GatewayResult(request.commandType(),
				session("READY", List.of())), mock(QueryGateway.class));
		text.file = Files.writeString(dir.resolve("b.md"), "x");
		assertThat(captured(text::call, ExitCode.SUCCESS)[0])
				.contains("Import #7 \"library.md\": READY, 0 candidates (0 accepted, 0 rejected, 0 pending)")
				.contains("Review with: requel import show --project \"Demo\" --session 7");
	}

	@Test
	void aFailedExtractionExitsWithARequestErrorAndShowsWhy() throws Exception {
		ImportSessionDto failed = new ImportSessionDto(7L, "Demo", "library.md", "library.md",
				"text/markdown", "FAILED", "the model did not answer", "ron", new Date(0), new Date(0),
				0, 0, 0, 0, List.of(), List.of(), "EXTRACT");
		ImportCommand.Start start = start(request -> new GatewayResult(request.commandType(), failed),
				mock(QueryGateway.class));
		start.file = Files.writeString(dir.resolve("c.md"), "x");
		assertThat(captured(start::call, ExitCode.REQUEST_ERROR)[0])
				.contains("FAILED (the model did not answer)").doesNotContain("Review with");
	}

	@Test
	void theWaitStopsAtTheTimeoutAndWhenInterrupted() throws Exception {
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 7L)).thenReturn(session("EXTRACTING", List.of()));
		ImportCommand.Start timeout = start(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), queries);
		timeout.file = Files.writeString(dir.resolve("d.md"), "x");
		timeout.waitForIt = true;
		timeout.timeoutSeconds = 0;
		assertThat(captured(timeout::call, ExitCode.SUCCESS)[0])
				.contains("Import #7 \"library.md\": EXTRACTING").doesNotContain("candidates");
		org.mockito.Mockito.verifyNoInteractions(queries);

		ImportCommand.Start interrupted = start(request -> new GatewayResult(request.commandType(),
				session("EXTRACTING", List.of())), queries);
		interrupted.file = Files.writeString(dir.resolve("e.md"), "x");
		interrupted.waitForIt = true;
		Thread.currentThread().interrupt();
		try {
			assertThat(interrupted.call()).isEqualTo(ExitCode.REQUEST_ERROR);
			assertThat(Thread.currentThread().isInterrupted()).isTrue();
		} finally {
			Thread.interrupted();
		}
	}

	@Test
	void aGatewayErrorIsPrintedWithItsExitCode() throws Exception {
		ImportCommand.Start start = start(request -> {
			throw new com.rreganjr.requel.gateway.GatewayException(
					com.rreganjr.requel.gateway.GatewayException.Kind.UNAUTHORIZED, "sign in first");
		}, mock(QueryGateway.class));
		start.file = Files.writeString(dir.resolve("f.md"), "x");
		assertThat(captured(start::call, ExitCode.AUTH)[1]).contains("Error [UNAUTHORIZED]: sign in first");

		ImportCommand.Apply apply = new ImportCommand.Apply();
		apply.parent = command(request -> {
			throw new com.rreganjr.requel.gateway.GatewayException(
					com.rreganjr.requel.gateway.GatewayException.Kind.NOT_FOUND, "no import 7");
		}, mock(QueryGateway.class));
		apply.project = "Demo";
		apply.session = 7L;
		assertThat(captured(apply::call, ExitCode.REQUEST_ERROR)[1]).contains("Error [NOT_FOUND]: no import 7");
	}

	@Test
	void showListsWarningsMatchesExcerptsAndApplyResultsOrJson() throws Exception {
		ImportCandidateDto updates = new ImportCandidateDto(1L, 1, "Goal", "Lend tools", Map.of(), null,
				"Goal:lend tools", "lend", true, 42L, "Lend tools", "old", "ACCEPTED", "UPDATED", null,
				42L, null, false);
		ImportCandidateDto unbacked = new ImportCandidateDto(2L, 2, "Story", "Pay a fine", Map.of(), null,
				"Story:pay a fine", "fines", false, null, null, null, "PENDING", null, null, null, " ",
				false);
		ImportSessionDto ready = new ImportSessionDto(7L, "Demo", "library.md", "library.md",
				"text/markdown", "READY", null, "ron", new Date(0), new Date(0), 2, 1, 0, 1,
				List.of("The document was cut at 50,000 characters."), List.of(updates, unbacked), "EXTRACT");
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 7L)).thenReturn(ready);
		ImportCommand.Show show = new ImportCommand.Show();
		show.parent = command(request -> null, queries);
		show.project = "Demo";
		show.session = 7L;

		assertThat(captured(show::call, ExitCode.SUCCESS)[0])
				.contains("  ! The document was cut at 50,000 characters.")
				.contains("#1  ACCEPTED  Goal \"Lend tools\"  (updates Goal 42)  -> UPDATED")
				.contains("#2  PENDING  Story \"Pay a fine\"  [excerpt not in the document]")
				.doesNotContain("assumes:");

		show.parent.parent.output = OutputFormat.JSON;
		assertThat(captured(show::call, ExitCode.SUCCESS)[0]).contains("\"warnings\" : [");
	}

	@Test
	void showSaysWhenAnUpdateLeavesAUseCasesSteps() throws Exception {
		ImportCandidateDto useCase = new ImportCandidateDto(3L, 1, "UseCase", "Borrow a tool", Map.of(),
				null, "UseCase:borrow a tool", "borrow", true, 43L, "Borrow a tool", "old", "PENDING", null,
				null, null, null, false).withMatched(Map.of("steps", List.of()), true,
						null);
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 7L)).thenReturn(session("READY", List.of(useCase)));
		ImportCommand.Show show = new ImportCommand.Show();
		show.parent = command(request -> null, queries);
		show.project = "Demo";
		show.session = 7L;

		assertThat(captured(show::call, ExitCode.SUCCESS)[0])
				.contains("\"Borrow a tool\"  (updates UseCase 43, keeping its steps)");
	}

	/** #619: an import applied in part in the web app says how many are done; others read as before. */
	@Test
	void theSummaryCountsAppliedCandidatesOnlyWhenThereAreSome() {
		assertThat(ImportCommand.summary(session("READY", List.of(candidate(1L, "PENDING")))))
				.endsWith("1 candidates (0 accepted, 0 rejected, 1 pending)");
		ImportSessionDto partly = new ImportSessionDto(7L, "Demo", "library.md", "library.md",
				"text/markdown", "READY", null, "ron", new Date(0), new Date(0), 5, 0, 1, 2, List.of(),
				List.of(), "EXTRACT", 0, 0, 2, 0);
		assertThat(ImportCommand.summary(partly))
				.endsWith("5 candidates (0 accepted, 1 rejected, 2 pending, 2 applied)");
	}

	@Test
	void applyReportsEachOutcomeKeepsAConflictedImportAndFailsOnARefusal() throws Exception {
		ImportCandidateDto refused = new ImportCandidateDto(3L, 3, "Goal", "Audit", Map.of(), null,
				"Goal:audit", "x", true, null, null, null, "ACCEPTED", "REFUSED",
				"You may not edit goals in Demo.", null, null, false);
		ImportCandidateDto quiet = candidate(4L, "ACCEPTED");
		QueryGateway queries = mock(QueryGateway.class);
		when(queries.getImportSession("Demo", 7L)).thenReturn(session("READY", List.of(quiet)));
		ImportCommand.Apply apply = new ImportCommand.Apply();
		apply.parent = command(request -> new GatewayResult(request.commandType(),
				new ApplyDocumentImportResultDto(7L, true, 1, 2, 3, 4, 5, 1, 0, List.of(refused, quiet))),
				queries);
		apply.project = "Demo";
		apply.session = 7L;
		apply.acceptAll = true;

		assertThat(captured(apply::call, ExitCode.REQUEST_ERROR)[0])
				.contains("Created 1, updated 2, unchanged 3, conflicts 4, ambiguous 5, refused 1, failed 0."
						+ " The import is kept until its conflicts are resolved.")
				.contains("#3 Goal \"Audit\": REFUSED - You may not edit goals in Demo.")
				.doesNotContain("#4 Goal");
		assertThat(sent).extracting(GatewayRequest::commandType).containsExactly("ApplyDocumentImport");

		sent.clear();
		ImportCommand.Apply json = new ImportCommand.Apply();
		json.parent = command(request -> new GatewayResult(request.commandType(),
				new ApplyDocumentImportResultDto(7L, false, 1, 0, 0, 0, 0, 0, 0, List.of())), queries);
		json.parent.parent.output = OutputFormat.JSON;
		json.project = "Demo";
		json.session = 7L;
		assertThat(captured(json::call, ExitCode.SUCCESS)[0]).contains("\"created\" : 1");
	}
}
