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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.UserRef;
import com.rreganjr.requel.assistant.core.context.EntityContextPackBuilder;
import com.rreganjr.requel.assistant.core.definition.AssistantDefinition;
import com.rreganjr.requel.assistant.core.definition.AssistantDefinitionValidator;
import com.rreganjr.requel.assistant.core.definition.BundledDefinitions;
import com.rreganjr.requel.assistant.core.persistence.AssistantUsageRepository;
import com.rreganjr.requel.project.DocumentImportTarget;

/**
 * #503: the document extraction assistant: chunking, the prompt, and merging the candidates of
 * every piece.
 */
class DocumentExtractionAssistantTest {

	private final ObjectMapper objectMapper = new ObjectMapper();
	private final List<AiAnalysisRequest> requests = new ArrayList<>();
	private final List<Object> replies = new ArrayList<>();

	private final AiAnalysisClient client = new AiAnalysisClient() {
		@Override
		public AiAnalysisResponse analyze(AiAnalysisRequest request) {
			throw new AssertionError("an extraction asks for a typed reply");
		}

		@Override
		public <T> AiTypedResponse<T> analyzeAs(AiAnalysisRequest request, Class<T> type) {
			requests.add(request);
			return new AiTypedResponse<>(type.cast(replies.remove(0)),
					AiUsage.noop("test", java.time.Duration.ZERO), Map.of());
		}
	};

	@Test
	void theBundledDefinitionIsValidAndExtractsEveryImportableType() {
		AssistantDefinition definition = definition();
		assertThat(definition.isExtract()).isTrue();
		assertThat(definition.taskType()).isEqualTo(AssistantDefinition.REQUIREMENTS_EXTRACT);
		DocumentExtractionAssistant assistant = assistant(definition);
		assertThat(assistant.types()).containsExactlyInAnyOrderElementsOf(
				DocumentImportTarget.ENTITY_TYPES);
		assertThat(assistant.instructions()).doesNotContain("{{vocabulary}}")
				.contains("- UseCase: ").contains("sourceExcerpt");
		assertThat(assistant.projectSwitchable()).isFalse();
	}

	@Test
	void aShortDocumentIsOneRequestWithTheExistingNames() throws Exception {
		replies.add(new RequirementsExtraction(List.of(goal("Loans end on time",
				"Tools come back within two weeks")), List.of("The fees section is vague.")));
		AssistantResult result = assistant(definition()).prepare(context(),
				target("# Library\n\nTools come back within two weeks.\n", 24_000)).complete().get(0);

		assertThat(requests).hasSize(1);
		AiAnalysisRequest request = requests.get(0);
		assertThat(request.targetRef()).isEqualTo(EntityRef.of("ImportSession", 9L));
		assertThat(request.outputSchemaName()).isEqualTo("RequirementsExtractOutput");
		assertThat(objectMapper.writeValueAsString(request.contextPacks()))
				.contains("Tools come back within two weeks").contains("Borrow a tool");

		@SuppressWarnings("unchecked")
		List<Map<String, Object>> candidates = (List<Map<String, Object>>) result.metadata()
				.get(DocumentExtractionAssistant.CANDIDATES);
		assertThat(candidates).hasSize(1);
		assertThat(candidates.get(0)).containsEntry("type", "Goal")
				.containsEntry("fragment", "Goal:loans end on time")
				.containsEntry("excerptFound", true);
		assertThat(result.metadata().get(DocumentExtractionAssistant.WARNINGS))
				.isEqualTo(List.of("The fees section is vague."));
	}

