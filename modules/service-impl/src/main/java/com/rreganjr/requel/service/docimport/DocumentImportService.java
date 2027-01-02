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
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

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

import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import com.rreganjr.command.Command;
import com.rreganjr.command.CommandHandler;
import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DocumentImportCandidate;
import com.rreganjr.requel.project.DocumentImportSession;
import com.rreganjr.requel.project.DocumentImportStatus;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.DocumentImportTarget;
import com.rreganjr.requel.project.EntitySourceLink;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ImportCandidateDecision;
import com.rreganjr.requel.project.ImportMode;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.project.ExternalSource;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProvenanceStore;
import com.rreganjr.requel.project.SourceLinkRelation;
import com.rreganjr.requel.project.SourceLinks;
import com.rreganjr.requel.project.TextEntity;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.impl.ProvenanceEntityTypes;
import com.rreganjr.requel.project.impl.command.UpsertFromSourceCommandImpl;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportResultDto;
import com.rreganjr.requel.service.api.dto.ImportAvailabilityDto;
import com.rreganjr.requel.service.api.dto.ImportCandidateDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.api.dto.StartDocumentImportInput;
import com.rreganjr.requel.service.api.dto.UpsertFromSourceResultDto;
import com.rreganjr.requel.service.command.ApiCommandFactory;
import com.rreganjr.requel.service.command.CommandInputBinding;
import com.rreganjr.requel.service.command.NotFoundInputException;
import com.rreganjr.requel.service.stream.StreamEventPublisher;

/**
 * #503: document import. A user starts an import with a text or Markdown document; the AI
 * provider extracts candidate requirements in the background ({@link DocumentImportExtraction});
 * the user accepts, edits or rejects each; applying runs the accepted ones through
 * {@code UpsertFromSource}, so each entity is linked to the document and a re-import updates
 * rather than duplicates. #718: one that matches an item the document hasn't given the project yet
 * links that item first, in the same transaction.
 */
@Service
public class DocumentImportService {

	private static final Logger log = LoggerFactory.getLogger(DocumentImportService.class);

	/** The source system an imported entity is linked to. */
	public static final String SOURCE_SYSTEM = "document";

	/** #511: the source system an entity drafted from an idea is linked to. */
	public static final String IDEA_SOURCE_SYSTEM = "idea";

	/** #587: the source system an entity of a proposed model is linked to. */
	public static final String MODEL_SOURCE_SYSTEM = "model";

	/** #587: a model proposal's title when none is given. */
	public static final String DEFAULT_MODEL_TITLE = "C4 model";

	/** #587: what a model proposal says when there is nothing to propose from. */
	public static final String NO_USE_CASES = "Add use cases first: a model is proposed from them.";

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

	/** #718: what the review says when an update replaces a use case's steps. */
	private static final String STEPS_REPLACED = "The proposed steps replace the current ones.";
	/** #718: what the review says when the steps are shown and nothing would be written. */
	private static final String STEPS_CONFLICT = "This use case or its steps were changed since the"
			+ " last import of this document, so nothing is replaced. If the document has a new"
			+ " wording, an issue gets it.";

	private static final Set<String> DONE = Set.of("CREATED", "UPDATED", "UNCHANGED");
	private static final Set<String> LEFT_TO_RESOLVE = Set.of("CONFLICT", "AMBIGUOUS");
	private static final Set<String> RUN_IN_FLIGHT = Set.of("QUEUED", "RUNNING");

	/** The edit command an entity type is upserted with. */
	private static final Map<String, String> EDIT_COMMANDS = Map.of("Goal", "EditGoal", "Story",
			"EditStory", "Actor", "EditActor", "UseCase", "EditUseCase", "GlossaryTerm",
			"EditGlossaryTerm", "SolutionElement", "EditSolutionElement", "ModelRelationship",
			"EditModelRelationship");

