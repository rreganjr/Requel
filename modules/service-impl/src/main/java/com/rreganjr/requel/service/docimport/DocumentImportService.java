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
package com.rreganjr.requel.service.docimport;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.TimeUnit;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ImportCandidateDecision;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.TextEntity;
import com.rreganjr.requel.project.impl.ProvenanceEntityTypes;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.ImportAvailabilityDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.api.dto.StartDocumentImportInput;
import com.rreganjr.requel.service.api.dto.UpsertFromSourceResultDto;
import com.rreganjr.requel.service.command.ApiCommandFactory;
import com.rreganjr.requel.service.command.NotFoundInputException;
import com.rreganjr.requel.service.stream.StreamEventPublisher;

/**
 * #503: document import. A user starts an import with a text or Markdown document; the AI
 * provider extracts candidate requirements in the background ({@link DocumentImportExtraction});
 * the user accepts, edits or rejects each; applying runs the accepted ones through
 * {@code UpsertFromSource}, so each entity is linked to the document and a re-import updates
 * rather than duplicates.
 */
@Service
public class DocumentImportService {

	private static final Logger log = LoggerFactory.getLogger(DocumentImportService.class);

	/** The source system an imported entity is linked to. */
	public static final String SOURCE_SYSTEM = "document";

	/** #511: the source system an entity drafted from an idea is linked to. */
	public static final String IDEA_SOURCE_SYSTEM = "idea";

	/** The stream target type a session's changes are published on. */
	public static final String STREAM_TYPE = DocumentImportTarget.TARGET_TYPE;

	public static final String TEXT_PLAIN = "text/plain";
	public static final String TEXT_MARKDOWN = "text/markdown";
	/** #563: Word (.docx) and PDF, read from their bytes into Markdown. */
	public static final String DOCX =
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
	public static final String PDF = "application/pdf";
	/** #563: Word 97-2003, refused with a message to save it as .docx. */
	public static final String DOC = "application/msword";
	public static final List<String> MEDIA_TYPES = List.of(TEXT_PLAIN, TEXT_MARKDOWN, DOCX, PDF);

	/** Apply outcomes besides UpsertFromSource's statuses. */
	public static final String REFUSED = "REFUSED";
	public static final String FAILED = "FAILED";

	private static final Set<String> DONE = Set.of("CREATED", "UPDATED", "UNCHANGED");
	private static final Set<String> LEFT_TO_RESOLVE = Set.of("CONFLICT", "AMBIGUOUS");
	private static final Set<String> RUN_IN_FLIGHT = Set.of("QUEUED", "RUNNING");

	/** The edit command an entity type is upserted with. */
	private static final Map<String, String> EDIT_COMMANDS = Map.of("Goal", "EditGoal", "Story",
			"EditStory", "Actor", "EditActor", "UseCase", "EditUseCase", "GlossaryTerm",
			"EditGlossaryTerm");

	private final DocumentImportStore store;
	private final ProjectRepository projectRepository;
	private final ObjectProvider<DocumentImportExtraction> extraction;
	private final ObjectProvider<ApiCommandFactory> apiCommandFactory;
	private final ObjectProvider<CommandHandler> commandHandler;
	private final ObjectProvider<StreamEventPublisher> streamEventPublisher;
	private final ObjectMapper objectMapper;
	private final TransactionTemplate perCandidate;

	@PersistenceContext
	private EntityManager entityManager;

	@Value("${requel.import.max-text-chars:200000}")
	private int maxTextChars = 200_000;

	@Value("${requel.import.max-upload-bytes:10485760}")
	private long maxUploadBytes = 10_485_760L;

	@Value("${requel.import.retention-days:14}")
	private int retentionDays = 14;