	@Test
	void aLongDocumentIsSentInPiecesAndTheirCandidatesMergedByFragment() {
		String section = "## Part\n\n" + "Tools come back within two weeks. ".repeat(60) + "\n";
		String text = "# Library\n\n" + section + section + section;
		replies.add(new RequirementsExtraction(List.of(goal("Loans end on time", "")), List.of()));
		replies.add(new RequirementsExtraction(List.of(goal("  loans END on time. ",
				"Every tool comes back within two weeks"), useCase()), List.of()));
		replies.add(new RequirementsExtraction(List.of(new RequirementsExtraction.Candidate(
				"Requirement", "Not a type", "x", null, null, null, null, null, null)), List.of()));
		AssistantResult result;
		try {
			result = assistant(definition()).prepare(context(), target(text, 2_500)).complete()
					.get(0);
		} catch (Exception e) {
			throw new AssertionError(e);
		}

		assertThat(requests).hasSize(3);
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> candidates = (List<Map<String, Object>>) result.metadata()
				.get(DocumentExtractionAssistant.CANDIDATES);
		assertThat(candidates).extracting(c -> c.get("fragment"))
				.containsExactly("Goal:loans end on time", "UseCase:borrow a tool");
		@SuppressWarnings("unchecked")
		Map<String, Object> goalPayload = (Map<String, Object>) candidates.get(0).get("payload");
		assertThat(goalPayload).containsEntry("name", "Loans end on time")
				.containsEntry("text", "Every tool comes back within two weeks");
		@SuppressWarnings("unchecked")
		Map<String, Object> useCase = (Map<String, Object>) candidates.get(1).get("payload");
		assertThat(useCase).containsEntry("primaryActor", "Member");
		assertThat(useCase.get("steps")).asList().hasSize(2);
		assertThat(candidates.get(1)).containsEntry("excerptFound", false);
	}

	/** #511: a proposal keeps its assumption; one quoting the idea has none. */
	@Test
	void aProposalFromAnIdeaKeepsItsAssumptions() throws Exception {
		AssistantDefinition definition = BundledDefinitions.load(objectMapper,
				new AssistantDefinitionValidator(16000)).stream()
				.filter(d -> "ai-propose-requirements".equals(d.key())).findFirst().orElseThrow();
		assertThat(definition.taskType()).isEqualTo(AssistantDefinition.REQUIREMENTS_PROPOSE);
		assertThat(definition.isImport()).isTrue();
		String idea = "Parents book a tutor and pay in the app.";
		replies.add(new RequirementsProposal(List.of(
				new RequirementsProposal.Candidate("Actor", "Parent", "A parent of a pupil.", null,
						null, null, null, null, "Parents book a tutor", null),
				new RequirementsProposal.Candidate("Goal", "Tutors are paid on time",
						"Tutors get their money soon after a session.", null, null, null, null,
						null, "", "Assumes the app pays tutors, not the parents directly.")),
				List.of("Who sets the tutor's rate?")));

		DocumentExtractionAssistant assistant = assistant(definition);
		AssistantResult result = assistant.prepare(context(AssistantDefinition.REQUIREMENTS_PROPOSE),
				target(idea, 24_000)).complete()
				.get(0);

		assertThat(requests.get(0).taskType()).isEqualTo(AssistantDefinition.REQUIREMENTS_PROPOSE);
		assertThat(requests.get(0).outputSchemaName()).isEqualTo("RequirementsProposeOutput");
		assertThat(result.summary()).startsWith("Proposed 2").endsWith("idea.");
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> candidates = (List<Map<String, Object>>) result.metadata()
				.get(DocumentExtractionAssistant.CANDIDATES);
		assertThat(candidates.get(0)).containsEntry("excerptFound", true)
				.doesNotContainKey("assumption");
		assertThat(candidates.get(1)).containsEntry("sourceExcerpt", "")
				.containsEntry("excerptFound", false)
				.containsEntry("assumption", "Assumes the app pays tutors, not the parents directly.");
	}