	/** #587: finds the goals tagged constraint for a model proposal; without it none are listed. */
	private com.rreganjr.requel.tagging.TagRepository tagRepository;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setTagRepository(com.rreganjr.requel.tagging.TagRepository tagRepository) {
		this.tagRepository = tagRepository;
	}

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
		return ai == null ? (mode == ImportMode.MODEL
				? "AI is off on this server, so a model can't be proposed."
				: "AI is off on this server, so requirements can't be "
						+ (mode == ImportMode.PROPOSE ? "drafted from an idea." : "imported."))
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
		if (mode == ImportMode.MODEL) {
			return startModel(project, user, input);
		}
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
		return dispatch(project, session, user);
	}

	/**
	 * #587: a model proposal reads the project's requirements, rendered here as the session's
	 * text so the run and the review see one snapshot.
	 */
	private ImportSessionDto startModel(Project project, User user, StartDocumentImportInput input) {
		if ((input.text() != null && !input.text().isBlank())
				|| (input.contentBase64() != null && !input.contentBase64().isBlank())) {
			throw new IllegalArgumentException("A model is proposed from the project's"
					+ " requirements; send no text or file.");
		}
		String title = input.sourceTitle() == null || input.sourceTitle().isBlank()
				? DEFAULT_MODEL_TITLE : input.sourceTitle().strip();
		if (title.length() > 255) {
			throw new IllegalArgumentException("sourceTitle is longer than 255 characters.");
		}
		String reason = unavailableReason(project, ImportMode.MODEL);
		if (reason != null) {
			throw new DocumentImportUnavailableException(reason);
		}
		if (project.getUseCases().isEmpty()) {
			throw new IllegalArgumentException(NO_USE_CASES);
		}
		String text = RequirementsDigest.render(project, constraintGoalIds(project));
		checkText(text, "list of requirements");
		DocumentImportSession session = store.create(project.getId(), ImportMode.MODEL, title,
				null, TEXT_MARKDOWN, text, user);
		return dispatch(project, session, user);
	}

	/** #587: the ids of the goals tagged constraint, by a project tag or a global one. */
	private Set<Long> constraintGoalIds(Project project) {
		Set<Long> ids = new java.util.HashSet<>();
		if (tagRepository == null) {
			return ids;
		}
		for (Long scope : java.util.Arrays.asList(project.getId(), null)) {
			com.rreganjr.requel.tagging.Tag tag = tagRepository.findTag(scope, null, "constraint");
			if (tag != null) {
				ids.addAll(tagRepository.findTaggedIds(tag.getId(), "Goal"));
			}
		}
		return ids;
	}

	/** Queue the session's run and return it. */
	private ImportSessionDto dispatch(Project project, DocumentImportSession session, User user) {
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
		if (value == ImportCandidateDecision.APPLIED) {
			// #619: only the apply sets it
			throw new IllegalArgumentException("decision must be ACCEPTED, REJECTED or PENDING");
		}
		List<Long> ids = new ArrayList<>(new LinkedHashSet<>(candidateIds));
		if (editedPayload != null && ids.size() != 1) {
			throw new IllegalArgumentException("editedPayload is for one candidate at a time.");
		}
		Map<Long, DocumentImportCandidate> inSession = new java.util.HashMap<>();
		session.getCandidates().forEach(c -> inSession.put(c.getId(), c));
		for (Long id : ids) {
			DocumentImportCandidate candidate = inSession.get(id);
			if (candidate == null) {
				throw new NotFoundInputException("Candidate " + id + " is not in import session "
						+ sessionId);
			}
			if (candidate.getDecision() == ImportCandidateDecision.APPLIED) {
				throw new IllegalArgumentException("\"" + string(payloadOf(candidate).get("name"))
						+ "\" is already applied, so its decision can't change.");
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

	/**
	 * A candidate as the apply needs it, read before the persistence context is cleared.
	 *
	 * @param payload what is applied: the reviewer's edit, else what was proposed
	 * @param proposed what the model proposed: a #587 candidate's reason, sources and inventions
	 * @param matchedEntityId #718: the item the review compared it with, or null
	 */
	private record Pending(Long id, String entityType, Map<String, Object> payload,
			String fragment, String fragmentText, Map<String, Object> proposed,
			Long matchedEntityId) {
	}

	/**
	 * #718: the item that applying a candidate updates.
	 *
	 * @param linked whether it came from this part of the source
	 * @param shown whether the review compared the candidate with it
	 */
	private record Target(ProjectOrDomainEntity item, boolean linked, boolean shown) {
	}

	/** One candidate's outcome. */
	private record Outcome(String status, String message, Long entityId) {
	}

	/**
	 * #619: a story or use case an earlier apply of the session created or updated.
	 *
	 * @param stepsKept #718: what it said about the steps it left alone, or null
	 */
	private record Earlier(Pending candidate, String status, Long entityId, String stepsKept) {
	}

	/**
	 * Apply the accepted candidates, each through {@code UpsertFromSource} in its own
	 * transaction, then the goals and actors stories and use cases name. The session is deleted
	 * unless a candidate is left in conflict or ambiguous.
	 *
	 * @param keepRemaining #619: also keep the session while a candidate is still to review, or was
	 *        refused or failed, and mark the applied ones so a later apply leaves them alone
	 */
	public ApplyDocumentImportResultDto apply(Project project, Long sessionId,
			boolean keepRemaining) {
		DocumentImportSession session = requireSession(project, sessionId);
		requireReviewable(session);
		String projectName = project.getName();
		String title = session.getSourceTitle();
		String locator = session.getFileName() != null ? session.getFileName() : title;
		String version = sourceVersion(session.getText());
		String system = systemOf(session);
		List<Pending> pending = new ArrayList<>();
		List<Earlier> earlier = new ArrayList<>();
		for (DocumentImportCandidate c : session.getCandidates()) {
			Pending candidate = new Pending(c.getId(), c.getEntityType(), payloadOf(c),
					c.getFragment(), c.getFragmentText(), payloadMap(c.getPayloadJson()),
					c.getMatchedEntityId());
			if (c.getDecision() == ImportCandidateDecision.ACCEPTED && !isDone(c)) {
				pending.add(candidate);
			} else if (keepRemaining && c.getAppliedEntityId() != null
					&& Set.of("Story", "UseCase").contains(c.getEntityType())
					&& Set.of("CREATED", "UPDATED").contains(c.getApplyStatus())) {
				earlier.add(new Earlier(candidate, c.getApplyStatus(), c.getAppliedEntityId(),
						StepsKept.outcomeIn(c.getApplyMessage())));
			}
		}
		// #587: systems before their containers, and both before the relationships between them
		pending.sort(Comparator
				.comparingInt((Pending p) -> DocumentImportTarget.APPLY_ORDER.indexOf(p.entityType))
				.thenComparingInt(p -> "CONTAINER".equals(string(p.payload.get("kind"))) ? 1 : 0)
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
					&& isModel(p.entityType)) {
				String problems = note(projectName, title, p, outcome.entityId);
				if (problems != null) {
					outcomes.put(p.id, new Outcome(outcome.status, join(outcome.message, problems),
							outcome.entityId));
				}
			}
			if (outcome.entityId != null && Set.of("CREATED", "UPDATED").contains(outcome.status)
					&& ("Story".equals(p.entityType) || "UseCase".equals(p.entityType))) {
				String problems = link(projectName, p, outcome.entityId);
				if (problems != null) {
					outcomes.put(p.id, new Outcome(outcome.status, join(outcome.message, problems),
							outcome.entityId));
				}
			}
		}
		Map<Long, Outcome> relinked = linkEarlier(projectName, pending, outcomes, earlier);
		return perCandidate.execute(status -> record(project, sessionId, outcomes, relinked,
				keepRemaining));
	}

	/**
	 * #619: the goals and actors this apply created that a story or use case applied before them
	 * names: linked now, since that one won't be applied again. Only the ones just created, so a
	 * link the user took away since isn't put back.
	 *
	 * @return the outcome of each story and use case linked, with what it still names in vain
	 */
	private Map<Long, Outcome> linkEarlier(String projectName, List<Pending> pending,
			Map<Long, Outcome> outcomes, List<Earlier> earlier) {
		Map<String, Set<String>> created = new java.util.HashMap<>();
		for (Pending p : pending) {
			if ("CREATED".equals(outcomes.get(p.id).status)) {
				created.computeIfAbsent(p.entityType, type -> new java.util.HashSet<>())
						.add(DocumentImportTarget.normalize(string(p.payload.get("name"))));
			}
		}
		Map<Long, Outcome> relinked = new LinkedHashMap<>();
		for (Earlier e : earlier) {
			Pending c = e.candidate;
			Map<String, Object> now = Map.of(
					"goals", namedIn(c.payload.get("goals"), created.get("Goal")),
					"actors", namedIn(c.payload.get("actors"), created.get("Actor")));
			if (now.values().stream().allMatch(names -> ((List<?>) names).isEmpty())) {
				continue;
			}
			String problems = link(projectName, new Pending(c.id, c.entityType, now, c.fragment,
					c.fragmentText, c.proposed, c.matchedEntityId), e.entityId);
			if (problems == null) {
				problems = perCandidate.execute(status -> notInProject(
						projectRepository.findProjectByName(projectName), c.payload));
			}
			relinked.put(c.id, new Outcome(e.status, join(e.stepsKept, problems), e.entityId));
		}
		return relinked;
	}

	/** The names in {@code value} that are among {@code normalized}. */
	private static List<String> namedIn(Object value, Set<String> normalized) {
		return normalized == null ? List.of() : names(value).stream()
				.filter(n -> normalized.contains(DocumentImportTarget.normalize(n))).toList();
	}

	/** The goals and actors a payload names that the project lacks, as a message, or null. */
	private static String notInProject(Project project, Map<String, Object> payload) {
		List<String> missing = new ArrayList<>();
		names(payload.get("goals")).stream().filter(n -> byName(project, "Goal", n) == null)
				.forEach(n -> missing.add("goal " + n));
		names(payload.get("actors")).stream().filter(n -> byName(project, "Actor", n) == null)
				.forEach(n -> missing.add("actor " + n));
		return missing.isEmpty() ? null
				: "Not in the project, so not linked: " + String.join(", ", missing) + ".";
	}

	/** Record the outcomes, then delete or keep the session; in its own transaction. */
	private ApplyDocumentImportResultDto record(Project project, Long sessionId,
			Map<Long, Outcome> outcomes, Map<Long, Outcome> relinked, boolean keepRemaining) {
		DocumentImportSession session = store.find(sessionId).orElse(null);
		if (session == null) {
			// another apply, or a discard, finished the session meanwhile
			return result(sessionId, false, outcomes, List.of(), 0);
		}
		Map<Long, DocumentImportCandidate> candidates = new java.util.HashMap<>();
		session.getCandidates().forEach(c -> candidates.put(c.getId(), c));
		outcomes.forEach((id, o) -> {
			// one another apply finished meanwhile keeps that outcome
			if (DONE.contains(o.status) || candidates.get(id) == null || !isDone(candidates.get(id))) {
				store.recordApply(id, o.status, o.message, o.entityId);
			}
		});
		relinked.forEach((id, o) -> store.recordApply(id, o.status, o.message, o.entityId));
		if (keepRemaining) {
			// every one done, so also those an earlier apply without the flag finished
			session.getCandidates().stream().filter(DocumentImportService::isDone)
					.forEach(c -> store.markApplied(c.getId()));
		}
		Project current = projectRepository.findProjectByName(project.getName());
		// a candidate accepted while this ran wasn't applied: it is still to do
		int toReview = toReview(current, session) + (int) session.getCandidates().stream()
				.filter(c -> c.getDecision() == ImportCandidateDecision.ACCEPTED
						&& c.getApplyStatus() == null).count();
		int unresolved = (int) session.getCandidates().stream().filter(DocumentImportService::isUnresolved)
				.count();
		boolean keep = keepRemaining ? toReview + unresolved > 0
				: session.getCandidates().stream().anyMatch(c -> c.getApplyStatus() != null
						&& LEFT_TO_RESOLVE.contains(c.getApplyStatus()));
		List<ImportCandidateDto> applied = new ArrayList<>();
		String text = squash(session.getText());
		ExternalSource source = sourceOf(current, systemOf(session), session.getSourceTitle());
		for (DocumentImportCandidate c : session.getCandidates()) {
			if (outcomes.containsKey(c.getId())) {
				applied.add(candidateDto(current, c, text, source));
			}
		}
		if (keep) {
			// #619: still a review while there are candidates to review
			store.setStatus(sessionId, keepRemaining && toReview > 0 ? DocumentImportStatus.READY
					: DocumentImportStatus.APPLIED);
		} else {
			store.delete(sessionId);
		}
		publish(sessionId);
		return result(sessionId, keep, outcomes, applied, keep ? toReview + unresolved : 0);
	}

	private static ApplyDocumentImportResultDto result(Long sessionId, boolean kept,
			Map<Long, Outcome> outcomes, List<ImportCandidateDto> applied, int remaining) {
		return new ApplyDocumentImportResultDto(sessionId, kept, count(outcomes, "CREATED"),
				count(outcomes, "UPDATED"), count(outcomes, "UNCHANGED"),
				count(outcomes, "CONFLICT"), count(outcomes, "AMBIGUOUS"), count(outcomes, REFUSED),
				count(outcomes, FAILED), applied, remaining);
	}

	/** Whether an apply created or updated the candidate's entity, or found it unchanged. */
	private static boolean isDone(DocumentImportCandidate c) {
		return c.getApplyStatus() != null && DONE.contains(c.getApplyStatus());
	}

	/** #619: accepted, and the last apply left it in conflict, ambiguous, refused or failed. */
	private static boolean isUnresolved(DocumentImportCandidate c) {
		return c.getDecision() == ImportCandidateDecision.ACCEPTED && c.getApplyStatus() != null
				&& !DONE.contains(c.getApplyStatus());
	}

	/** #619: the pending candidates that would change something (#614 leaves out the others). */
	private int toReview(Project project, DocumentImportSession session) {
		String text = squash(session.getText());
		ExternalSource source = sourceOf(project, systemOf(session), session.getSourceTitle());
		java.util.function.BiPredicate<DocumentImportCandidate, ImportCandidateDto> same =
				sameAsBefore(source);
		return (int) session.getCandidates().stream()
				.filter(c -> c.getDecision() == ImportCandidateDecision.PENDING && !isDone(c))
				.filter(c -> !same.test(c, candidateDto(project, c, text, source))).count();
	}

	private static int count(Map<Long, Outcome> outcomes, String status) {
		return (int) outcomes.values().stream().filter(o -> status.equals(o.status)).count();
	}

	private Outcome upsert(String projectName, String system, String title, String locator,
			String version, Pending p) {
		if (!isModel(p.entityType)) {
			return inOneTransaction(p, () -> upsertRequirement(projectName, system, title, locator,
					version, p));
		}
		Map<String, Object> input;
		List<String> notCited = new ArrayList<>();
		// #587: ends, parents and use cases are named; find them now the earlier ones exist
		try {
			input = perCandidate.execute(status -> modelInput(
					projectRepository.findProjectByName(projectName), p, notCited));
		} catch (IllegalArgumentException e) {
			return new Outcome(FAILED, e.getMessage(), null);
		}
		Outcome outcome = inOneTransaction(p, () -> upsertFromSource(projectName, system, title,
				locator, version, p, input, null));
		if (FAILED.equals(outcome.status)) {
			Outcome adopted = adopt(projectName, system, title, locator, version, p);
			if (adopted != null) {
				return adopted;
			}
		}
		if (!notCited.isEmpty() && outcome.entityId != null) {
			return new Outcome(outcome.status, join(outcome.message, "Not in the project, so not"
					+ " cited: " + String.join(", ", notCited) + "."), outcome.entityId);
		}
		return outcome;
	}

	/**
	 * Runs what one candidate needs in one transaction, so a refusal or a failure undoes all of it,
	 * and turns either into an outcome.
	 */
	private Outcome inOneTransaction(Pending p, Supplier<Outcome> work) {
		try {
			return perCandidate.execute(status -> work.get());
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
	 * #718: creates a candidate's item, or updates the one it matches. A matched item that this part
	 * of the source didn't give the project is linked to it first: {@code UpsertFromSource} updates
	 * only what came from the source. The link carries the item as it is now and no passage, which
	 * reads as not edited and as changed, so what follows is an update.
	 */
	private Outcome upsertRequirement(String projectName, String system, String title,
			String locator, String version, Pending p) {
		Project project = projectRepository.findProjectByName(projectName);
		ExternalSource source = sourceOf(project, system, title);
		Target target = targetOf(project, source, p);
		if (target == null) {
			return upsertFromSource(projectName, system, title, locator, version, p,
					editInput(p.entityType, p.payload, false, false), null);
		}
		ProjectOrDomainEntity item = target.item;
		Long itemId = item.getId();
		// steps the review didn't show aren't replaced either
		StepsKept kept = target.shown ? keepsSteps(source, p.fragment, item, p.payload)
				: MatchedItem.hasSteps(item) ? StepsKept.NOT_SHOWN : null;
		Map<String, Object> current = MatchedItem.payload(item);
		String stepsKept = kept != null && MatchedItem.changesSteps(p.payload, current)
				? kept.outcome() : null;
		if (!target.linked) {
			boolean changes = MatchedItem.changes(p.payload, item.getName(), textOf(item), current,
					kept != null);
			linkToSource(project, source, system, title, locator, version, p, itemId,
					changes ? null : passageOf(p));
			if (!changes) {
				String linked = "Already in the project with the same content, so it was linked and"
						+ " left as it is.";
				return new Outcome("UNCHANGED", join(linked, stepsKept), itemId);
			}
		}
		Outcome outcome = upsertFromSource(projectName, system, title, locator, version, p,
				editInput(p.entityType, p.payload, true, kept != null), itemId);
		return "UPDATED".equals(outcome.status)
				? new Outcome(outcome.status, stepsKept, outcome.entityId) : outcome;
	}

	/**
	 * #718: the item the review compared the candidate with, if it is still there, else the one item
	 * this part of the source gave the project before. Null when the candidate creates one, or when
	 * several came from it, which {@code UpsertFromSource} reports.
	 */
	private Target targetOf(Project project, ExternalSource source, Pending p) {
		Class<? extends ProjectOrDomainEntity> type = ProvenanceEntityTypes.require(p.entityType);
		ProjectOrDomainEntity matched = ProvenanceEntityTypes.load(projectRepository, project, type,
				p.matchedEntityId).orElse(null);
		if (matched != null) {
			return new Target(matched,
					linkTo(source, p.fragment, p.entityType, matched.getId()) != null, true);
		}
		List<ProjectOrDomainEntity> linked = linksFrom(source, p.fragment, p.entityType).stream()
				.map(l -> ProvenanceEntityTypes.load(projectRepository, project, type,
						l.getTargetId()))
				.flatMap(Optional::stream).toList();
		return linked.size() == 1 ? new Target(linked.get(0), true, false) : null;
	}

	/**
	 * #718: why an update leaves a use case's steps as they are, or null when it doesn't. Replacing
	 * them deletes the ones that are gone from the list, with what is on them, so only the steps that
	 * came from this part of the source are replaced, and only when nothing else is lost with them.
	 * Null also for steps from this source that were edited since: {@code UpsertFromSource} finds
	 * that conflict, and then writes nothing.
	 */
	private StepsKept keepsSteps(ExternalSource source, String fragment, ProjectOrDomainEntity item,
			Map<String, Object> proposed) {
		if (!MatchedItem.hasSteps(item)) {
			return null;
		}
		UseCase useCase = (UseCase) item;
		if (linkTo(source, fragment, "UseCase", item.getId()) == null
				|| linkTo(source, primary(fragment), "Scenario", useCase.getScenario().getId()) == null) {
			return StepsKept.NOT_FROM_SOURCE;
		}
		return areStepsEdited(source, fragment, useCase) ? null : MatchedItem.keeps(useCase, proposed);
	}

	/** What the review says happens to the steps, when there are both current and proposed ones. */
	private String stepsNote(ExternalSource source, String fragment, ProjectOrDomainEntity item,
			Map<String, Object> proposed, StepsKept kept) {
		if (!MatchedItem.hasSteps(item) || MatchedItem.steps(proposed).isEmpty()) {
			return null;
		}
		// an edited use case is a conflict whatever its steps are, so nothing else is updated either
		if (SourceLinks.isEditedSinceIngest(linkTo(source, fragment, "UseCase", item.getId()), item)) {
			return STEPS_CONFLICT;
		}
		if (kept != null) {
			return kept.note();
		}
		return areStepsEdited(source, fragment, (UseCase) item) ? STEPS_CONFLICT : STEPS_REPLACED;
	}

	private boolean areStepsEdited(ExternalSource source, String fragment, UseCase useCase) {
		return SourceLinks.isPrimaryScenarioEdited(linksFrom(source, primary(fragment), "Scenario"),
				useCase.getScenario());
	}

	/** The part of a source that a use case's primary scenario comes from. */
	private static String primary(String fragment) {
		return fragment + UpsertFromSourceCommandImpl.PRIMARY_SCENARIO_FRAGMENT;
	}

	/** The link between an item and the part of a source it came from, or null. */
	private EntitySourceLink linkTo(ExternalSource source, String fragment, String entityType,
			Long id) {
		return linksFrom(source, fragment, entityType).stream()
				.filter(l -> id.equals(l.getTargetId())).findFirst().orElse(null);
	}

	/** The links to the items of a type that a part of a source gave the project. */
	private List<EntitySourceLink> linksFrom(ExternalSource source, String fragment,
			String entityType) {
		return source == null ? List.of() : provenanceStore.linksForFragment(source.getId(),
				SourceLinkRelation.DERIVED_FROM, fragment, entityType);
	}

	/** The project's source named {@code title}, or null when nothing was linked to it yet. */
	private ExternalSource sourceOf(Project project, String system, String title) {
		return provenanceStore == null || title == null ? null
				: provenanceStore.findSource(project.getId(), system, title).orElse(null);
	}

	/**
	 * Links an item the project already has to a part of this import's source, recording the source
	 * first. A source that is there keeps its locator and title, which are the project's.
	 *
	 * @param source the project's source, or null when this import is the first from it
	 * @param passage what the item agrees with, or null when it is still to be updated from it
	 */
	private void linkToSource(Project project, ExternalSource source, String system, String title,
			String locator, String version, Pending p, Long itemId, String passage) {
		Map<String, Object> record = new LinkedHashMap<>();
		record.put("projectName", project.getName());
		record.put("system", system);
		record.put("externalId", title);
		record.put("contentHash", version);
		if (source == null) {
			record.put("locatorType", "PATH");
			record.put("locator", locator);
			record.put("title", title);
		}
		runUnchecked("RecordSource", record);
		Map<String, Object> link = new LinkedHashMap<>();
		link.put("projectName", project.getName());
		link.put("entityType", p.entityType);
		link.put("entityId", itemId);
		link.put("system", system);
		link.put("externalId", title);
		link.put("fragment", p.fragment);
		link.put("fragmentText", passage);
		link.put("relation", "DERIVED_FROM");
		runUnchecked("LinkSource", link);
	}

	/** What a change in the source is detected against: the passage, or the payload without one. */
	private String passageOf(Pending p) {
		return p.fragmentText != null && !p.fragmentText.isBlank() ? p.fragmentText
				: json(p.payload);
	}

	/** @param itemId the item to update, which must be linked already; null finds it or creates one */
	private Outcome upsertFromSource(String projectName, String system, String title,
			String locator, String version, Pending p, Map<String, Object> input, Long itemId) {
		Map<String, Object> request = new LinkedHashMap<>();
		request.put("projectName", projectName);
		request.put("command", EDIT_COMMANDS.get(p.entityType));
		request.put("input", input);
		request.put("system", system);
		request.put("externalId", title);
		request.put("locatorType", "PATH");
		request.put("locator", locator);
		request.put("title", title);
		request.put("sourceVersion", version);
		request.put("fragment", p.fragment);
		request.put("fragmentText", passageOf(p));
		request.put("entityId", itemId);
		UpsertFromSourceResultDto result =
				(UpsertFromSourceResultDto) runUnchecked("UpsertFromSource", request);
		String message = switch (result.status()) {
			// in Requel, or by the import of another document (#718)
			case "CONFLICT" -> "Changed since the last import of this document; see issue "
					+ result.issueId() + ".";
			case "AMBIGUOUS" -> "More than one entity came from this part of the document: "
					+ result.candidates() + ".";
			default -> null;
		};
		return new Outcome(result.status(), message, result.entityId());
	}

	// ---- #587: a proposed model ---------------------------------------------------------------

	static boolean isModel(String entityType) {
		return DocumentImportTarget.MODEL_ENTITY_TYPES.contains(entityType);
	}

	/**
	 * The edit input for a proposed element or relationship, with what it names found in the
	 * project: a container's system, a relationship's ends and use cases. A use case that isn't
	 * there is left out and added to {@code notCited}.
	 *
	 * @throws IllegalArgumentException when a parent or an end isn't in the project, or is named
	 *         twice
	 */
	private static Map<String, Object> modelInput(Project project, Pending p, List<String> notCited) {
		Map<String, Object> payload = p.payload;
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("name", string(payload.get("name")));
		input.put("description", Objects.toString(payload.get("text"), ""));
		String technology = string(payload.get("technology"));
		input.put("technology", technology == null || technology.isBlank() ? null : technology.strip());
		if ("SolutionElement".equals(p.entityType)) {
			String kind = "CONTAINER".equals(string(payload.get("kind"))) ? "CONTAINER" : "SYSTEM";
			input.put("kind", kind);
			if ("CONTAINER".equals(kind)) {
				String parent = string(payload.get("parent"));
				List<SolutionElement> systems = elementsNamed(project, parent).stream()
						.filter(e -> e.getKind() == SolutionElementKind.SYSTEM).toList();
				if (systems.isEmpty()) {
					throw new IllegalArgumentException("Its system isn't in the project: " + parent
							+ ". Accept it too, or add it first.");
				}
				input.put("parentId", systems.get(0).getId());
			} else {
				input.put("external", Boolean.TRUE.equals(payload.get("external")));
			}
			return input;
		}
		input.remove("name"); // a relationship is named by its ends
		for (String side : List.of("from", "to")) {
			Map<?, ?> end = payload.get(side) instanceof Map<?, ?> m ? m : Map.of();
			String type = "Actor".equals(string(end.get("type"))) ? "Actor" : "SolutionElement";
			String name = string(end.get("name"));
			input.put(side + "Type", type);
			input.put(side + "Id", endId(project, type, name));
		}
		List<Long> useCaseIds = new ArrayList<>();
		for (String name : names(payload.get("useCases"))) {
			ProjectOrDomainEntity useCase = byName(project, "UseCase", name);
			if (useCase == null) {
				notCited.add("use case " + name);
			} else {
				useCaseIds.add(useCase.getId());
			}
		}
		input.put("useCaseIds", useCaseIds);
		return input;
	}

	private static Long endId(Project project, String type, String name) {
		if ("Actor".equals(type)) {
			ProjectOrDomainEntity actor = byName(project, "Actor", name);
			if (actor == null) {
				throw new IllegalArgumentException("Not in the project: actor " + name + ".");
			}
			return actor.getId();
		}
		List<SolutionElement> elements = elementsNamed(project, name);
		if (elements.isEmpty()) {
			throw new IllegalArgumentException("Not in the project: " + name
					+ ". Accept it too, or add it first.");
		}
		if (elements.size() > 1) {
			throw new IllegalArgumentException("More than one solution element is named " + name
					+ "; add this relationship on the Model page.");
		}
		return elements.get(0).getId();
	}

	/** The project's solution elements named {@code name}, ignoring case. */
	static List<SolutionElement> elementsNamed(Project project, String name) {
		String wanted = DocumentImportTarget.normalize(name);
		return project.getSolutionElements().stream()
				.filter(e -> DocumentImportTarget.normalize(e.getName()).equals(wanted)).toList();
	}

	/**
	 * A proposed element or relationship the project already has, but not from this proposal:
	 * creating it was refused, so link the one there instead and leave it as it is.
	 *
	 * @return the outcome, or null when there is no such entity to link
	 */
	private Outcome adopt(String projectName, String system, String title, String locator,
			String version, Pending p) {
		Long existing = perCandidate.execute(status -> {
			ProjectOrDomainEntity match = byName(projectRepository.findProjectByName(projectName),
					p.entityType, string(p.payload.get("name")));
			return match == null ? null : match.getId();
		});
		if (existing == null) {
			return null;
		}
		return inOneTransaction(p, () -> {
			Project project = projectRepository.findProjectByName(projectName);
			linkToSource(project, sourceOf(project, system, title), system, title, locator, version,
					p, existing, passageOf(p));
			return new Outcome("UNCHANGED", "Already in the project, so linked to this proposal and"
					+ " left as it is.", existing);
		});
	}

	/**
	 * A note on an entity accepted from a model proposal: why it was proposed, what it came from
	 * and what the model invented, so the reason outlives the session.
	 *
	 * @return what went wrong, or null
	 */
	private String note(String projectName, String title, Pending p, Long entityId) {
		try {
			perCandidate.executeWithoutResult(status -> runUnchecked("EditNote", Map.of(
					"projectName", projectName, "entityType", p.entityType, "entityId", entityId,
					"text", noteText(title, p.proposed))));
		} catch (RuntimeException e) {
			return "Its note wasn't added: " + rootOf(e).getMessage();
		}
		return null;
	}

	/** The note: the reason, the cited keys and what was invented. */
	static String noteText(String title, Map<String, Object> proposed) {
		StringBuilder text = new StringBuilder("Proposed from the requirements (").append(title)
				.append(").");
		String reason = string(proposed.get("reason"));
		if (reason != null && !reason.isBlank()) {
			text.append(' ').append(reason.strip());
		}
		List<String> sources = names(proposed.get("sources"));
		if (!sources.isEmpty()) {
			text.append(" From: ").append(String.join(", ", sources)).append('.');
		}
		List<String> invented = names(proposed.get("invented"));
		if (!invented.isEmpty()) {
			text.append(" Invented: ").append(String.join(" and ", invented))
					.append(" (no requirement states ").append(invented.size() == 1 ? "it" : "them")
					.append(").");
		}
		return text.toString();
	}

	private static String join(String first, String second) {
		if (second == null) {
			return first;
		}
		return first == null || first.isBlank() ? second : first + " " + second;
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

	/**
	 * The edit command's input for a candidate's payload (UpsertFromSource adds the id).
	 *
	 * @param update #718: whether it updates an item, which keeps what the payload doesn't name
	 * @param keepSteps #718: whether that update leaves a use case's steps alone
	 */
	static Map<String, Object> editInput(String entityType, Map<String, Object> payload,
			boolean update, boolean keepSteps) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("name", string(payload.get("name")));
		String text = string(payload.get("text"));
		switch (entityType) {
			case "Actor" -> input.put("description", text == null ? "" : text);
			case "Story" -> {
				input.put("text", text == null ? "" : text);
				String type = string(payload.get("storyType"));
				if (!update || (type != null && !type.isBlank())) {
					input.put("storyTypeName",
							"Failure".equalsIgnoreCase(type) ? "Failure" : "Success");
				}
				String actor = string(payload.get("primaryActor"));
				if (actor != null && !actor.isBlank()) {
					input.put("primaryActorName", actor);
				}
			}
			case "UseCase" -> {
				input.put("text", text == null ? "" : text);
				String actor = string(payload.get("primaryActor"));
				if (actor != null && !actor.isBlank()) {
					input.put("primaryActorName", actor);
				} else if (!update) {
					// a use case needs a primary actor; the extraction is asked for one
					input.put("primaryActorName", "User");
				}
				List<Map<String, Object>> steps = MatchedItem.steps(payload);
				// an empty list would delete the steps an item has
				if (!update || (!keepSteps && !steps.isEmpty())) {
					steps.forEach(step -> step.put("isScenario", false));
					input.put("steps", steps);
				}
			}
			default -> input.put("text", text == null ? "" : text);
		}
		return input;
	}

	private Object run(String commandType, Object input) throws Exception {
		ApiCommandFactory commands = apiCommandFactory.getObject();
		Object bound = CommandInputBinding.bind(objectMapper, input,
				commands.getInputType(commandType));
		Command command = commandHandler.getObject().execute(commands.newCommand(commandType,
				bound));
		return commands.extractResult(commandType, command);
	}

	private Object runUnchecked(String commandType, Object input) {
		try {
			return run(commandType, input);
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
			case "SolutionElement" -> List.copyOf(project.getSolutionElements());
			case "ModelRelationship" -> List.copyOf(project.getModelRelationships());
			default -> List.of();
		};
	}

	/** The names the project already has, by importable type, for the extraction's prompt. */
	public static Map<String, List<String>> existingNames(Project project) {
		return existingNames(project, ImportMode.EXTRACT);
	}

	/**
	 * The names the project already has for a session of {@code mode}: its requirements' for an
	 * extraction or a proposal; #587 for a model proposal, its actors, use cases and model.
	 */
	public static Map<String, List<String>> existingNames(Project project, ImportMode mode) {
		List<String> types = mode == ImportMode.MODEL ? List.of("Actor", "UseCase",
				"SolutionElement", "ModelRelationship") : DocumentImportTarget.ENTITY_TYPES;
		Map<String, List<String>> names = new LinkedHashMap<>();
		for (String type : types) {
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
		int appliedCount = 0;
		int unresolved = 0;
		for (DocumentImportCandidate c : candidates) {
			if (isDone(c)) {
				// also one applied without keepRemaining, in a session kept for a conflict, whose
				// decision stays what the reviewer last made it
				appliedCount++;
				continue;
			}
			switch (c.getDecision()) {
				case ACCEPTED -> accepted++;
				case REJECTED -> rejected++;
				default -> pendingCount++;
			}
			if (isUnresolved(c)) {
				unresolved++;
			}
		}
		// #614: the list counts unchanged candidates too, so the overview leaves an import that
		// would change nothing out of what is waiting on review.
		String text = squash(session.getText());
		ExternalSource source = sourceOf(project, systemOf(session), session.getSourceTitle());
		java.util.function.BiPredicate<DocumentImportCandidate, ImportCandidateDto> same =
				sameAsBefore(source);
		List<ImportCandidateDto> all = candidates.stream().map(c -> {
			ImportCandidateDto dto = candidateDto(project, c, text, source);
			return same.test(c, dto) ? dto.withUnchanged(true) : dto;
		}).toList();
		int unchangedPending = 0;
		int unchangedAccepted = 0;
		for (ImportCandidateDto c : all) {
			if (c.unchanged() && c.appliedEntityId() == null) {
				if ("ACCEPTED".equals(c.decision())) {
					unchangedAccepted++;
				} else if ("PENDING".equals(c.decision())) {
					unchangedPending++;
				}
			}
		}
		List<ImportCandidateDto> candidateDtos = detail ? all : List.of();
		return new ImportSessionDto(session.getId(), project.getName(), session.getSourceTitle(),
				session.getFileName(), session.getMediaType(), status, error,
				session.getCreatedBy() == null ? null : session.getCreatedBy().getUsername(),
				session.getDateCreated(), session.getDateUpdated(), candidates.size(), accepted,
				rejected, pendingCount, warnings(session.getWarningsJson()), candidateDtos,
				session.getMode().name(), unchangedPending, unchangedAccepted, appliedCount,
				unresolved);
	}

	/** #609: finds the links this session's source already gave the project; optional in tests. */
	private ProvenanceStore provenanceStore;

	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setProvenanceStore(ProvenanceStore provenanceStore) {
		this.provenanceStore = provenanceStore;
	}

	/**
	 * #609 (D5): a matched candidate the reviewer hasn't edited is unchanged when its name, its
	 * text and (#718) everything else it would write equal its entity's, or when this source
	 * already gave that entity the project from the same passage, which is what
	 * {@code UpsertFromSource} reports as UNCHANGED. The AI's own wording of a description differs
	 * between extractions, so a reworded description alone is not a change; only a changed passage
	 * is.
	 */
	private java.util.function.BiPredicate<DocumentImportCandidate, ImportCandidateDto> sameAsBefore(
			ExternalSource source) {
		return (c, dto) -> {
			if (dto.matchedEntityId() == null || c.getEditedPayloadJson() != null || isModel(c.getEntityType())) {
				return false;
			}
			if (!MatchedItem.changes(dto.payload(), dto.matchedEntityName(), dto.matchedEntityText(),
					dto.matchedPayload(), dto.stepsKept())) {
				return true;
			}
			if (source == null) {
				return false;
			}
			String fragmentText = c.getFragmentText() != null && !c.getFragmentText().isBlank()
					? c.getFragmentText() : json(payloadMap(c.getPayloadJson()));
			String hash = com.rreganjr.requel.project.CriterionHash.of(fragmentText);
			return provenanceStore.linksForFragment(source.getId(), SourceLinkRelation.DERIVED_FROM,
					c.getFragment(), c.getEntityType()).stream()
					.anyMatch(l -> dto.matchedEntityId().equals(l.getTargetId())
							&& hash.equals(l.getFragmentHash()));
		};
	}

	private static String systemOf(DocumentImportSession session) {
		return switch (session.getMode()) {
			case PROPOSE -> IDEA_SOURCE_SYSTEM;
			case MODEL -> MODEL_SOURCE_SYSTEM;
			default -> SOURCE_SYSTEM;
		};
	}

	private static String textOf(ProjectOrDomainEntity item) {
		return item instanceof TextEntity t ? t.getText() : null;
	}

	/** @param source the session's source, or null when nothing was linked to it yet */
	private ImportCandidateDto candidateDto(Project project, DocumentImportCandidate c,
			String squashedText, ExternalSource source) {
		Long entityId = c.getAppliedEntityId() != null ? c.getAppliedEntityId()
				: c.getMatchedEntityId();
		String entityName = null;
		String entityText = null;
		Map<String, Object> entityPayload = null;
		StepsKept stepsKept = null;
		String stepsNote = null;
		if (entityId != null && ProvenanceEntityTypes.BY_NAME.containsKey(c.getEntityType())) {
			Optional<ProjectOrDomainEntity> entity = ProvenanceEntityTypes.load(projectRepository,
					project, ProvenanceEntityTypes.require(c.getEntityType()), entityId);
			if (entity.isPresent()) {
				entityName = entity.get().getName();
				entityText = textOf(entity.get());
				entityPayload = MatchedItem.payload(entity.get());
				stepsKept = keepsSteps(source, c.getFragment(), entity.get(), payloadOf(c));
				stepsNote = stepsNote(source, c.getFragment(), entity.get(), payloadOf(c),
						stepsKept);
			} else if (c.getAppliedEntityId() == null) {
				entityId = null; // the matched entity is gone: the candidate creates one
			}
		}
		Map<String, Object> payload = payloadMap(c.getPayloadJson());
		String excerpt = c.getFragmentText();
		boolean found = excerpt != null && !excerpt.isBlank()
				&& squashedText.contains(squash(excerpt));
		if (isModel(c.getEntityType())) {
			// #587: the reason, the cited keys (each looked for in the requirements sent) and
			// what was invented; "inferred" when anything was
			List<String> sources = names(payload.get("sources"));
			List<String> invented = names(payload.get("invented"));
			boolean sourcesFound = sources.stream().allMatch(k -> squashedText.contains(
					"[" + k.toLowerCase(Locale.ROOT) + "]"));
			return new ImportCandidateDto(c.getId(), c.getOrdinal(), c.getEntityType(),
					string(payload.get("name")), payload, c.getEditedPayloadJson() == null ? null
							: payloadMap(c.getEditedPayloadJson()),
					c.getFragment(), null, false, c.getAppliedEntityId() == null ? entityId : null,
					entityName, entityText, c.getDecision().name(), c.getApplyStatus(),
					c.getApplyMessage(), c.getAppliedEntityId(), null, !invented.isEmpty(),
					string(payload.get("reason")), sources, sourcesFound, invented);
		}
		return new ImportCandidateDto(c.getId(), c.getOrdinal(), c.getEntityType(),
				string(payload.get("name")), payload, c.getEditedPayloadJson() == null ? null
						: payloadMap(c.getEditedPayloadJson()),
				c.getFragment(), excerpt, found, c.getAppliedEntityId() == null ? entityId : null,
				entityName, entityText, c.getDecision().name(), c.getApplyStatus(),
				c.getApplyMessage(), c.getAppliedEntityId(), c.getAssumption(),
				excerpt == null || excerpt.isBlank()).withMatched(entityPayload, stepsKept != null,
						stepsNote);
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
		} catch (JacksonException e) {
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
		} catch (JacksonException e) {
			return List.of();
		}
	}

	private String json(Object value) {
		try {
			return objectMapper.writeValueAsString(value);
		} catch (JacksonException e) {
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
