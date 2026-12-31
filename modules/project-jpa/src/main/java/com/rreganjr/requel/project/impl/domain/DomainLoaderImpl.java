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
package com.rreganjr.requel.project.impl.domain;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import com.rreganjr.platform.identity.User;
import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.domain.format.DomainCheck;
import com.rreganjr.requel.domain.format.DomainFileChecker;
import com.rreganjr.requel.domain.format.DomainProblem;
import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.imports.ImportUnitOfWork;
import com.rreganjr.requel.imports.project.ActorImportDraft;
import com.rreganjr.requel.imports.project.GlossaryTermImportDraft;
import com.rreganjr.requel.imports.project.GoalImportDraft;
import com.rreganjr.requel.imports.project.ScenarioImportDraft;
import com.rreganjr.requel.imports.project.StakeholderImportDraft;
import com.rreganjr.requel.imports.project.StoryImportDraft;
import com.rreganjr.requel.imports.project.UseCaseImportDraft;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.DomainAnswerField;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainBundleMember.DomainEntityType;
import com.rreganjr.requel.project.DomainLoadResult;
import com.rreganjr.requel.project.DomainLoadResult.Outcome;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.InvalidDomainFileException;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.impl.AbstractReviewableEntity;
import com.rreganjr.requel.project.impl.KeyHolder;
import com.rreganjr.requel.project.impl.ActorImpl;
import com.rreganjr.requel.project.impl.DomainImpl;
import com.rreganjr.requel.project.impl.DomainOptionImpl;
import com.rreganjr.requel.project.impl.DomainQuestionImpl;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;
import com.rreganjr.requel.project.impl.GoalImpl;
import com.rreganjr.requel.project.impl.ModelRelationshipImpl;
import com.rreganjr.requel.project.impl.NonUserStakeholderImpl;
import com.rreganjr.requel.project.impl.ScenarioImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;
import com.rreganjr.requel.project.impl.StepImpl;
import com.rreganjr.requel.project.impl.StoryImpl;
import com.rreganjr.requel.project.impl.UseCaseImpl;
import com.rreganjr.requel.project.imports.ActorAssembler;
import com.rreganjr.requel.project.imports.DefaultImportUnitOfWork;
import com.rreganjr.requel.project.imports.GlossaryTermAssembler;
import com.rreganjr.requel.project.imports.GlossaryTermImports;
import com.rreganjr.requel.project.imports.GoalAssembler;
import com.rreganjr.requel.project.imports.RelationshipAssembler;
import com.rreganjr.requel.project.imports.ScenarioAssembler;
import com.rreganjr.requel.project.imports.SolutionElementAssembler;
import com.rreganjr.requel.project.imports.StoryAssembler;
import com.rreganjr.requel.project.imports.UseCaseAssembler;
import com.rreganjr.requel.tagging.TagImportHandler;
import com.rreganjr.requel.tagging.Taggable;
import com.rreganjr.requel.tagging.spi.TaggableTypeRegistry;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.utils.jaxb.imports.ActorStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.GlossaryTermStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.GoalStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.RelationshipStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.ScenarioStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.SolutionElementStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.StakeholderStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.StoryStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.TagAssignmentImportXml;
import com.rreganjr.requel.utils.jaxb.imports.TagStaxImporter;
import com.rreganjr.requel.utils.jaxb.imports.UseCaseStaxImporter;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * Loads domain files (#514). The file is checked against {@code domain.xsd} and its option
 * references resolved before anything is written, so a refused file stores nothing. Entities go
 * through the project import's StAX importers and assemblers, with the domain as their owner.
 * Loading runs no analysis: no assistant sees a domain's entities.
 */
@Component("domainLoader")
@Transactional(propagation = Propagation.REQUIRED)
public class DomainLoaderImpl implements DomainLoader {

	private static final Logger log = LoggerFactory.getLogger(DomainLoaderImpl.class);

	/** The classes an option's ref is looked up as, in this order. */
	private static final List<Class<?>> REFERABLE = List.of(GoalImpl.class, ActorImpl.class,
			StoryImpl.class, UseCaseImpl.class, ScenarioImpl.class, GlossaryTermImpl.class,
			StepImpl.class, NonUserStakeholderImpl.class, SolutionElementImpl.class,
			ModelRelationshipImpl.class);

	private final DomainRepository domainRepository;
	private final DomainRemover remover;
	private final UserRepository userRepository;
	private final GlossaryTermStaxImporter termImporter;
	private final GoalStaxImporter goalImporter;
	private final ActorStaxImporter actorImporter;
	private final StoryStaxImporter storyImporter;
	private final ScenarioStaxImporter scenarioImporter;
	private final UseCaseStaxImporter useCaseImporter;
	private final StakeholderStaxImporter stakeholderImporter;
	private final SolutionElementStaxImporter solutionElementImporter;
	private final RelationshipStaxImporter relationshipImporter;
	private final TagStaxImporter tagImporter;
	private final TaggableTypeRegistry taggableTypes;
	private final TagImportHandler tagImportHandler;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	public DomainLoaderImpl(DomainRepository domainRepository, DomainRemover remover,
			UserRepository userRepository, GlossaryTermStaxImporter termImporter,
			GoalStaxImporter goalImporter, ActorStaxImporter actorImporter,
			StoryStaxImporter storyImporter, ScenarioStaxImporter scenarioImporter,
			UseCaseStaxImporter useCaseImporter, StakeholderStaxImporter stakeholderImporter,
			SolutionElementStaxImporter solutionElementImporter,
			RelationshipStaxImporter relationshipImporter, TagStaxImporter tagImporter,
			TaggableTypeRegistry taggableTypes, TagImportHandler tagImportHandler) {
		this.domainRepository = domainRepository;
		this.remover = remover;
		this.userRepository = userRepository;
		this.termImporter = termImporter;
		this.goalImporter = goalImporter;
		this.actorImporter = actorImporter;
		this.storyImporter = storyImporter;
		this.scenarioImporter = scenarioImporter;
		this.useCaseImporter = useCaseImporter;
		this.stakeholderImporter = stakeholderImporter;
		this.solutionElementImporter = solutionElementImporter;
		this.relationshipImporter = relationshipImporter;
		this.tagImporter = tagImporter;
		this.taggableTypes = taggableTypes;
		this.tagImportHandler = tagImportHandler;
	}

	@Override
	public DomainLoadResult load(byte[] xml, User loadedBy) {
		if (xml == null || xml.length == 0) {
			throw new InvalidDomainFileException(List.of("the domain file is empty"));
		}
		if (loadedBy == null) {
			throw new IllegalArgumentException("a domain is loaded by a user");
		}
		// the entities cascade a persist to their creator, so it must be this session's (the
		// repositories can hand out a wrapper of the user, so look it up by id)
		User creator = entityManager.find(com.rreganjr.requel.user.impl.UserImpl.class, loadedBy.getId());
		if (creator == null) {
			throw new IllegalArgumentException("no user has the id " + loadedBy.getId());
		}
		loadedBy = creator;
		// #517: the schema and the file's own rules (refs, steps, primary actors, empty questions,
		// follow-on cycles), each problem with its line, as requel domain validate reports them
		DomainCheck check = DomainFileChecker.check(xml);
		if (!check.valid()) {
			throw new InvalidDomainFileException(
					check.problems().stream().map(DomainProblem::toString).toList());
		}
		DomainFile file;
		try {
			file = DomainFile.read(xml);
		} catch (ImportException e) {
			throw new InvalidDomainFileException(List.of(e.getMessage()));
		}

		Optional<Domain> existing = domainRepository.findDomainByKey(file.key());
		Integer previous = existing.map(Domain::getDomainVersion).orElse(null);
		if (previous != null && previous == file.version()) {
			fillMissingOptionRefs(existing.get(), file);
			return new DomainLoadResult(file.key(), file.version(), Outcome.UNCHANGED, previous);
		}
		if (previous != null && previous > file.version()) {
			log.warn("domain {} version {} not loaded: version {} is loaded", file.key(),
					file.version(), previous);
			return new DomainLoadResult(file.key(), file.version(), Outcome.OLDER, previous);
		}
		List<String> otherNames = entityManager
				.createQuery("select d.domainKey from DomainImpl d where d.name = :name"
						+ " and d.domainKey <> :key", String.class)
				.setParameter("name", file.name()).setParameter("key", file.key()).getResultList();
		if (!otherNames.isEmpty()) {
			throw new InvalidDomainFileException(List.of("the domain '" + otherNames.get(0)
					+ "' already has the name \"" + file.name() + "\""));
		}

		DomainImpl domain = new DomainImpl(file.key(), file.version(), file.name(), loadedBy);
		// #516: a later version of a hidden domain stays hidden
		domain.setHidden(existing.map(Domain::isHidden).orElse(false));
		domain.setText(file.description());
		ImportUnitOfWork unitOfWork = new DefaultImportUnitOfWork();
		try {
			assembleEntities(xml, domain, unitOfWork, loadedBy);
		} catch (ImportException e) {
			throw new InvalidDomainFileException(List.of(e.getMessage()));
		}
		Map<DomainFile.OptionDraft, List<ProjectOrDomainEntity>> bundles = new IdentityHashMap<>();
		List<String> refProblems = new ArrayList<>();
		resolveBundles(file.questions(), unitOfWork, bundles, refProblems);
		if (!refProblems.isEmpty()) {
			throw new InvalidDomainFileException(refProblems);
		}
		// #514: a domain's entities draw their own keys and start as drafts, whatever the file says
		for (ProjectOrDomainEntity entity : domain.getProjectEntities()) {
			if (entity instanceof KeyHolder keyed) {
				keyed.setEntityKey(null);
			}
			if (entity instanceof AbstractReviewableEntity reviewable) {
				reviewable.revokeApproval();
			}
		}

		existing.ifPresent(old -> remover.remove((DomainImpl) old));
		entityManager.persist(domain);
		entityManager.flush();

		int ordinal = 0;
		for (DomainFile.QuestionDraft question : file.questions()) {
			addQuestion(domain, null, "", ordinal++, question, bundles);
		}
		applyTags(xml, unitOfWork, loadedBy);
		entityManager.flush();
		log.info("domain {} version {} {}", file.key(), file.version(),
				previous == null ? "loaded" : "replaced version " + previous);
		return new DomainLoadResult(file.key(), file.version(),
				previous == null ? Outcome.LOADED : Outcome.REPLACED, previous);
	}

	private void assembleEntities(byte[] xml, DomainImpl domain, ImportUnitOfWork unitOfWork,
			User loadedBy) {
		GlossaryTermAssembler terms = new GlossaryTermAssembler(domain, userRepository, loadedBy);
		GoalAssembler goals = new GoalAssembler(domain, userRepository, loadedBy);
		ActorAssembler actors = new ActorAssembler(domain, userRepository, loadedBy);
		StoryAssembler stories = new StoryAssembler(domain, userRepository, loadedBy);
		ScenarioAssembler scenarios = new ScenarioAssembler(domain, userRepository, loadedBy);
		UseCaseAssembler useCases = new UseCaseAssembler(domain, userRepository, loadedBy);

		List<GlossaryTermImportDraft> termDrafts = termImporter.readTerms(in(xml));
		termDrafts.forEach(draft -> terms.assemble(draft, unitOfWork));
		termDrafts.forEach(draft -> terms.attachCanonicalTerm(draft, unitOfWork));

		List<GoalImportDraft> goalDrafts = goalImporter.readGoals(in(xml));
		goalDrafts.forEach(draft -> goals.assemble(draft, unitOfWork));
		goalDrafts.forEach(draft -> goals.attachRelations(draft, unitOfWork));

		List<ActorImportDraft> actorDrafts = actorImporter.readActors(in(xml));
		actorDrafts.forEach(draft -> domain.getActors().add(actors.assemble(draft, unitOfWork)));

		List<StoryImportDraft> storyDrafts = storyImporter.readStories(in(xml));
		storyDrafts.forEach(draft -> stories.assemble(draft, unitOfWork));

		List<ScenarioImportDraft> scenarioDrafts = scenarioImporter.readScenarios(in(xml));
		scenarioDrafts.forEach(draft -> scenarios.assemble(draft, unitOfWork));
		scenarioDrafts.stream().filter(ScenarioImportDraft::isScenarioElement)
				.forEach(draft -> scenarios.attachSteps(draft, unitOfWork));
		scenarioDrafts.forEach(draft -> scenarios.attachGlossaryTerms(draft, unitOfWork)); // #688
		storyDrafts.forEach(draft -> stories.attachScenarios(draft, unitOfWork)); // #578

		List<UseCaseImportDraft> useCaseDrafts = useCaseImporter.readUseCases(in(xml));
		useCaseDrafts.forEach(draft -> useCases.assemble(draft, unitOfWork));

		assembleModel(xml, domain, unitOfWork, loadedBy);
	}

	/**
	 * #645: the stakeholders without accounts, the solution tree and its relationships, which name
	 * goals, actors and use cases, so they come after them. domain.xsd has no user stakeholder.
	 */
	private void assembleModel(byte[] xml, DomainImpl domain, ImportUnitOfWork unitOfWork, User loadedBy) {
		for (StakeholderImportDraft draft : stakeholderImporter.readStakeholders(in(xml)).stakeholders()) {
			NonUserStakeholderImpl stakeholder = new NonUserStakeholderImpl(domain, loadedBy, draft.getName());
			stakeholder.setText(draft.getText());
			for (String goalId : draft.getGoalExternalIds()) {
				unitOfWork.resolve(GoalImpl.class, goalId).ifPresent(goal -> {
					stakeholder.getGoals().add(goal);
					goal.getReferers().add(stakeholder);
				});
			}
			GlossaryTermImports.attach(stakeholder, draft.getGlossaryTermExternalIds(), unitOfWork);
			domain.getStakeholders().add(stakeholder);
			if (StringUtils.hasText(draft.getExternalId())) {
				unitOfWork.register(NonUserStakeholderImpl.class, draft.getExternalId(), stakeholder);
			}
		}
		new SolutionElementAssembler(domain, userRepository, loadedBy)
				.assemble(solutionElementImporter.readSolutionElements(in(xml)), unitOfWork, (element, notes) -> {
				});
		new RelationshipAssembler(domain, userRepository, loadedBy)
				.assemble(relationshipImporter.readRelationships(in(xml)), unitOfWork, (relationship, notes) -> {
				});
	}

	/**
	 * Each option's refs, as the entities they name. DomainFileChecker has already refused a ref to
	 * a step or to nothing in the file; these problems only guard a file that passed it but still
	 * didn't assemble as written.
	 */
	private void resolveBundles(List<DomainFile.QuestionDraft> questions, ImportUnitOfWork unitOfWork,
			Map<DomainFile.OptionDraft, List<ProjectOrDomainEntity>> bundles, List<String> problems) {
		for (DomainFile.QuestionDraft question : questions) {
			for (DomainFile.OptionDraft option : question.options()) {
				List<ProjectOrDomainEntity> members = new ArrayList<>();
				for (String ref : option.adds()) {
					Object entity = resolve(ref, unitOfWork);
					if (entity == null) {
						problems.add("the option \"" + option.text() + "\" adds '" + ref
								+ "', which is not an item a bundle can hold in the file");
					} else if (DomainEntityType.of(entity).isEmpty()) {
						problems.add("the option \"" + option.text() + "\" adds the step '" + ref
								+ "'; add its scenario instead");
					} else {
						members.add((ProjectOrDomainEntity) entity);
					}
				}
				bundles.put(option, members);
				resolveBundles(option.questions(), unitOfWork, bundles, problems);
			}
		}
	}

	private static Object resolve(String ref, ImportUnitOfWork unitOfWork) {
		for (Class<?> type : REFERABLE) {
			Optional<?> found = unitOfWork.resolve(type, ref);
			if (found.isPresent()) {
				return found.get();
			}
		}
		return null;
	}

	private void addQuestion(DomainImpl domain, DomainOptionImpl parent, String parentPath, int ordinal,
			DomainFile.QuestionDraft draft,
			Map<DomainFile.OptionDraft, List<ProjectOrDomainEntity>> bundles) {
		String questionPath = parentPath + "q" + (ordinal + 1);
		IssueSeverity severity = IssueSeverity.parse(draft.severity()).orElse(IssueSeverity.MEDIUM);
		DomainQuestionImpl question = new DomainQuestionImpl(domain, parent, ordinal, draft.text(),
				severity, draft.id());
		if (draft.openText()) {
			question.answeredInWriting(draft.fills() == null ? null : DomainAnswerField.valueOf(draft.fills()));
		}
		entityManager.persist(question);
		int optionOrdinal = 0;
		for (DomainFile.OptionDraft optionDraft : draft.options()) {
			String optionPath = questionPath + "/o" + (optionOrdinal + 1);
			DomainOptionImpl option = new DomainOptionImpl(question, optionOrdinal++, optionDraft.text(),
					optionRef(optionDraft, optionPath));
			Set<DomainBundleMember> members = new LinkedHashSet<>();
			for (ProjectOrDomainEntity entity : bundles.getOrDefault(optionDraft, List.of())) {
				members.add(new DomainBundleMember(DomainEntityType.of(entity).orElseThrow(),
						entity.getId()));
			}
			members.forEach(option::addToBundle);
			entityManager.persist(option);
			int raisedOrdinal = 0;
			for (DomainFile.QuestionDraft raised : optionDraft.questions()) {
				addQuestion(domain, option, optionPath + "/", raisedOrdinal++, raised, bundles);
			}
		}
	}

	/** #515: the option's id, or its place in the file (q1/o2/q1/o1) when it has none. */
	private static String optionRef(DomainFile.OptionDraft draft, String path) {
		return draft.id() != null ? draft.id() : path;
	}

	/**
	 * #515: a domain loaded before option refs existed has options without one; fill them from the
	 * same version's file, which has the same questions and options in the same order.
	 */
	private void fillMissingOptionRefs(Domain domain, DomainFile file) {
		fillMissingOptionRefs(domain.getTopLevelQuestions(), file.questions(), "");
	}

	private void fillMissingOptionRefs(List<DomainQuestion> questions,
			List<DomainFile.QuestionDraft> drafts, String parentPath) {
		for (int q = 0; q < questions.size() && q < drafts.size(); q++) {
			String questionPath = parentPath + "q" + (q + 1);
			List<DomainOption> options = new ArrayList<>(questions.get(q).getOptions());
			options.sort(java.util.Comparator.comparingInt(DomainOption::getOrdinal));
			List<DomainFile.OptionDraft> optionDrafts = drafts.get(q).options();
			for (int o = 0; o < options.size() && o < optionDrafts.size(); o++) {
				String optionPath = questionPath + "/o" + (o + 1);
				DomainOptionImpl option = (DomainOptionImpl) EntityProxyInterceptor.unwrap(options.get(o));
				if (option.getOptionRef() == null) {
					option.setOptionRef(optionRef(optionDrafts.get(o), optionPath));
				}
				List<DomainQuestion> raised = new ArrayList<>(option.getRaisedQuestions());
				raised.sort(java.util.Comparator.comparingInt(DomainQuestion::getOrdinal));
				fillMissingOptionRefs(raised, optionDrafts.get(o).questions(), optionPath + "/");
			}
		}
	}

	private void applyTags(byte[] xml, ImportUnitOfWork unitOfWork, User loadedBy) {
		for (TagAssignmentImportXml assignment : tagImporter.readTagAssignments(in(xml))) {
			if (!StringUtils.hasText(assignment.getEntityRef())) {
				continue;
			}
			Optional<Class<? extends Taggable>> type = taggableTypes
					.resolveEntityType(assignment.getEntityType());
			if (type.isEmpty()) {
				log.warn("domain tag {} skipped: '{}' is not a taggable type", assignment.getToken(),
						assignment.getEntityType());
				continue;
			}
			unitOfWork.resolve(type.get(), assignment.getEntityRef()).ifPresent(
					taggable -> tagImportHandler.assignImportedTag(taggable, assignment.getToken(), loadedBy));
		}
	}

	private static ByteArrayInputStream in(byte[] xml) {
		return new ByteArrayInputStream(xml);
	}
}