	/**
	 * #587: a model proposal reads the requirements, keeps each candidate's reason, cited keys
	 * (upper case) and inventions (only the known ones), names a relationship by its ends, and
	 * drops a relationship between two actors.
	 */
	@Test
	void aModelProposalKeepsItsReasonsSourcesAndInventions() throws Exception {
		AssistantDefinition definition = BundledDefinitions.load(objectMapper,
				new AssistantDefinitionValidator(16000)).stream()
				.filter(d -> "ai-propose-model".equals(d.key())).findFirst().orElseThrow();
		assertThat(definition.isModelPropose()).isTrue();
		assertThat(definition.outputSchemaName()).isEqualTo("ModelProposeOutput");
		replies.add(new ModelProposal(List.of(
				new ModelProposal.Candidate("SolutionElement", "Shop", "Sells tools.", "SYSTEM",
						null, null, true, null, null, null, "It is what we build.",
						List.of("uc-abc123"), List.of()),
				new ModelProposal.Candidate("SolutionElement", "Till", "Rings up sales.",
						"CONTAINER", "Shop", "Java", false, null, null, null, "Clerks need it.",
						List.of("UC-ABC123", "uc-abc123"), List.of("technology", "vibes")),
				new ModelProposal.Candidate("ModelRelationship", "ignored", "Rings up", null, null,
						"HTTPS", false, new ModelProposal.End("actor", "Clerk"),
						new ModelProposal.End("SolutionElement", "Till"), List.of("Check out"),
						"Clerks use the till.", List.of("UC-ABC123"), List.of()),
				new ModelProposal.Candidate("ModelRelationship", "x", "Talks", null, null, null,
						false, new ModelProposal.End("Actor", "Clerk"),
						new ModelProposal.End("Actor", "Buyer"), List.of(), "r", List.of(),
						List.of())),
				List.of("Is the till offline?")));

		AssistantResult result = assistant(definition).prepare(
				context(AssistantDefinition.MODEL_PROPOSE),
				target("# Requirements of Shop\n\n- [UC-ABC123] Check out", 24_000)).complete()
				.get(0);

		assertThat(requests.get(0).taskType()).isEqualTo(AssistantDefinition.MODEL_PROPOSE);
		Map<?, ?> pack = (Map<?, ?>) requests.get(0).contextPacks().get(0);
		assertThat(pack.containsKey("requirements")).isTrue();
		assertThat(pack.containsKey("document")).isFalse();
		assertThat(result.summary()).isEqualTo(
				"Proposed 3 model elements and relationships from the requirements.");
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> candidates = (List<Map<String, Object>>) result.metadata()
				.get(DocumentExtractionAssistant.CANDIDATES);
		assertThat(candidates).extracting(c -> c.get("name")).containsExactly("Shop", "Till",
				"Clerk → Till");
		@SuppressWarnings("unchecked")
		Map<String, Object> shop = (Map<String, Object>) candidates.get(0).get("payload");
		assertThat(shop).containsEntry("kind", "SYSTEM").containsEntry("external", true)
				.containsEntry("sources", List.of("UC-ABC123"));
		@SuppressWarnings("unchecked")
		Map<String, Object> till = (Map<String, Object>) candidates.get(1).get("payload");
		assertThat(till).containsEntry("kind", "CONTAINER").containsEntry("parent", "Shop")
				.containsEntry("external", false).containsEntry("sources", List.of("UC-ABC123"))
				.containsEntry("invented", List.of("technology"))
				.containsEntry("reason", "Clerks need it.");
		assertThat(candidates.get(2)).containsEntry("fragment", "ModelRelationship:clerk → till");
		@SuppressWarnings("unchecked")
		Map<String, Object> uses = (Map<String, Object>) candidates.get(2).get("payload");
		assertThat(uses).containsEntry("from", Map.of("type", "Actor", "name", "Clerk"))
				.containsEntry("useCases", List.of("Check out"));
		assertThat(result.metadata().get(DocumentExtractionAssistant.WARNINGS))
				.isEqualTo(List.of("Is the till offline?"));
	}

	@Test
	void mergeDropsUnknownTypesAndNamelessCandidates() {
		List<Map<String, Object>> merged = DocumentExtractionAssistant.merge(List.of(
				goal("", "nameless"), new RequirementsExtraction.Candidate("Scenario", "S", "t",
						null, null, null, null, null, null), goal("Keep", "t")),
				Set.of("Goal"), "t");
		assertThat(merged).extracting(m -> m.get("name")).containsExactly("Keep");
	}

