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
package com.rreganjr.requel.project.impl.command;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.zip.GZIPInputStream;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.nlp.dictionary.DictionaryRepository;
import com.rreganjr.platform.command.AuthorizationRequirement;
import com.rreganjr.platform.command.CascadeAuthorizable;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.AnnotationRepository;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineRecorder;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.DocumentImportStore;
import com.rreganjr.requel.project.IgnoredFinding;
import com.rreganjr.requel.project.IgnoredFindingStore;
import com.rreganjr.requel.project.Keyed;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectAssistantDefinitions;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectRunCanceller;
import com.rreganjr.requel.project.ProjectTeam;
import com.rreganjr.requel.project.RestorePart;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.command.RestoreBaselineOverProjectCommand;
import com.rreganjr.requel.project.impl.ProjectImpl;
import com.rreganjr.requel.project.impl.assistant.AssistantFacade;
import com.rreganjr.requel.tagging.TagImportHandler;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;

/**
 * #610: see {@link RestoreBaselineOverProjectCommand}. It deletes the project's content the way
 * deleting the project does ({@link ProjectContentDeletion}) and imports the baseline the way an
 * import over a project does ({@link ImportProjectCommand#setRestoreParts}), in one transaction
 * that holds the project row's lock throughout.
 */
@Controller("restoreBaselineOverProjectCommand")
@Scope("prototype")
public class RestoreBaselineOverProjectCommandImpl extends AbstractBaselineCommand
		implements RestoreBaselineOverProjectCommand {

	/** What the run history says about a run the restore cancelled. */
	static final String CANCEL_REASON = "The project was restored to a baseline; findings discarded";

	private final DictionaryRepository dictionaryRepository;
	private final TagImportHandler tagImportHandler;
	private BaselineRecorder baselineRecorder;
	private DocumentImportStore documentImportStore;
	private ProjectRunCanceller runCanceller;
	private AnnotationRepository annotationRepository;

	private Long baselineId;
	private Integer expectedVersion;
	private Set<RestorePart> parts = EnumSet.noneOf(RestorePart.class);

	private Baseline preRestoreBaseline;
	private Map<String, Integer> restoredCounts = Map.of();
	private List<String> skippedStakeholders = List.of();
	private List<DroppedStakeholderLinks> droppedStakeholderLinks = List.of();

	@Autowired
	public RestoreBaselineOverProjectCommandImpl(AssistantFacade assistantManager,
			UserRepository userRepository, ProjectRepository projectRepository,
			ProjectCommandFactory projectCommandFactory,
			AnnotationCommandFactory annotationCommandFactory, CommandHandler commandHandler,
			DictionaryRepository dictionaryRepository, TagImportHandler tagImportHandler) {
		super(assistantManager, userRepository, projectRepository, projectCommandFactory,
				annotationCommandFactory, commandHandler);
		this.dictionaryRepository = dictionaryRepository;
		this.tagImportHandler = tagImportHandler;
	}

	@Autowired
	public void setBaselineRecorder(BaselineRecorder baselineRecorder) {
		this.baselineRecorder = baselineRecorder;
	}

	@Autowired
	public void setDocumentImportStore(DocumentImportStore documentImportStore) {
		this.documentImportStore = documentImportStore;
	}

	@Autowired
	public void setAnnotationRepository(AnnotationRepository annotationRepository) {
		this.annotationRepository = annotationRepository;
	}

	/** Optional: there are no runs to cancel without the assistant module. */
	@Autowired(required = false)
	public void setRunCanceller(ProjectRunCanceller runCanceller) {
		this.runCanceller = runCanceller;
	}

	@Override
	public void setBaselineId(Long baselineId) {
		this.baselineId = baselineId;
	}

	@Override
	public void setExpectedVersion(Integer expectedVersion) {
		this.expectedVersion = expectedVersion;
	}

	@Override
	public void setRestoreParts(Set<RestorePart> parts) {
		this.parts = EnumSet.noneOf(RestorePart.class);
		if (parts != null) {
			this.parts.addAll(parts);
		}
	}

	@Override
	public Set<RestorePart> getRestoreParts() {
		return parts;
	}

	@Override
	public Baseline getPreRestoreBaseline() {
		return preRestoreBaseline;
	}

	@Override
	public Map<String, Integer> getRestoredCounts() {
		return restoredCounts;
	}

	@Override
	public List<String> getSkippedStakeholders() {
		return skippedStakeholders;
	}

	@Override
	public List<DroppedStakeholderLinks> getDroppedStakeholderLinks() {
		return droppedStakeholderLinks;
	}

	/** What deleting the project needs, because everything in it is deleted. */
	@Override
	public AuthorizationRequirement getAuthorizationRequirement() {
		return new AuthorizationRequirement.RequiresStakeholderPermissionOrSystemAdminRole(
				Project.class, "Delete", SystemAdminUserRole.class);
	}

	/** The restored content is new to the assistants, as an imported project's is. */
	@Override
	public Project getAnalysisProject() {
		return getProject();
	}

	@Override
	public User getAnalysisTriggeredBy() {
		return getEditedBy();
	}

	@Override
	public void execute() throws Exception {
		requireProject(EntityExceptionActionType.Updating);
		// The lock an assistant run's apply phase and a project delete take first (#279): a run
		// either applied before this started, and what it wrote is replaced, or waits and then finds
		// itself cancelled.
		Project project = getProjectRepository().lockForUpdate(getProjectRepository().get(getProject()));
		User editedBy = getProjectRepository().get(getEditedBy());
		if (expectedVersion != null && expectedVersion.intValue() != project.getVersion()) {
			throw EntityLockException.staleEntity(Project.class, project,
					EntityExceptionActionType.Updating);
		}
		Long projectId = project.getId();
		Baseline baseline = requireBaseline(baselineId, EntityExceptionActionType.Updating);
		boolean imported = baseline.getDateImported() != null;
		// Read before the new baseline is taken: pruning may drop this one if it is an old automatic.
		byte[] xmlGz = getBaselineStore().readXmlGz(projectId, baselineId).orElseThrow();
		preRestoreBaseline = baselineRecorder.take(project, BaselineTrigger.PRE_RESTORE, null, editedBy);

		List<IgnoredOnKey> ignored = parts.contains(RestorePart.IGNORED_FINDINGS) ? List.of()
				: ignoredFindingsByKey(project);
		Set<String> definitionKeys = effectiveDefinitionKeys(projectId);

		deleteContent(project, editedBy);
		// Every loaded entity is stale now, and the baseline's have the keys of the deleted ones, so
		// the deletes have to reach the database before the inserts do.
		getProjectRepository().flushAndClear();

		project = getProjectRepository().get(getProject());
		setProject(importBaseline(project, xmlGz, imported));
		getProjectRepository().flush();
		if (parts.contains(RestorePart.AI_DEFINITIONS)) {
			switchOffReturningDefinitions(projectId, imported ? Set.of() : definitionKeys, editedBy);
		}
		recordIgnoredFindings(ignored);
		restoredCounts = count(getProject());
		forgetResolvedDefinitions(projectId);
	}

	private void deleteContent(Project project, User editedBy) throws Exception {
		Long projectId = project.getId();
		boolean stakeholders = parts.contains(RestorePart.STAKEHOLDERS);
		// Whoever runs the restore keeps their own access, whatever the baseline says.
		Stakeholder kept = stakeholders ? project.getUserStakeholder(editedBy) : null;

		Set<Object> untag = new HashSet<>(contentOf(project));
		untag.add(project);
		for (Stakeholder stakeholder : project.getStakeholders()) {
			if (stakeholders && stakeholder != kept) {
				untag.add(stakeholder);
			}
		}
		tagImportHandler.clearTags(untag);

		ProjectContentDeletion deletion = new ProjectContentDeletion(this, project, editedBy);
		project = deletion.deleteAnnotationsAndSteps(annotationRepository, annotationsOnWhatStays(
				project, stakeholders, kept));
		kept = stakeholders ? project.getUserStakeholder(editedBy) : null;
		deletion.deleteRequirements();
		if (stakeholders) {
			deletion.deleteStakeholdersAndTeams(kept);
		}
		deletion.deleteAnnotations(annotationsOnWhatStays(project, false, null));

		if (getProvenanceStore() != null) {
			getProvenanceStore().deleteForProject(projectId);
		}
		((ProjectImpl) project).getAppliedDomains().clear();
		// An open import review proposes changes to entities that no longer exist.
		documentImportStore.deleteForProject(projectId);
		if (parts.contains(RestorePart.DICTIONARY)) {
			dictionaryRepository.deleteProjectWords(projectId);
		}
		// Kept ones are recorded again on the restored items, which have new ids.
		if (getIgnoredFindingStore() != null) {
			getIgnoredFindingStore().deleteForProject(projectId);
		}
		if (parts.contains(RestorePart.AI_DEFINITIONS) && getAssistantDefinitions() != null) {
			getAssistantDefinitions().deleteForProject(projectId);
		}
		if (runCanceller != null) {
			runCanceller.cancelRuns(projectId, CANCEL_REASON);
		}
	}

	private Project importBaseline(Project project, byte[] xmlGz, boolean imported)
			throws Exception {
		ImportProjectCommand importCommand = CascadeAuthorizable.cascade(this,
				getProjectCommandFactory().newImportProjectCommand());
		importCommand.setEditedBy(getEditedBy());
		importCommand.setProject(project);
		importCommand.setRestoreParts(parts);
		importCommand.setRestoringImportedBaseline(imported);
		importCommand.setAnalysisEnabled(false); // this command asks for it, once it has committed
		try (InputStream xml = new GZIPInputStream(new ByteArrayInputStream(xmlGz))) {
			importCommand.setInputStream(xml);
			getCommandHandler().execute(importCommand);
		}
		skippedStakeholders = importCommand.getSkippedStakeholders();
		droppedStakeholderLinks = importCommand.getDroppedStakeholderLinks();
		return importCommand.getProject();
	}

	/** The project's items, without its stakeholders and teams. */
	private Set<ProjectOrDomainEntity> contentOf(Project project) {
		Set<ProjectOrDomainEntity> content = new HashSet<>(project.getProjectEntities());
		content.removeIf(entity -> entity instanceof Stakeholder || entity instanceof ProjectTeam);
		// A use case's own scenarios, and their steps, aren't all in the project's collections.
		content.addAll(getProjectRepository().findStepsByProjectOrDomain(project));
		return content;
	}

	/**
	 * The annotations on the stakeholders and teams that stay: all of them, unless
	 * {@code replacing} them, and then only on {@code kept}.
	 */
	private static Set<Long> annotationsOnWhatStays(Project project, boolean replacing,
			Stakeholder kept) {
		Set<ProjectOrDomainEntity> staying = new HashSet<>();
		if (!replacing) {
			staying.addAll(project.getStakeholders());
			staying.addAll(project.getTeams());
		} else if (kept != null) {
			staying.add(kept);
		}
		return staying.stream().flatMap(entity -> entity.getAnnotations().stream())
				.map(Annotation::getId).collect(Collectors.toSet());
	}

	// ---- ignored findings the project keeps ---------------------------------------------------

	/** An ignored finding and the key of the item it is on; the item's id changes. */
	private record IgnoredOnKey(String entityKey, IgnoredFinding finding, User createdBy) {
	}

	private List<IgnoredOnKey> ignoredFindingsByKey(Project project) {
		if (getIgnoredFindingStore() == null) {
			return List.of();
		}
		Map<String, String> keysByTarget = new HashMap<>();
		for (ProjectOrDomainEntity entity : contentOf(project)) {
			if (entity instanceof Keyed keyed && keyed.getEntityKey() != null) {
				keysByTarget.put(target(entity), keyed.getEntityKey());
			}
		}
		List<IgnoredOnKey> ignored = new ArrayList<>();
		for (IgnoredFinding finding : getIgnoredFindingStore().list(project.getId())) {
			String key = keysByTarget.get(finding.getTargetType() + ":" + finding.getTargetId());
			if (key != null) {
				ignored.add(new IgnoredOnKey(key, finding, finding.getCreatedBy()));
			}
		}
		return ignored;
	}

	/** Put the kept ones on the restored items. One on an item the baseline hasn't got is gone. */
	private void recordIgnoredFindings(List<IgnoredOnKey> ignored) {
		if (ignored.isEmpty()) {
			return;
		}
		Map<String, ProjectOrDomainEntity> byKey = new HashMap<>();
		for (ProjectOrDomainEntity entity : contentOf(getProject())) {
			if (entity instanceof Keyed keyed && keyed.getEntityKey() != null) {
				byKey.put(keyed.getEntityKey(), entity);
			}
		}
		for (IgnoredOnKey kept : ignored) {
			ProjectOrDomainEntity entity = byKey.get(kept.entityKey());
			if (entity == null) {
				continue;
			}
			IgnoredFinding finding = kept.finding();
			User ignoredBy = getProjectRepository().get(kept.createdBy());
			IgnoredFinding recorded = getIgnoredFindingStore().record(new IgnoredFindingStore.Spec(
					getProject().getId(), finding.getTargetType(), entity.getId(),
					finding.getAssistantId(), finding.getFindingType(), finding.getPropertyName(),
					finding.getKeySuffix(), finding.getSubject(), null), ignoredBy);
			getIgnoredFindingStore().restoreCreated(recorded.getId(), ignoredBy,
					finding.getDateCreated());
		}
	}

	private static String target(ProjectOrDomainEntity entity) {
		return entity.getProjectOrDomainEntityInterface().getSimpleName() + ":" + entity.getId();
	}

	// ---- AI definitions -----------------------------------------------------------------------

	private Set<String> effectiveDefinitionKeys(Long projectId) {
		if (!parts.contains(RestorePart.AI_DEFINITIONS) || getAssistantDefinitions() == null) {
			return Set.of();
		}
		return getAssistantDefinitions().effective(projectId).stream()
				.map(ProjectAssistantDefinitions.View::key).collect(Collectors.toSet());
	}

	/**
	 * Which checks are on isn't in a baseline, so each keeps its switch. A definition the project
	 * no longer had starts switched off, as an imported one does; so does every one from an
	 * imported baseline (#649), whose instructions nobody here has read yet.
	 */
	private void switchOffReturningDefinitions(Long projectId, Set<String> before, User editedBy) {
		if (getAssistantDefinitions() == null || getAssistantSettingsStore() == null) {
			return;
		}
		for (ProjectAssistantDefinitions.View view : getAssistantDefinitions().own(projectId)) {
			if (!before.contains(view.key())) {
				getAssistantSettingsStore().setEnabled(projectId, view.key(), false,
						getProjectRepository().get(editedBy));
			}
		}
	}

	/** A read during the restore may have cached what the project's definitions were before it. */
	private void forgetResolvedDefinitions(Long projectId) {
		if (getAssistantDefinitions() == null
				|| !TransactionSynchronizationManager.isSynchronizationActive()) {
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				getAssistantDefinitions().organizationChanged(projectId);
			}
		});
	}

	// ---- the result ---------------------------------------------------------------------------

	private Map<String, Integer> count(Project project) {
		Map<String, Integer> counts = new LinkedHashMap<>();
		var steps = getProjectRepository().findStepsByProjectOrDomain(project);
		int scenarios = (int) steps.stream().filter(Scenario.class::isInstance).count();
		counts.put("Goal", project.getGoals().size());
		counts.put("Story", project.getStories().size());
		counts.put("Actor", project.getActors().size());
		counts.put("UseCase", project.getUseCases().size());
		counts.put("Scenario", scenarios);
		counts.put("Step", steps.size() - scenarios);
		counts.put("GlossaryTerm", project.getGlossaryTerms().size());
		counts.put("SolutionElement", project.getSolutionElements().size());
		counts.put("ModelRelationship", project.getModelRelationships().size());
		counts.put("ReportGenerator", project.getReportGenerators().size());
		if (parts.contains(RestorePart.STAKEHOLDERS)) {
			counts.put("Stakeholder", project.getStakeholders().size());
		}
		return counts;
	}
}