	public DocumentImportService(DocumentImportStore store, ProjectRepository projectRepository,
			ObjectProvider<DocumentImportExtraction> extraction,
			ObjectProvider<ApiCommandFactory> apiCommandFactory,
			ObjectProvider<CommandHandler> commandHandler,
			ObjectProvider<StreamEventPublisher> streamEventPublisher, ObjectMapper objectMapper,
			PlatformTransactionManager transactionManager) {
		this.store = store;
		this.projectRepository = projectRepository;
		this.extraction = extraction;
		this.apiCommandFactory = apiCommandFactory;
		this.commandHandler = commandHandler;
		this.streamEventPublisher = streamEventPublisher;
		this.objectMapper = objectMapper;
		this.perCandidate = new TransactionTemplate(transactionManager);
		this.perCandidate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	public long maxUploadBytes() {
		return maxUploadBytes;
	}

	public int maxTextChars() {
		return maxTextChars;
	}

	// ---- availability and start ------------------------------------------------------------

	/**
	 * Null when an import of {@code mode} can start in {@code project}; otherwise why not. A null
	 * project asks about one not created yet (server settings and bundled definitions).
	 */
	public String unavailableReason(Project project, ImportMode mode) {
		DocumentImportExtraction ai = extraction.getIfAvailable();
		return ai == null ? "AI is off on this server, so requirements can't be "
				+ (mode == ImportMode.PROPOSE ? "drafted from an idea." : "imported.")
				: ai.unavailableReason(project, mode);
	}

	public ImportAvailabilityDto availability(Project project, ImportMode mode) {
		String reason = unavailableReason(project, mode);
		return new ImportAvailabilityDto(reason == null, reason, maxUploadBytes, maxTextChars,
				MEDIA_TYPES);
	}

	/** The media type of a document: the declared one if given, else by the file's extension. */
	public static String mediaTypeOf(String declared, String fileName) {
		if (declared != null && !declared.isBlank()) {
			String type = declared.strip().toLowerCase(Locale.ROOT);
			int semicolon = type.indexOf(';');
			type = semicolon < 0 ? type : type.substring(0, semicolon).strip();
			if (type.equals("text/x-markdown")) {
				return TEXT_MARKDOWN;
			}
			if (type.equals("application/x-pdf")) {
				return PDF;
			}
			if (MEDIA_TYPES.contains(type)) {
				return type;
			}
			if (!type.equals("application/octet-stream")) {
				return type;
			}
		}
		String name = fileName == null ? "" : fileName.toLowerCase(Locale.ROOT);
		if (name.endsWith(".md") || name.endsWith(".markdown")) {
			return TEXT_MARKDOWN;
		}
		if (name.endsWith(".txt") || name.endsWith(".text")) {
			return TEXT_PLAIN;
		}
		if (name.endsWith(".docx")) {
			return DOCX;
		}
		if (name.endsWith(".pdf")) {
			return PDF;
		}
		if (name.endsWith(".doc")) {
			return DOC;
		}
		return name.isEmpty() ? TEXT_MARKDOWN : "application/octet-stream";
	}

	/** #563: why a document of {@code mediaType} can't be imported, for the user. */
	public static String unsupported(String mediaType, String fileName) {
		if (DOC.equals(mediaType)) {
			return DocxTextReader.OLD_WORD;
		}
		return "Only text, Markdown, Word (.docx) and PDF documents can be imported (.txt, .md,"
				+ " .docx, .pdf); " + (fileName == null || fileName.isBlank() ? "this one"
						: fileName) + " is " + mediaType + ".";
	}

	/**
	 * Start an import: check the document and that an extraction can run, store the session and
	 * queue the extraction (it starts when the caller's transaction commits).
	 */
	@Transactional
	public ImportSessionDto start(Project project, User user, StartDocumentImportInput input) {
		ImportMode mode = modeOf(input.mode());
		String what = mode == ImportMode.PROPOSE ? "idea" : "document";
		String mediaType = mediaTypeOf(input.mediaType(), input.fileName());
		if (!MEDIA_TYPES.contains(mediaType)) {
			throw new IllegalArgumentException(unsupported(mediaType, input.fileName()));
		}
		String text = input.text() == null ? "" : input.text();
		byte[] content = null;
		if (input.contentBase64() != null && !input.contentBase64().isBlank()) {
			if (!text.isBlank()) {
				throw new IllegalArgumentException("Give the document as text or as contentBase64,"
						+ " not both.");
			}
			content = decode(input.contentBase64());
		} else if (DocumentReaders.isBinary(mediaType)) {
			throw new IllegalArgumentException("A Word or PDF document is sent as contentBase64"
					+ " (or uploaded as a file), not as text.");
		} else {
			checkText(text, what);
		}
		String title = input.sourceTitle() == null ? "" : input.sourceTitle().strip();
		if (title.isEmpty()) {
			throw new IllegalArgumentException("sourceTitle is required: it names the " + what + ".");
		}
		if (title.length() > 255) {
			throw new IllegalArgumentException("sourceTitle is longer than 255 characters.");
		}
		String reason = unavailableReason(project, mode);
		if (reason != null) {
			throw new DocumentImportUnavailableException(reason);
		}
		if (content != null) {
			// read only once the import can run: a large PDF is not parsed to be refused
			text = DocumentReaders.read(content, mediaType, input.fileName());
			checkText(text, what);
		}
		DocumentImportSession session = store.create(project.getId(), mode, title,
				input.fileName() == null || input.fileName().isBlank() ? null
						: input.fileName().strip(),
				mediaType, text, user);
		String runId = extraction.getObject().start(session, user);
		if (runId == null) {
			store.fail(session.getId(), "The extraction could not be queued.");
		} else {
			store.setRunId(session.getId(), runId);
		}
		publish(session.getId());
		return toDto(project, store.find(session.getId()).orElseThrow(), true);
	}

	private void checkText(String text, String what) {
		if (text.isBlank()) {
			throw new IllegalArgumentException("The " + what + " is empty.");
		}
		if (text.length() > maxTextChars) {
			throw new IllegalArgumentException("The " + what + " is " + text.length()
					+ " characters; the limit is " + maxTextChars
					+ " (requel.import.max-text-chars). Split it and import the parts.");
		}
	}

	/** #563: a document's bytes from contentBase64, within the upload limit. */
	private byte[] decode(String contentBase64) {
		byte[] bytes;
		try {
			bytes = java.util.Base64.getMimeDecoder().decode(contentBase64.strip());
		} catch (IllegalArgumentException e) {
			throw new IllegalArgumentException("contentBase64 is not valid base64.");
		}
		if (bytes.length > maxUploadBytes) {
			throw new IllegalArgumentException("The file is " + bytes.length + " bytes; the limit"
					+ " is " + maxUploadBytes + " (requel.import.max-upload-bytes).");
		}
		if (bytes.length == 0) {
			throw new IllegalArgumentException("The file is empty.");
		}
		return bytes;
	}

	/** #511: the mode named on a start, EXTRACT when none is. */
	public static ImportMode modeOf(String mode) {
		if (mode == null || mode.isBlank()) {
			return ImportMode.EXTRACT;
		}
		try {
			return ImportMode.valueOf(mode.strip().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException e) {
			throw new IllegalArgumentException("mode must be EXTRACT or PROPOSE, not " + mode);
		}
	}

	// ---- reads -------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public List<ImportSessionDto> list(Project project) {
		return store.list(project.getId()).stream().map(s -> toDto(project, s, false)).toList();
	}

	@Transactional(readOnly = true)
	public ImportSessionDto get(Project project, Long sessionId) {
		return toDto(project, requireSession(project, sessionId), true);
	}

	// ---- decide, discard ---------------------------------------------------------------------

	@Transactional
	public ImportSessionDto decide(Project project, Long sessionId, List<Long> candidateIds,
			String decision, Map<String, Object> editedPayload) {
		DocumentImportSession session = requireSession(project, sessionId);
		requireReviewable(session);
		ImportCandidateDecision value;
		try {
			value = ImportCandidateDecision.valueOf(decision);
		} catch (IllegalArgumentException | NullPointerException e) {
			throw new IllegalArgumentException("decision must be ACCEPTED, REJECTED or PENDING");
		}
		List<Long> ids = new ArrayList<>(new LinkedHashSet<>(candidateIds));
		if (editedPayload != null && ids.size() != 1) {
			throw new IllegalArgumentException("editedPayload is for one candidate at a time.");
		}
		Set<Long> inSession = new java.util.HashSet<>();
		session.getCandidates().forEach(c -> inSession.add(c.getId()));
		for (Long id : ids) {
			if (!inSession.contains(id)) {
				throw new NotFoundInputException("Candidate " + id + " is not in import session "
						+ sessionId);
			}
		}
		String editedJson = null;
		if (editedPayload != null) {
			Object name = editedPayload.get("name");
			if (!(name instanceof String s) || s.isBlank()) {
				throw new IllegalArgumentException("editedPayload needs a name.");
			}
			editedJson = json(editedPayload);
		}
		for (Long id : ids) {
			store.decide(id, value, editedJson);
		}
		publish(sessionId);
		return toDto(project, store.find(sessionId).orElseThrow(), true);
	}

	@Transactional
	public void discard(Project project, Long sessionId) {
		requireSession(project, sessionId);
		store.delete(sessionId);
		publish(sessionId);
	}

	// ---- apply ---------------------------------------------------------------------------------

	/** A candidate as the apply needs it, read before the persistence context is cleared. */
	private record Pending(Long id, String entityType, Map<String, Object> payload,
			String fragment, String fragmentText) {
	}

	/** One candidate's outcome. */
	private record Outcome(String status, String message, Long entityId) {
	}

	/**
	 * Apply the accepted candidates, each through {@code UpsertFromSource} in its own
	 * transaction, then the goals and actors stories and use cases name. The session is deleted
	 * unless a candidate is left in conflict or ambiguous.
	 */
	public ApplyDocumentImportResultDto apply(Project project, Long sessionId) {
		DocumentImportSession session = requireSession(project, sessionId);
		requireReviewable(session);
		String projectName = project.getName();
		String title = session.getSourceTitle();
		String locator = session.getFileName() != null ? session.getFileName() : title;
		String version = sourceVersion(session.getText());
		String system = session.getMode() == ImportMode.PROPOSE ? IDEA_SOURCE_SYSTEM : SOURCE_SYSTEM;
		List<Pending> pending = new ArrayList<>();
		for (DocumentImportCandidate c : session.getCandidates()) {
			if (c.getDecision() == ImportCandidateDecision.ACCEPTED
					&& (c.getApplyStatus() == null || !DONE.contains(c.getApplyStatus()))) {
				pending.add(new Pending(c.getId(), c.getEntityType(), payloadOf(c),
						c.getFragment(), c.getFragmentText()));
			}
		}
		pending.sort(Comparator
				.comparingInt((Pending p) -> DocumentImportTarget.ENTITY_TYPES.indexOf(p.entityType))
				.thenComparing(Pending::id));
		// Each candidate's commands run in their own persistence context; drop this one's copies
		// rather than hold them stale (BulkIssueResolver does the same).
		entityManager.flush();
		entityManager.clear();

		Map<Long, Outcome> outcomes = new LinkedHashMap<>();
		for (Pending p : pending) {
			outcomes.put(p.id, upsert(projectName, system, title, locator, version, p));
		}
		for (Pending p : pending) {
			Outcome outcome = outcomes.get(p.id);
			if (outcome.entityId != null && Set.of("CREATED", "UPDATED").contains(outcome.status)
					&& ("Story".equals(p.entityType) || "UseCase".equals(p.entityType))) {
				String problems = link(projectName, p, outcome.entityId);
				if (problems != null) {
					outcomes.put(p.id, new Outcome(outcome.status, problems, outcome.entityId));
				}
			}
		}
		return perCandidate.execute(status -> record(project, sessionId, outcomes));
	}

	/** Record the outcomes, then delete or keep the session; in its own transaction. */
	private ApplyDocumentImportResultDto record(Project project, Long sessionId,
			Map<Long, Outcome> outcomes) {
		outcomes.forEach((id, o) -> store.recordApply(id, o.status, o.message, o.entityId));
		DocumentImportSession session = store.find(sessionId).orElseThrow();
		boolean keep = session.getCandidates().stream()
				.anyMatch(c -> c.getApplyStatus() != null
						&& LEFT_TO_RESOLVE.contains(c.getApplyStatus()));
		Project current = projectRepository.findProjectByName(project.getName());
		List<ImportCandidateDto> applied = new ArrayList<>();
		String text = squash(session.getText());
		for (DocumentImportCandidate c : session.getCandidates()) {
			if (outcomes.containsKey(c.getId())) {
				applied.add(candidateDto(current, c, text));
			}
		}
		if (keep) {
			store.setStatus(sessionId, DocumentImportStatus.APPLIED);
		} else {
			store.delete(sessionId);
		}
		publish(sessionId);
		return new ApplyDocumentImportResultDto(sessionId, keep, count(outcomes, "CREATED"),
				count(outcomes, "UPDATED"), count(outcomes, "UNCHANGED"),
				count(outcomes, "CONFLICT"), count(outcomes, "AMBIGUOUS"), count(outcomes, REFUSED),
				count(outcomes, FAILED), applied);
	}

	private static int count(Map<Long, Outcome> outcomes, String status) {
		return (int) outcomes.values().stream().filter(o -> status.equals(o.status)).count();
	}

	private Outcome upsert(String projectName, String system, String title, String locator,
			String version, Pending p) {
		Map<String, Object> request = new LinkedHashMap<>();
		request.put("projectName", projectName);
		request.put("command", EDIT_COMMANDS.get(p.entityType));
		request.put("input", editInput(p.entityType, p.payload));
		request.put("system", system);
		request.put("externalId", title);
		request.put("locatorType", "PATH");
		request.put("locator", locator);
		request.put("title", title);
		request.put("sourceVersion", version);
		request.put("fragment", p.fragment);
		request.put("fragmentText", p.fragmentText != null && !p.fragmentText.isBlank()
				? p.fragmentText : json(p.payload));
		try {
			UpsertFromSourceResultDto result = perCandidate.execute(status -> {
				try {
					return (UpsertFromSourceResultDto) run("UpsertFromSource", request);
				} catch (RuntimeException e) {
					throw e;
				} catch (Exception e) {
					throw new CheckedFailure(e);
				}
			});
			String message = switch (result.status()) {
				case "CONFLICT" -> "Edited in Requel since it was imported; see issue "
						+ result.issueId() + ".";
				case "AMBIGUOUS" -> "More than one entity came from this part of the document: "
						+ result.candidates() + ".";
				default -> null;
			};
			return new Outcome(result.status(), message, result.entityId());
		} catch (RuntimeException e) {
			Throwable cause = rootOf(e);
			if (cause instanceof AuthorizationException) {
				return new Outcome(REFUSED, cause.getMessage(), null);
			}
			log.debug("Import candidate {} failed: {}", p.id, cause.toString());
			return new Outcome(FAILED, cause.getMessage() == null ? cause.toString()
					: cause.getMessage(), null);
		}
	}

	/**
	 * The goals and other actors a story or use case names, added once it exists. Names that
	 * aren't in the project are reported, and nothing else stops.
	 *
	 * @return what couldn't be linked, or null
	 */
	private String link(String projectName, Pending p, Long entityId) {
		List<String> missing = new ArrayList<>();
		try {
			perCandidate.executeWithoutResult(status -> {
				Project project = projectRepository.findProjectByName(projectName);
				for (String goalName : names(p.payload.get("goals"))) {
					Goal goal = (Goal) byName(project, "Goal", goalName);
					if (goal == null) {
						missing.add("goal " + goalName);
					} else {
						runUnchecked("AddGoalToGoalContainer", Map.of("projectName", projectName,
								"goalContainerId", entityId, "goalId", goal.getId(),
								"containerType", p.entityType));
					}
				}
				for (String actorName : names(p.payload.get("actors"))) {
					ProjectOrDomainEntity actor = byName(project, "Actor", actorName);
					if (actor == null) {
						missing.add("actor " + actorName);
					} else {
						runUnchecked("AddActorToActorContainer", Map.of("projectName",
								projectName, "actorContainerId", entityId, "actorId",
								actor.getId(), "containerType", p.entityType));
					}
				}
			});
		} catch (RuntimeException e) {
			Throwable cause = rootOf(e);
			return "Created, but its goals and actors weren't added: " + cause.getMessage();
		}
		return missing.isEmpty() ? null
				: "Not in the project, so not linked: " + String.join(", ", missing) + ".";
	}

	/** The edit command's input for a candidate's payload (UpsertFromSource adds the id). */
	static Map<String, Object> editInput(String entityType, Map<String, Object> payload) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("name", string(payload.get("name")));
		String text = string(payload.get("text"));
		switch (entityType) {
			case "Actor" -> input.put("description", text == null ? "" : text);
			case "Story" -> {
				input.put("text", text == null ? "" : text);
				String type = string(payload.get("storyType"));
				input.put("storyTypeName", "Failure".equalsIgnoreCase(type) ? "Failure" : "Success");
				String actor = string(payload.get("primaryActor"));
				if (actor != null && !actor.isBlank()) {
					input.put("primaryActorName", actor);
				}
			}
			case "UseCase" -> {
				input.put("text", text == null ? "" : text);
				String actor = string(payload.get("primaryActor"));
				// a use case needs a primary actor; the extraction is asked for one
				input.put("primaryActorName", actor == null || actor.isBlank() ? "User" : actor);
				List<Map<String, Object>> steps = new ArrayList<>();
				if (payload.get("steps") instanceof List<?> list) {
					for (Object item : list) {
						if (item instanceof Map<?, ?> step && string(step.get("name")) != null
								&& !string(step.get("name")).isBlank()) {
							Map<String, Object> s = new LinkedHashMap<>();
							s.put("name", string(step.get("name")).strip());
							s.put("isScenario", false);
							String role = string(step.get("actorRole"));
							if ("PRIMARY_ACTOR".equals(role) || "SYSTEM".equals(role)) {
								s.put("actorRole", role);
							}
							steps.add(s);
						}
					}
				}
				input.put("steps", steps);
			}
			default -> input.put("text", text == null ? "" : text);
		}
		return input;
	}