	@Test
	void chunksSplitAtHeadingsAndNeverExceedTheLimit() {
		String text = "# A\n" + "a".repeat(30) + "\n# B\n" + "b".repeat(30) + "\n";
		assertThat(DocumentChunks.split(text, 1_000)).containsExactly(text);
		List<String> pieces = DocumentChunks.split(text, 40);
		assertThat(pieces).hasSize(2).allMatch(p -> p.length() <= 40);
		assertThat(String.join("", pieces)).isEqualTo(text);

		String oneLongSection = "# Only\n" + "word ".repeat(100);
		List<String> cut = DocumentChunks.split(oneLongSection, 64);
		assertThat(cut).allMatch(p -> p.length() <= 64);
		assertThat(String.join("", cut)).isEqualTo(oneLongSection);

		String fenced = "# A\n```\n# not a heading\n```\n" + "x".repeat(40);
		assertThat(DocumentChunks.sections(fenced)).hasSize(1);
	}

	private static RequirementsExtraction.Candidate goal(String name, String text) {
		return new RequirementsExtraction.Candidate("Goal", name, text, null, null, null, null,
				null, "Tools come back within two weeks");
	}

	private static RequirementsExtraction.Candidate useCase() {
		return new RequirementsExtraction.Candidate("UseCase", "Borrow a tool", "A member borrows",
				null, "Member", List.of(new RequirementsExtraction.Step("PRIMARY_ACTOR",
						"picks a tool"), new RequirementsExtraction.Step("BOGUS", "records the loan")),
				List.of("Librarian"), List.of("Loans end on time"), "words not in the document");
	}

	private AssistantDefinition definition() {
		return BundledDefinitions.load(objectMapper, new AssistantDefinitionValidator(16000))
				.stream().filter(AssistantDefinition::isExtract).findFirst().orElseThrow();
	}

	private DocumentExtractionAssistant assistant(AssistantDefinition definition) {
		AiProperties properties = new AiProperties();
		properties.setEnabled(true);
		AiDefinitionExecutorFactory factory = new AiDefinitionExecutorFactory(client,
				mock(EntityContextPackBuilder.class), properties,
				mock(AssistantUsageRepository.class), objectMapper);
		return (DocumentExtractionAssistant) factory.executorFor(definition);
	}

	private static DocumentImportTarget target(String text, int maxChunkChars) {
		return new DocumentImportTarget(9L, 2L, "Tool library", text,
				Map.of("UseCase", List.of("Borrow a tool")), maxChunkChars);
	}

	private static AssistantContext context() {
		return context(AssistantDefinition.REQUIREMENTS_EXTRACT);
	}

	private static AssistantContext context(String taskType) {
		return new AssistantContext(UUID.randomUUID(), new UserRef(3L, "human"),
				new UserRef(4L, "assistant"), EntityRef.of("Project", 2L), taskType, Locale.ROOT,
				Clock.systemUTC(), Map.of());
	}

	// ---- #565: skips, a wrong target, a failing provider and redaction ----------------------

	@Test
	void anotherTaskOrAiSwitchedOffSkipsWithoutAProviderCall() throws Exception {
		DocumentExtractionAssistant assistant = assistant(definition());
		assertThat(assistant.displayName()).isNotBlank();
		assertThat(assistant.targetType()).isEqualTo(Object.class);

		AssistantResult other = assistant.analyze(context("SOMETHING_ELSE"), target("x", 24_000));
		assertThat(other.summary()).startsWith("Not a " + AssistantDefinition.REQUIREMENTS_EXTRACT + " run");

		AiProperties off = new AiProperties();
		off.setEnabled(false);
		AiDefinitionExecutorFactory factory = new AiDefinitionExecutorFactory(client,
				mock(EntityContextPackBuilder.class), off, mock(AssistantUsageRepository.class), objectMapper);
		AssistantResult disabled = ((DocumentExtractionAssistant) factory.executorFor(definition()))
				.analyze(context(), target("x", 24_000));
		assertThat(disabled.summary()).contains("AI analysis is disabled");
		assertThat(requests).isEmpty();
	}