	private Object run(String commandType, Object input) throws Exception {
		ApiCommandFactory commands = apiCommandFactory.getObject();
		Object bound = objectMapper.convertValue(input, commands.getInputType(commandType));
		Command command = commandHandler.getObject().execute(commands.newCommand(commandType,
				bound));
		return commands.extractResult(commandType, command);
	}

	private void runUnchecked(String commandType, Object input) {
		try {
			run(commandType, input);
		} catch (RuntimeException e) {
			throw e;
		} catch (Exception e) {
			throw new CheckedFailure(e);
		}
	}

	/** A checked exception carried out of a transaction callback. */
	private static final class CheckedFailure extends RuntimeException {
		private static final long serialVersionUID = 1L;

		CheckedFailure(Exception cause) {
			super(cause.getMessage(), cause);
		}
	}

	private static Throwable rootOf(Throwable e) {
		Throwable cause = e;
		while ((cause instanceof CheckedFailure
				|| cause instanceof org.springframework.transaction.TransactionException)
				&& cause.getCause() != null && cause.getCause() != cause) {
			cause = cause.getCause();
		}
		Throwable walk = cause;
		while (walk != null) {
			if (walk instanceof AuthorizationException) {
				return walk;
			}
			walk = walk.getCause() == walk ? null : walk.getCause();
		}
		return cause;
	}

	// ---- matching ----------------------------------------------------------------------------

	/**
	 * The project's entity of {@code entityType} named {@code name}, ignoring case and
	 * surrounding space, or null: how a candidate is matched to what the project already has.
	 */
	public static ProjectOrDomainEntity byName(Project project, String entityType, String name) {
		if (project == null || name == null) {
			return null;
		}
		String wanted = DocumentImportTarget.normalize(name);
		for (ProjectOrDomainEntity entity : entitiesOf(project, entityType)) {
			if (DocumentImportTarget.normalize(entity.getName()).equals(wanted)) {
				return entity;
			}
		}
		return null;
	}

	/** The project's entities of an importable type. */
	public static List<? extends ProjectOrDomainEntity> entitiesOf(Project project,
			String entityType) {
		return switch (entityType) {
			case "Goal" -> List.copyOf(project.getGoals());
			case "Story" -> List.copyOf(project.getStories());
			case "Actor" -> List.copyOf(project.getActors());
			case "UseCase" -> List.copyOf(project.getUseCases());
			case "GlossaryTerm" -> List.copyOf(project.getGlossaryTerms());
			default -> List.of();
		};
	}

	/** The names the project already has, by importable type, for the extraction's prompt. */
	public static Map<String, List<String>> existingNames(Project project) {
		Map<String, List<String>> names = new LinkedHashMap<>();
		for (String type : DocumentImportTarget.ENTITY_TYPES) {
			List<String> list = new ArrayList<>();
			for (ProjectOrDomainEntity entity : entitiesOf(project, type)) {
				if (entity.getName() != null) {
					list.add(entity.getName());
				}
			}
			list.sort(String.CASE_INSENSITIVE_ORDER);
			names.put(type, List.copyOf(list));
		}
		return names;
	}