	@Test
	void anExtractionRunsOnlyOnADocumentImport() {
		assertThatThrownBy(() -> assistant(definition()).prepare(context(), "not a document"))
				.isInstanceOf(com.rreganjr.requel.assistant.api.AssistantException.class)
				.hasMessage("An extraction runs on a document import");
	}

	@Test
	void aProviderFailureFailsTheRunWithItsMessage() {
		AiAnalysisClient failing = new AiAnalysisClient() {
			@Override
			public AiAnalysisResponse analyze(AiAnalysisRequest request) {
				throw new AssertionError("typed only");
			}

			@Override
			public <T> AiTypedResponse<T> analyzeAs(AiAnalysisRequest request, Class<T> type)
					throws AiAnalysisException {
				throw new AiAnalysisException("rate limited");
			}
		};
		AiProperties properties = new AiProperties();
		properties.setEnabled(true);
		DocumentExtractionAssistant assistant = (DocumentExtractionAssistant) new AiDefinitionExecutorFactory(
				failing, mock(EntityContextPackBuilder.class), properties,
				mock(AssistantUsageRepository.class), objectMapper).executorFor(definition());

		assertThatThrownBy(() -> assistant.prepare(context(), target("# Doc\nText.", 24_000)).complete())
				.isInstanceOf(com.rreganjr.requel.assistant.api.AssistantException.class)
				.hasMessageContaining("failed: rate limited");
	}

	@Test
	void eachPieceIsRedactedAndTheCountRecordedAndARecordingFailureIsIgnored() throws Exception {
		replies.add(new RequirementsExtraction(List.of(), null));
		AiProperties properties = new AiProperties();
		properties.setEnabled(true);
		AiDefinitionExecutorFactory factory = new AiDefinitionExecutorFactory(client,
				mock(EntityContextPackBuilder.class), properties, mock(AssistantUsageRepository.class),
				objectMapper);
		factory.setRedactionPolicy((field, value, notes) -> {
			notes.add("email");
			return value.replace("ron@example.com", "[email]");
		});
		com.rreganjr.requel.assistant.core.AssistantRunStore runStore = mock(
				com.rreganjr.requel.assistant.core.AssistantRunStore.class);
		doThrow(new IllegalStateException("db down")).when(runStore).recordRedactions(any(), anyInt(), any());
		factory.setRunStore(runStore);
		AssistantContext context = context();

		AssistantResult result = ((DocumentExtractionAssistant) factory.executorFor(definition()))
				.prepare(context, target("# Doc\nMail ron@example.com.", 24_000)).complete().get(0);

		assertThat(objectMapper.writeValueAsString(requests.get(0).contextPacks()))
				.contains("[email]").doesNotContain("ron@example.com");
		verify(runStore).recordRedactions(eq(context.runId()), eq(1), any());
		assertThat(result.summary()).isEqualTo("Extracted 0 candidate requirements from 1 part of the document.");
	}

	@Test
	void nothingRedactedRecordsNothing() throws Exception {
		replies.add(new RequirementsExtraction(null, List.of("  ")));
		AiProperties properties = new AiProperties();
		properties.setEnabled(true);
		AiDefinitionExecutorFactory factory = new AiDefinitionExecutorFactory(client,
				mock(EntityContextPackBuilder.class), properties, mock(AssistantUsageRepository.class),
				objectMapper);
		com.rreganjr.requel.assistant.core.AssistantRunStore runStore = mock(
				com.rreganjr.requel.assistant.core.AssistantRunStore.class);
		factory.setRunStore(runStore);
		factory.setRedactionPolicy((field, value, notes) -> value);

		AssistantResult result = ((DocumentExtractionAssistant) factory.executorFor(definition()))
				.prepare(context(), target("# Doc\nPlain.", 24_000)).complete().get(0);

		verifyNoInteractions(runStore);
		assertThat(result.metadata().get(DocumentExtractionAssistant.WARNINGS)).isEqualTo(List.of());
	}
}