	// ---- retention ---------------------------------------------------------------------------

	/** Delete sessions untouched for {@code requel.import.retention-days}. */
	@Transactional
	public int deleteAbandoned() {
		if (retentionDays <= 0) {
			return 0;
		}
		Date cutoff = new Date(System.currentTimeMillis() - TimeUnit.DAYS.toMillis(retentionDays));
		int deleted = store.deleteUpdatedBefore(cutoff);
		if (deleted > 0) {
			log.info("Deleted {} document import session(s) untouched for {} days", deleted,
					retentionDays);
		}
		return deleted;
	}

	// ---- DTOs --------------------------------------------------------------------------------

	private DocumentImportSession requireSession(Project project, Long sessionId) {
		DocumentImportSession session = sessionId == null ? null
				: store.find(sessionId).orElse(null);
		if (session == null || !session.getProjectId().equals(project.getId())) {
			throw new NotFoundInputException("Import session not found: " + sessionId);
		}
		return session;
	}

	private static void requireReviewable(DocumentImportSession session) {
		if (session.getStatus() != DocumentImportStatus.READY
				&& session.getStatus() != DocumentImportStatus.APPLIED) {
			throw new IllegalArgumentException("Import session " + session.getId() + " is "
					+ session.getStatus() + "; candidates can be decided and applied once it is"
					+ " READY.");
		}
	}

	ImportSessionDto toDto(Project project, DocumentImportSession session, boolean detail) {
		String status = session.getStatus().name();
		String error = session.getErrorSummary();
		if (session.getStatus() == DocumentImportStatus.EXTRACTING) {
			// a run that ended without reaching the result handler (refused, skipped, failed)
			DocumentImportExtraction ai = extraction.getIfAvailable();
			Optional<DocumentImportExtraction.RunState> run = ai == null ? Optional.empty()
					: ai.runState(session.getId(), session.getMode());
			if (run.isPresent() && !RUN_IN_FLIGHT.contains(run.get().status())) {
				status = DocumentImportStatus.FAILED.name();
				error = run.get().errorSummary() != null ? run.get().errorSummary()
						: "The extraction ended without results (" + run.get().status() + ").";
			}
		}
		List<DocumentImportCandidate> candidates = session.getCandidates();
		int accepted = 0;
		int rejected = 0;
		int pendingCount = 0;
		for (DocumentImportCandidate c : candidates) {
			switch (c.getDecision()) {
				case ACCEPTED -> accepted++;
				case REJECTED -> rejected++;
				default -> pendingCount++;
			}
		}
		List<ImportCandidateDto> candidateDtos = List.of();
		if (detail) {
			String text = squash(session.getText());
			candidateDtos = candidates.stream().map(c -> candidateDto(project, c, text)).toList();
		}
		return new ImportSessionDto(session.getId(), project.getName(), session.getSourceTitle(),
				session.getFileName(), session.getMediaType(), status, error,
				session.getCreatedBy() == null ? null : session.getCreatedBy().getUsername(),
				session.getDateCreated(), session.getDateUpdated(), candidates.size(), accepted,
				rejected, pendingCount, warnings(session.getWarningsJson()), candidateDtos,
				session.getMode().name());
	}

	private ImportCandidateDto candidateDto(Project project, DocumentImportCandidate c,
			String squashedText) {
		Long entityId = c.getAppliedEntityId() != null ? c.getAppliedEntityId()
				: c.getMatchedEntityId();
		String entityName = null;
		String entityText = null;
		if (entityId != null && ProvenanceEntityTypes.BY_NAME.containsKey(c.getEntityType())) {
			Optional<ProjectOrDomainEntity> entity = ProvenanceEntityTypes.load(projectRepository,
					project, ProvenanceEntityTypes.require(c.getEntityType()), entityId);
			if (entity.isPresent()) {
				entityName = entity.get().getName();
				entityText = entity.get() instanceof TextEntity t ? t.getText() : null;
			} else if (c.getAppliedEntityId() == null) {
				entityId = null; // the matched entity is gone: the candidate creates one
			}
		}
		Map<String, Object> payload = payloadMap(c.getPayloadJson());
		String excerpt = c.getFragmentText();
		boolean found = excerpt != null && !excerpt.isBlank()
				&& squashedText.contains(squash(excerpt));
		return new ImportCandidateDto(c.getId(), c.getOrdinal(), c.getEntityType(),
				string(payload.get("name")), payload, c.getEditedPayloadJson() == null ? null
						: payloadMap(c.getEditedPayloadJson()),
				c.getFragment(), excerpt, found, c.getAppliedEntityId() == null ? entityId : null,
				entityName, entityText, c.getDecision().name(), c.getApplyStatus(),
				c.getApplyMessage(), c.getAppliedEntityId(), c.getAssumption(),
				excerpt == null || excerpt.isBlank());
	}

	private Map<String, Object> payloadOf(DocumentImportCandidate c) {
		return payloadMap(c.getEditedPayloadJson() != null ? c.getEditedPayloadJson()
				: c.getPayloadJson());
	}

	private Map<String, Object> payloadMap(String json) {
		if (json == null || json.isBlank()) {
			return Map.of();
		}
		try {
			return objectMapper.readValue(json, new TypeReference<LinkedHashMap<String, Object>>() {
			});
		} catch (JsonProcessingException e) {
			return Map.of();
		}
	}

	private List<String> warnings(String json) {
		if (json == null || json.isBlank()) {
			return List.of();
		}
		try {
			return objectMapper.readValue(json, new TypeReference<List<String>>() {
			});
		} catch (JsonProcessingException e) {
			return List.of();
		}
	}

	private String json(Object value) {
		try {
			return objectMapper.writeValueAsString(value);
		} catch (JsonProcessingException e) {
			throw new IllegalArgumentException("Not JSON: " + e.getOriginalMessage(), e);
		}
	}

	private static String string(Object value) {
		return value == null ? null : value.toString();
	}

	private static List<String> names(Object value) {
		List<String> names = new ArrayList<>();
		if (value instanceof List<?> list) {
			for (Object item : list) {
				if (item != null && !item.toString().isBlank()) {
					names.add(item.toString().strip());
				}
			}
		}
		return names;
	}

	/** Lower case, single spaces: how an excerpt is looked for in the document. */
	static String squash(String text) {
		return text == null ? "" : text.replaceAll("\\s+", " ").strip().toLowerCase(Locale.ROOT);
	}

	/** The document version an entity was seen in: the start of the text's SHA-256. */
	static String sourceVersion(String text) {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256")
					.digest(text.getBytes(StandardCharsets.UTF_8));
			return "sha256:" + HexFormat.of().formatHex(hash).substring(0, 16);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** Tell open review screens the session changed, once this transaction commits. */
	public void publish(Long sessionId) {
		StreamEventPublisher publisher = streamEventPublisher.getIfAvailable();
		if (publisher == null) {
			return;
		}
		Runnable send = () -> {
			try {
				publisher.publishTargetUpdate(STREAM_TYPE, sessionId, Map.of("sessionId", sessionId));
			} catch (RuntimeException e) {
				log.debug("Import session {} update not published: {}", sessionId, e.toString());
			}
		};
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					send.run();
				}
			});
		} else {
			send.run();
		}
	}
}
