/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;

import javax.xml.XMLConstants;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import javax.xml.validation.Validator;

import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.impl.repository.jpa.JpaUserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.command.CommandHandler;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.command.AnnotationCommandFactory;
import com.rreganjr.requel.annotation.command.EditNoteCommand;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.ProjectUserRole;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.ScenarioType;
import com.rreganjr.requel.project.Stakeholder;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.StoryType;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditGoalCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditNonUserStakeholderCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditStoryCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.project.impl.repository.init.StakeholderPermissionsInitializer;
import com.rreganjr.requel.project.impl.GlossaryTermImpl;

import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.impl.repository.init.AdminUserInitializer;
import com.rreganjr.requel.user.impl.repository.init.AssistantUserInitializer;
import com.rreganjr.requel.user.impl.repository.init.ProjectUserInitializer;
import com.rreganjr.requel.user.impl.repository.init.UserRolePermissionsInitializer;
import com.rreganjr.requel.user.exception.NoSuchUserException;
import com.rreganjr.requel.user.command.UserCommandFactory;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * Regression coverage that builds a project with sample data, exports it, and verifies that re-importing
 * the XML via the streaming StAX importer produces an equivalent project structure.
 */
@SpringBootTest(classes = Application.class)
@TestPropertySource(locations = "classpath:db.properties")
@org.springframework.test.context.ActiveProfiles("test")
class ProjectXmlStreamingRoundTripIT {

	private static final String SAMPLE_PROJECT_NAME_PREFIX = "Regression Project ";

	@Autowired
	private ProjectCommandFactory projectCommandFactory;

	@Autowired
	private CommandHandler commandHandler;

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private ProjectRepository projectRepository;

	@Autowired
	private UserRolePermissionsInitializer userRolePermissionsInitializer;

	@Autowired
	private StakeholderPermissionsInitializer stakeholderPermissionsInitializer;

	@Autowired
	private AdminUserInitializer adminUserInitializer;

	@Autowired
	private AssistantUserInitializer assistantUserInitializer;

	@Autowired
	private ProjectUserInitializer projectUserInitializer;

	@Autowired
	private AnnotationCommandFactory annotationCommandFactory;

	@Autowired
	private com.rreganjr.requel.project.ProjectAssistantDefinitions assistantDefinitions;

	@Autowired
	private com.rreganjr.requel.project.ProjectAssistantSettingsStore assistantSettings;

	@Autowired
	private ApplicationContext applicationContext;

	@Autowired
	private UserCommandFactory userCommandFactory;

	@Autowired
	private com.rreganjr.requel.tagging.command.TagCommandFactory tagCommandFactory;

	@Autowired
	private com.rreganjr.requel.tagging.TagRepository tagRepository;

	@Autowired
	private com.rreganjr.nlp.dictionary.DictionaryRepository dictionaryRepository;

	@Autowired
	private com.rreganjr.requel.project.IgnoredFindingStore ignoredFindingStore;

	@Autowired
	private com.rreganjr.requel.project.ProvenanceStore provenanceStore;

	@jakarta.persistence.PersistenceContext
	private jakarta.persistence.EntityManager entityManager;

	@Test
	@Transactional
	void importExportRoundTripKeepsProjectRoundTrippable() throws Exception {
		initializeBaselineData();

		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Scenario standaloneScenario = originalProject.getScenarios()
				.stream()
				.filter(scenario -> scenario.getName() != null && scenario.getName().startsWith("Standalone Scenario"))
				.findFirst()
				.orElseThrow(() -> new AssertionError("Standalone scenario not created"));
		String standaloneScenarioName = standaloneScenario.getName();
		String standaloneScenarioStepName = standaloneScenario.getSteps()
				.iterator()
				.next()
				.getName();
		ProjectSnapshot originalSnapshot = snapshotProject(originalProject);
		assertThat(originalSnapshot.glossaryTerms()).singleElement()
				.satisfies(term -> assertThat(term.referers()).isNotEmpty().isEqualTo(term.linkedItems()));
		System.out.println("Original project annotations: " + originalSnapshot.annotationCount());

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(exportedBytes)
				.as("Exported XML payload")
				.isNotEmpty();
		String exportedXmlString = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(exportedXmlString)
				.as("Exported XML content")
				.contains("<project")
				.contains("<stakeholders>")
				.contains("<goals>")
				.contains("<actors>")
				.contains(standaloneScenarioName)
				.contains(standaloneScenarioStepName)
				// #444: users are exported without credentials
				.doesNotContain("<password>")
				.doesNotContain("<passwordSalt>")
				.doesNotContain("<passwordEncryptingAlgorithm>")
				.doesNotContain("<passwordEncryptingIterations>");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reimportedProjectName = originalProject.getName() + " Reimport " + Instant.now().toEpochMilli();
		Project reimportedProject = importProject(exportedBytes, projectUser, reimportedProjectName);
		ProjectSnapshot reimportedSnapshot = snapshotProject(reimportedProject);
		System.out.println("Re-imported project annotations: " + reimportedSnapshot.annotationCount());
		assertSnapshotsEquivalent(originalSnapshot, reimportedSnapshot);
	}

	@Test
	@Transactional
	void tagsRoundTripByName() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().stream().findFirst()
				.orElseThrow(() -> new AssertionError("sample project has no goal"));

		// A namespaced project-scoped tag and a global tag, both on the goal.
		assignImportedTagForTest(projectUser, originalProject, goal, "type", "business-rule");
		assignImportedTagForTest(projectUser, null, goal, "scope", "shared");
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML tag tokens")
				.contains("<tags>")
				.contains("type:business-rule")
				.contains("scope:shared");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " TagReimport " + Instant.now().toEpochMilli();
		Project reimported = importProject(exportedBytes, projectUser, reName);
		entityManager.flush();
		Goal reGoal = reimported.getGoals().stream().findFirst()
				.orElseThrow(() -> new AssertionError("reimported project has no goal"));

		Set<String> tokens = tagRepository.findTagsOnEntity("Goal", reGoal.getId()).stream()
				.map(t -> new com.rreganjr.requel.tagging.TagToken(
						t.getCategory(), t.getValue(), t.getColor()).toToken())
				.collect(Collectors.toSet());
		assertThat(tokens).as("tags on the reimported goal")
				.contains("type:business-rule", "scope:shared");

		// The global tag was resolved by key on import, not duplicated.
		assertThat(tagRepository.findTag(null, "scope", "shared"))
				.as("global tag resolved by key").isNotNull();
	}

	/**
	 * #501: review status and approval travel in the project file: an approved goal keeps its
	 * approver, time and fingerprint, so one changed after approval still reads as changed; an
	 * in-review story stays in review; a draft writes nothing; and an approver unknown on the
	 * importing install keeps the approval with the approver unknown.
	 */
	@Test
	@Transactional
	void reviewStatusAndApprovalRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal approved = originalProject.getGoals().iterator().next();
		com.rreganjr.requel.project.Actor changed = originalProject.getActors().iterator().next();
		java.util.Date when = new java.util.Date(1_700_000_000_000L);
		((com.rreganjr.requel.project.impl.GoalImpl) approved).approve(projectUser, when);
		((com.rreganjr.requel.project.impl.ActorImpl) changed).approve(projectUser, when);
		changed.setText(changed.getText() + " (edited after approval)");
		Scenario scenario = originalProject.getScenarios().iterator().next();
		((com.rreganjr.requel.project.impl.ScenarioImpl) scenario).approve(projectUser, when);
		com.rreganjr.requel.project.Story story = originalProject.getStories().iterator().next();
		story.setReviewStatus(com.rreganjr.requel.project.ReviewStatus.InReview);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported review attributes")
				.contains("reviewStatus=\"Approved\"")
				.contains("reviewStatus=\"InReview\"")
				.contains("approvedBy=\"" + projectUser.getUsername() + "\"")
				.contains("approvalFingerprint=\"" + ((com.rreganjr.requel.project.Reviewable) approved)
						.getApprovalFingerprint() + "\"")
				.doesNotContain("reviewStatus=\"Draft\"");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " ReviewReimport " + Instant.now().toEpochMilli());
		entityManager.flush();
		Goal reApproved = goalNamed(reimported, approved.getName());
		assertThat(reApproved.getReviewStatus()).isEqualTo(com.rreganjr.requel.project.ReviewStatus.Approved);
		assertThat(reApproved.getApprovedBy().getUsername()).isEqualTo(projectUser.getUsername());
		assertThat(reApproved.getApprovedAt()).isEqualTo(when);
		assertThat(reApproved.getApprovalFingerprint()).isEqualTo(approved.getApprovalFingerprint());
		assertThat(reApproved.isChangedSinceApproval()).as("unchanged approval").isFalse();
		com.rreganjr.requel.project.Actor reChanged = reimported.getActors().stream()
				.filter(a -> a.getName().equals(changed.getName())).findFirst().orElseThrow();
		assertThat(reChanged.getReviewStatus()).isEqualTo(com.rreganjr.requel.project.ReviewStatus.Approved);
		assertThat(reChanged.isChangedSinceApproval()).as("changed after approval, before export").isTrue();
		Scenario reScenario = reimported.getScenarios().stream()
				.filter(s -> s.getName().equals(scenario.getName())).findFirst().orElseThrow();
		assertThat(reScenario.getReviewStatus()).isEqualTo(com.rreganjr.requel.project.ReviewStatus.Approved);
		assertThat(reScenario.isChangedSinceApproval()).as("scenario with its steps, unchanged").isFalse();
		assertThat(reimported.getStories().stream().filter(s -> s.getName().equals(story.getName()))
				.findFirst().orElseThrow().getReviewStatus())
				.isEqualTo(com.rreganjr.requel.project.ReviewStatus.InReview);
		assertThat(reimported.getUseCases()).as("the use cases were never reviewed").isNotEmpty()
				.allSatisfy(uc -> assertThat(uc.getReviewStatus())
						.isEqualTo(com.rreganjr.requel.project.ReviewStatus.Draft));

		// An approver this install doesn't have: the approval stays, the approver is unknown.
		byte[] unknownApprover = xml.replace("approvedBy=\"" + projectUser.getUsername() + "\"",
				"approvedBy=\"ghost-approver-" + System.nanoTime() + "\"").getBytes(StandardCharsets.UTF_8);
		Project ghost = importProject(unknownApprover, projectUser,
				originalProject.getName() + " GhostReimport " + Instant.now().toEpochMilli());
		entityManager.flush();
		Goal ghostApproved = goalNamed(ghost, approved.getName());
		assertThat(ghostApproved.getReviewStatus()).isEqualTo(com.rreganjr.requel.project.ReviewStatus.Approved);
		assertThat(ghostApproved.getApprovedBy()).isNull();
		assertThat(ghostApproved.isChangedSinceApproval()).isFalse();
	}

	private static Goal goalNamed(Project project, String name) {
		return project.getGoals().stream().filter(g -> g.getName().equals(name)).findFirst()
				.orElseThrow(() -> new AssertionError("no goal named " + name));
	}

	/**
	 * The project's own dictionary travels with the project file (issue #313).
	 * <p>
	 * The words are written and read through DictionaryRepository, not through the project's
	 * collection — that collection is a read-only export view. So this covers the whole path:
	 * repository write, JAXB export off the collection, STAX read on import, repository write
	 * against the new project's id.
	 */
	@Test
	@Transactional
	void projectDictionaryWordsRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);

		dictionaryRepository.addToDictionary(originalProject.getId(), "requelspeak");
		dictionaryRepository.addToDictionary(originalProject.getId(), "Elicitron");
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML dictionary block")
				.contains("<dictionary>")
				.contains("requelspeak")
				.contains("Elicitron");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " DictReimport " + Instant.now().toEpochMilli();
		Project reimported = importProject(exportedBytes, projectUser, reName);
		entityManager.flush();

		Set<String> lemmas = dictionaryRepository.findProjectWords(reimported.getId()).stream()
				.map(com.rreganjr.nlp.dictionary.ProjectDictionaryWord::getLemma)
				.collect(Collectors.toSet());
		assertThat(lemmas).as("dictionary words on the reimported project")
				.containsExactlyInAnyOrder("requelspeak", "Elicitron");

		// The original keeps its own copy: the import added words to the new project, it did not
		// move them.
		assertThat(dictionaryRepository.findProjectWords(originalProject.getId())).hasSize(2);

		// And the words are known in each project, which is the point of the layer.
		assertThat(dictionaryRepository.isKnownWord(reimported.getId(), "requelspeak")).isTrue();
		assertThat(dictionaryRepository.isKnownWord(reimported.getId(), "elicitron")).isTrue();
	}

	/**
	 * A word removed from the project's Dictionary page (issue #319) is gone from the next
	 * export: the export reads the repository, and the removal is a row delete there.
	 */
	@Test
	@Transactional
	void aRemovedDictionaryWordIsAbsentFromTheExport() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project project = createSampleProject(projectUser);

		dictionaryRepository.addToDictionary(project.getId(), "requelkeepword");
		dictionaryRepository.addToDictionary(project.getId(), "requelgoneword");
		entityManager.flush();
		Long goneId = dictionaryRepository.findProjectWord(project.getId(), "requelgoneword")
				.getId();
		assertThat(dictionaryRepository.deleteProjectWord(project.getId(), goneId)).isTrue();

		String xml = new String(exportProject(project), StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML dictionary block")
				.contains("requelkeepword")
				.doesNotContain("requelgoneword");
	}

	/**
	 * Issue #320: an export carries each issue's resolution and every plain issue, and the import
	 * used to drop both. {@code AnnotationImportXml} didn't read {@code resolvedByPosition},
	 * {@code resolvedByUser} or {@code dateResolved}, and {@code AnnotationStaxImporter} read
	 * only {@code <note>} and {@code <lexicalIssue>}, so every {@code <issue>} was lost.
	 */
	@Test
	@Transactional
	void issueResolutionsAndPlainIssuesRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());

		// A lexical issue resolved as ignored, a plain issue resolved by a human position, and an
		// open plain issue.
		com.rreganjr.requel.annotation.command.EditLexicalIssueCommand lexical =
				annotationCommandFactory.newEditLexicalIssueCommand();
		lexical.setEditedBy(projectUser);
		lexical.setGroupingObject(originalProject);
		lexical.setAnnotatable(goal);
		lexical.setWord("zorblat" + ts);
		lexical.setAnnotatableEntityPropertyName("Name");
		lexical.setText("The word zorblat" + ts + " is not recognized.");
		lexical.setMustBeResolved(true);
		com.rreganjr.requel.annotation.Issue lexicalIssue = commandHandler.execute(lexical).getIssue();
		resolveWith(lexicalIssue, projectUser, "Ignore this word.");

		com.rreganjr.requel.annotation.Issue resolvedPlain = addIssue(originalProject, goal,
				projectUser, "Who signs off on this? " + ts);
		resolveWith(resolvedPlain, projectUser, "The product owner " + ts);
		addIssue(originalProject, goal, projectUser, "Is this still needed? " + ts);
		entityManager.flush();
		java.util.Date originalResolvedDate = lexicalIssue.getResolvedDate();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").contains("<issue ").contains("resolvedByPosition=");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " Resolutions " + Instant.now().toEpochMilli();
		Project reimported = importProject(exportedBytes, projectUser, reName);
		entityManager.flush();
		entityManager.clear();

		Goal importedGoal = projectRepository.findProjectByName(reName).getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow(() -> new AssertionError("goal " + goal.getName() + " not imported"));
		List<com.rreganjr.requel.annotation.Issue> issues = importedGoal.getAnnotations().stream()
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast).collect(Collectors.toList());

		com.rreganjr.requel.annotation.Issue importedLexical = issueWithText(issues,
				"The word zorblat" + ts + " is not recognized.");
		assertThat(importedLexical.isResolved()).as("ignored lexical issue stays resolved").isTrue();
		assertThat(importedLexical.getResolvedByPosition().getText()).isEqualTo("Ignore this word.");
		assertThat(importedLexical.getResolvedDate()).as("resolution date is kept, to the second")
				.isCloseTo(originalResolvedDate, 1000);

		com.rreganjr.requel.annotation.Issue importedResolvedPlain = issueWithText(issues,
				"Who signs off on this? " + ts);
		assertThat(importedResolvedPlain.isResolved()).as("plain resolved issue").isTrue();
		assertThat(importedResolvedPlain.getResolvedByPosition().getText())
				.isEqualTo("The product owner " + ts);

		com.rreganjr.requel.annotation.Issue importedOpenPlain = issueWithText(issues,
				"Is this still needed? " + ts);
		assertThat(importedOpenPlain.isResolved()).as("plain open issue").isFalse();

		// A resolution that points at a position missing from the file imports the issue open
		// instead of failing the import.
		String positionId = xml.replaceAll("(?s).*resolvedByPosition=\"([^\"]+)\".*", "$1");
		byte[] brokenBytes = xml.replace("resolvedByPosition=\"" + positionId + "\"",
				"resolvedByPosition=\"POS_missing\"").getBytes(StandardCharsets.UTF_8);
		String brokenName = originalProject.getName() + " Dangling " + Instant.now().toEpochMilli();
		assertThat(importProject(brokenBytes, projectUser, brokenName)).isNotNull();
	}

	/**
	 * Issue #607: two issues with the same text on different entities, sharing their positions,
	 * each keep every position through an import. The import builds them unsaved, a position's
	 * issues are a sorted set, and annotations compared by text alone, so the set kept one issue
	 * and the other came in with no positions (an assistant's vague-word issues, which share the
	 * "Ignore this word." and "Change the word" positions, lost all of theirs).
	 */
	@Test
	@Transactional
	void sameTextIssuesSharingPositionsEachKeepThemThroughAnImport() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String ts = Long.toString(System.nanoTime());
		Goal printGoal = createGoal(originalProject, "Print a statement " + ts,
				"The clerk prints a statement.", projectUser);
		Goal mailGoal = createGoal(originalProject, "Mail a statement " + ts,
				"The clerk mails a statement.", projectUser);
		String issueText = "The word \"statement\" in the Text is vague " + ts + ".";
		com.rreganjr.requel.annotation.Issue onPrint = addIssue(originalProject, printGoal,
				projectUser, issueText);
		com.rreganjr.requel.annotation.Issue onMail = addIssue(originalProject, mailGoal,
				projectUser, issueText);
		com.rreganjr.requel.annotation.Position rename = null;
		for (com.rreganjr.requel.annotation.Issue issue : List.of(onPrint, onMail)) {
			com.rreganjr.requel.annotation.command.EditPositionCommand ignore =
					annotationCommandFactory.newEditIgnorePositionCommand();
			ignore.setEditedBy(projectUser);
			ignore.setIssue(issue);
			ignore.setText("Ignore this word.");
			commandHandler.execute(ignore);
			com.rreganjr.requel.annotation.command.EditPositionCommand change =
					annotationCommandFactory.newEditPositionCommand();
			change.setEditedBy(projectUser);
			change.setIssue(issue);
			change.setText("Change the word \"statement\" to \"summary\" " + ts + ".");
			if (rename != null) {
				change.setPosition(rename);
			}
			rename = commandHandler.execute(change).getPosition();
		}
		entityManager.flush();
		assertThat(rename.getIssues()).as("the two issues share the position").hasSize(2);

		String reName = originalProject.getName() + " Shared " + Instant.now().toEpochMilli();
		importProject(exportProject(originalProject), projectUser, reName);
		entityManager.flush();
		entityManager.clear();

		for (Goal goal : List.of(printGoal, mailGoal)) {
			com.rreganjr.requel.annotation.Issue imported = issueWithText(issuesOnGoal(reName, goal),
					issueText);
			assertThat(imported.getPositions()).as("positions on the issue on " + goal.getName())
					.extracting(com.rreganjr.requel.annotation.Position::getText)
					.containsExactlyInAnyOrder("Ignore this word.",
							"Change the word \"statement\" to \"summary\" " + ts + ".");
		}
	}

	/**
	 * Issue #703: two questions, each with its own "Yes" and "No", keep them through one import and
	 * then another. An import makes all of them at once, for the same user, and the next export used
	 * to write only one "Yes" and one "No": the other question pointed at positions that weren't in
	 * the file, and lost them when it was imported.
	 */
	@Test
	@Transactional
	void sameTextPositionsOfTwoIssuesSurviveOneImportAfterAnother() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project original = createSampleProject(projectUser);
		String ts = Long.toString(System.nanoTime());
		Goal free = createGoal(original, "Free entry " + ts, "Entry costs nothing.", projectUser);
		Goal quick = createGoal(original, "Quick entry " + ts, "Entry takes a minute.", projectUser);
		for (Goal goal : List.of(free, quick)) {
			com.rreganjr.requel.annotation.Issue question = entityManager.find(
					com.rreganjr.requel.annotation.impl.IssueImpl.class, addIssue(original, goal,
							projectUser, "Is " + goal.getName() + " worth it?").getId());
			for (String text : List.of("Yes", "No")) {
				com.rreganjr.requel.annotation.impl.PositionImpl answer =
						new com.rreganjr.requel.annotation.impl.PositionImpl(text, projectUser);
				answer.getIssues().add(question);
				entityManager.persist(answer);
				question.getPositions().add(answer);
			}
		}
		entityManager.flush();

		String from = original.getName();
		for (String to : List.of(from + " once", from + " twice")) {
			entityManager.clear();
			byte[] file = exportProject(projectRepository.findProjectByName(from));
			String xml = new String(file, StandardCharsets.UTF_8);
			assertThat(idsMatching(xml, "<[\\w:]*positionRef>([^<]+)<")).as("every answer is in the file")
					.isSubsetOf(idsMatching(xml, "[pP]osition [^>]*\\bid=\"([^\"]+)\""));
			assertXmlMatchesProjectSchema(file);
			importProject(file, projectUser, to);
			entityManager.flush();
			entityManager.clear();
			for (Goal goal : List.of(free, quick)) {
				assertThat(issueWithText(issuesOnGoal(to, goal), "Is " + goal.getName() + " worth it?")
						.getPositions()).as(to + ": " + goal.getName())
						.extracting(com.rreganjr.requel.annotation.Position::getText)
						.containsExactlyInAnyOrder("Yes", "No");
			}
			from = to;
		}
	}

	private static Set<String> idsMatching(String xml, String pattern) {
		return java.util.regex.Pattern.compile(pattern).matcher(xml).results()
				.map(match -> match.group(1)).collect(Collectors.toSet());
	}

	/**
	 * Issue #703: a project from another server, whose organization is new here, with a user who is
	 * new here too and belongs to it. The project's organization wasn't saved yet when the user's was
	 * looked up, so it was made twice and the import failed.
	 */
	@Test
	@Transactional
	void importsAProjectAndItsUserFromAnOrganizationThatIsNewHere() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project original = createSampleProject(projectUser);
		String ts = Long.toString(System.nanoTime());
		String username = "mover-" + ts;
		EditUserCommand user = userCommandFactory.newEditUserCommand();
		user.setUsername(username);
		user.setPassword("mover-password");
		user.setRepassword("mover-password");
		user.setName("Moving User");
		user.setEmailAddress(username + "@example.com");
		user.setOrganizationName("Old Place " + ts);
		user.addUserRoleName(ProjectUserRole.getRoleName(ProjectUserRole.class));
		commandHandler.execute(user);
		createUserStakeholder(original, projectUser, username);
		entityManager.flush();
		String organization = "New Place " + ts;
		String xml = new String(exportProject(original), StandardCharsets.UTF_8)
				.replaceAll("(<(?:\\w+:)?organization [^>]*name=\")[^\"]*", "$1" + organization)
				.replace(username, "new-" + username);

		Project imported = importProject(xml.getBytes(StandardCharsets.UTF_8), projectUser,
				original.getName() + " moved");
		entityManager.flush();
		entityManager.clear();

		imported = projectRepository.findProjectByName(imported.getName());
		assertThat(imported.getOrganization().getName()).isEqualTo(organization);
		assertThat(userRepository.findUserByUsername("new-" + username).getOrganization())
				.isEqualTo(imported.getOrganization());
		assertThat(entityManager.createQuery(
				"select count(o) from OrganizationImpl o where o.name = :name", Long.class)
				.setParameter("name", organization).getSingleResult()).isEqualTo(1L);
	}

	/**
	 * Issue #271: an issue's severity is exported and imported, and a file exported before #271
	 * (no {@code severity} attribute) imports each issue with its kind's default.
	 */
	@Test
	@Transactional
	void issueSeverityRoundTripsAndOldFilesGetTheDefault() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand high =
				annotationCommandFactory.newEditIssueCommand();
		high.setEditedBy(projectUser);
		high.setGroupingObject(originalProject);
		high.setAnnotatable(goal);
		high.setText("Admin console may be tenant-wide " + ts);
		high.setMustBeResolved(true);
		high.setSeverity(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
		commandHandler.execute(high);

		com.rreganjr.requel.annotation.command.EditLexicalIssueCommand lexical =
				annotationCommandFactory.newEditLexicalIssueCommand();
		lexical.setEditedBy(projectUser);
		lexical.setGroupingObject(originalProject);
		lexical.setAnnotatable(goal);
		lexical.setWord("zorblat" + ts);
		lexical.setAnnotatableEntityPropertyName("Name");
		lexical.setText("The word zorblat" + ts + " is not recognized.");
		lexical.setMustBeResolved(true);
		commandHandler.execute(lexical);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").contains("severity=\"HIGH\"").contains("severity=\"LOW\"");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " Severity " + Instant.now().toEpochMilli();
		importProject(exportedBytes, projectUser, reName);
		// An export from before #271: the same file with every severity attribute removed.
		byte[] oldBytes = xml.replaceAll(" severity=\"[A-Z]+\"", "")
				.getBytes(StandardCharsets.UTF_8);
		assertXmlMatchesProjectSchema(oldBytes);
		String oldName = originalProject.getName() + " PreSeverity " + Instant.now().toEpochMilli();
		importProject(oldBytes, projectUser, oldName);
		entityManager.flush();
		entityManager.clear();

		List<com.rreganjr.requel.annotation.Issue> roundTripped = issuesOnGoal(reName, goal);
		assertThat(issueWithText(roundTripped, "Admin console may be tenant-wide " + ts)
				.getSeverity()).isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.HIGH);
		assertThat(issueWithText(roundTripped, "The word zorblat" + ts + " is not recognized.")
				.getSeverity()).isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.LOW);

		List<com.rreganjr.requel.annotation.Issue> fromOldFile = issuesOnGoal(oldName, goal);
		assertThat(issueWithText(fromOldFile, "Admin console may be tenant-wide " + ts)
				.getSeverity()).as("plain issue default")
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.MEDIUM);
		assertThat(issueWithText(fromOldFile, "The word zorblat" + ts + " is not recognized.")
				.getSeverity()).as("lexical issue default")
				.isEqualTo(com.rreganjr.requel.annotation.IssueSeverity.LOW);
	}

	/**
	 * Issue #257: every goal relation type round-trips with its direction. Before #257 the
	 * streaming import kept only Supports, so a Conflicts relation was lost on every import. A
	 * type this build does not know is skipped and the rest of the file imports.
	 */
	@Test
	@Transactional
	void everyGoalRelationTypeRoundTripsAndAnUnknownTypeIsSkipped() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		createGoal(originalProject, "Relation hub", "The goal every relation starts from.", projectUser);
		for (com.rreganjr.requel.project.GoalRelationType type
				: com.rreganjr.requel.project.GoalRelationType.values()) {
			createGoal(originalProject, "Spoke " + type.name(), "Related by " + type.name() + ".",
					projectUser);
			com.rreganjr.requel.project.command.EditGoalRelationCommand relate =
					projectCommandFactory.newEditGoalRelationCommand();
			relate.setAnalysisEnabled(false);
			relate.setEditedBy(projectUser);
			relate.setProjectOrDomain(originalProject);
			relate.setFromGoal("Relation hub");
			relate.setToGoal("Spoke " + type.name());
			relate.setRelationType(type.name());
			commandHandler.execute(relate);
		}
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML")
				.contains("relationType=\"Conflicts\"").contains("relationType=\"Measures\"");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " Relations " + Instant.now().toEpochMilli();
		importProject(exportedBytes, projectUser, reName);
		// A newer export, or a hand edit: a relation type this build does not know.
		byte[] unknownBytes = xml.replace("relationType=\"Obstructs\"", "relationType=\"Blocks\"")
				.getBytes(StandardCharsets.UTF_8);
		String unknownName = originalProject.getName() + " Unknown " + Instant.now().toEpochMilli();
		importProject(unknownBytes, projectUser, unknownName);
		entityManager.flush();
		entityManager.clear();

		java.util.Map<String, com.rreganjr.requel.project.GoalRelationType> expected =
				new java.util.TreeMap<>();
		for (com.rreganjr.requel.project.GoalRelationType type
				: com.rreganjr.requel.project.GoalRelationType.values()) {
			expected.put("Spoke " + type.name(), type);
		}
		assertThat(hubRelations(reName)).as("all seven, from the hub").isEqualTo(expected);

		expected.remove("Spoke Obstructs");
		assertThat(hubRelations(unknownName)).as("the unknown one skipped").isEqualTo(expected);
		assertThat(projectRepository.findProjectByName(unknownName).getGoals())
				.as("its goals still import")
				.anyMatch(goal -> goal.getName().equals("Spoke Obstructs"));
	}

	/** The imported hub's outgoing relations, target goal name → type. */
	private java.util.Map<String, com.rreganjr.requel.project.GoalRelationType> hubRelations(
			String projectName) {
		Goal hub = findGoalByName(projectRepository.findProjectByName(projectName), "Relation hub");
		java.util.Map<String, com.rreganjr.requel.project.GoalRelationType> relations =
				new java.util.TreeMap<>();
		hub.getRelationsFromThisGoal().forEach(relation -> relations.put(
				relation.getToGoal().getName(), relation.getRelationType()));
		return relations;
	}

	private List<com.rreganjr.requel.annotation.Issue> issuesOnGoal(String projectName, Goal goal) {
		Goal importedGoal = projectRepository.findProjectByName(projectName).getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow(() -> new AssertionError("goal " + goal.getName() + " not imported"));
		return importedGoal.getAnnotations().stream()
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast).collect(Collectors.toList());
	}

	/**
	 * Issue #371: the project's own assistant definitions round-trip, arrive switched off, a copy
	 * whose bundled version moved on reads out of date, and an invalid one in the file is skipped
	 * while the rest imports. The export points at the 2.1 schema.
	 */
	@Test
	@Transactional
	void assistantDefinitionsRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Long id = originalProject.getId();
		var bundledGoal = assistantDefinitions.bundled("ai-review-goal").orElseThrow();
		var fork = assistantDefinitions.fork(id, "ai-review-goal", "project");
		assistantDefinitions.edit(id, "ai-review-goal", fork.lockVersion(),
				new com.rreganjr.requel.project.ProjectAssistantDefinitions.Draft(null,
						"ai-review-goal", "Our goal review", java.util.Set.of("Goal"),
						java.util.List.of("entity"), java.util.Map.of(),
						"Goals name a measurable outcome.", bundledGoal.vocabulary(), false, null),
				"project");
		assistantDefinitions.create(id, new com.rreganjr.requel.project.ProjectAssistantDefinitions.Draft(
				"POLICY", "house-style", "House style", java.util.Set.of(),
				java.util.List.of("entity", "project-names"), java.util.Map.of("project-names", 2000),
				"Check the house style.", java.util.List.of(
						new com.rreganjr.requel.project.ProjectAssistantDefinitions.Vocabulary(
								"RULE_BROKEN", "A house rule is broken.", null)),
				true, null), "project");
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").contains("<assistantDefinitions>")
				.contains("integration/2.1/project.xsd");
		assertXmlMatchesProjectSchema(exportedBytes);

		// The bundled goal review the copy came from moves on, and the file brings one bad definition.
		String edited = xml.replaceFirst("forkedFromVersion=\"\\d+\"",
				"forkedFromVersion=\"" + (bundledGoal.version() - 1) + "\"")
				.replace("</assistantDefinitions>", "<assistantDefinition key=\"Not A Key\" kind="
						+ "\"POLICY\"><displayName>Bad</displayName><instructions>x</instructions>"
						+ "</assistantDefinition></assistantDefinitions>");
		Project reimported = importProject(edited.getBytes(StandardCharsets.UTF_8), projectUser,
				originalProject.getName() + " Definitions " + Instant.now().toEpochMilli());
		entityManager.flush();
		Long newId = reimported.getId();

		var imported = assistantDefinitions.own(newId);
		assertThat(imported).extracting(com.rreganjr.requel.project.ProjectAssistantDefinitions.View::key)
				.as("the bad key is skipped, the rest imports")
				.containsExactlyInAnyOrder("ai-review-goal", "house-style");
		assertThat(imported).filteredOn(v -> v.key().equals("ai-review-goal")).singleElement()
				.satisfies(v -> {
					assertThat(v.displayName()).isEqualTo("Our goal review");
					assertThat(v.instructions()).isEqualTo("Goals name a measurable outcome.");
					assertThat(v.forkedFromVersion()).isEqualTo(bundledGoal.version() - 1);
					assertThat(v.bundledVersion()).as("so it reads out of date")
							.isEqualTo(bundledGoal.version());
				});
		assertThat(imported).filteredOn(v -> v.key().equals("house-style")).singleElement()
				.satisfies(v -> {
					assertThat(v.kind()).isEqualTo("POLICY");
					assertThat(v.localOnly()).isTrue();
					assertThat(v.contextProviders()).containsExactly("entity", "project-names");
					assertThat(v.contextBudgets()).containsEntry("project-names", 2000);
					assertThat(v.vocabulary()).extracting(
							com.rreganjr.requel.project.ProjectAssistantDefinitions.Vocabulary::description)
							.containsExactly("A house rule is broken.");
				});
		assertThat(assistantSettings.disabledAssistants(newId))
				.as("imported definitions arrive switched off")
				.contains("ai-review-goal", "house-style");
		// the original keeps its own, switched on
		assertThat(assistantSettings.disabledAssistants(id)).doesNotContain("ai-review-goal",
				"house-style");
	}

	/** Issue #459: a RewriteNamePosition round-trips with its proposed and expected names. */
	@Test
	@Transactional
	void rewriteNamePositionRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(goal);
		issueCommand.setText("Rename me " + ts);
		issueCommand.setMustBeResolved(false);
		com.rreganjr.requel.annotation.Issue issue = commandHandler.execute(issueCommand).getIssue();
		com.rreganjr.requel.annotation.command.EditRewriteNamePositionCommand rewrite =
				annotationCommandFactory.newEditRewriteNamePositionCommand();
		rewrite.setEditedBy(projectUser);
		rewrite.setIssue(issue);
		rewrite.setText("Rewrite as \"Host renames " + ts + "\".");
		rewrite.setProposedName("Host renames " + ts);
		rewrite.setExpectedName(goal.getName());
		commandHandler.execute(rewrite);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<rewriteNamePosition ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Rewrite " + Instant.now().toEpochMilli());
		entityManager.flush();

		Goal importedGoal = reimported.getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow();
		com.rreganjr.requel.annotation.impl.RewriteNamePosition imported = importedGoal
				.getAnnotations().stream().map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Rename me " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.impl.RewriteNamePosition.class::isInstance)
				.map(com.rreganjr.requel.annotation.impl.RewriteNamePosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no RewriteNamePosition imported"));
		assertThat(imported.getProposedName()).isEqualTo("Host renames " + ts);
		assertThat(imported.getExpectedName()).isEqualTo(goal.getName());
	}

	/** Issue #472: a MergeStepsPosition round-trips with its proposed and both expected names. */
	@Test
	@Transactional
	void mergeStepsPositionRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(goal);
		issueCommand.setText("Merge me " + ts);
		issueCommand.setMustBeResolved(false);
		com.rreganjr.requel.annotation.Issue issue = commandHandler.execute(issueCommand).getIssue();
		com.rreganjr.requel.project.command.EditMergeStepsPositionCommand merge =
				projectCommandFactory.newEditMergeStepsPositionCommand();
		merge.setEditedBy(projectUser);
		merge.setIssue(issue);
		merge.setText("Merge into \"Host signs in and starts " + ts + "\".");
		merge.setProposedName("Host signs in and starts " + ts);
		merge.setExpectedName("Host signs in " + ts);
		merge.setExpectedSecondName("Host starts " + ts);
		commandHandler.execute(merge);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<mergeStepsPosition ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Merge " + Instant.now().toEpochMilli());
		entityManager.flush();

		Goal importedGoal = reimported.getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow();
		com.rreganjr.requel.project.impl.MergeStepsPosition imported = importedGoal
				.getAnnotations().stream().map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Merge me " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.project.impl.MergeStepsPosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.MergeStepsPosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no MergeStepsPosition imported"));
		assertThat(imported.getProposedName()).isEqualTo("Host signs in and starts " + ts);
		assertThat(imported.getExpectedName()).isEqualTo("Host signs in " + ts);
		assertThat(imported.getExpectedSecondName()).isEqualTo("Host starts " + ts);
	}

	/** #613: a MergeAllStepsPosition round-trips with its merges in order. */
	@Test
	@Transactional
	void mergeAllStepsPositionRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());
		// Not in the names' order, so an order lost on the way shows.
		java.util.List<com.rreganjr.requel.project.StepMerge> merges = java.util.List.of(
				new com.rreganjr.requel.project.StepMerge("Zoe signs in and starts", "Zoe signs in", "Zoe starts"),
				new com.rreganjr.requel.project.StepMerge("Zoe signs in and starts and ends",
						"Zoe signs in and starts", "Zoe ends"),
				new com.rreganjr.requel.project.StepMerge("Abe saves and sends", "Abe saves", "Abe sends"));

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(goal);
		issueCommand.setText("Merge all of me " + ts);
		issueCommand.setMustBeResolved(false);
		com.rreganjr.requel.annotation.Issue issue = commandHandler.execute(issueCommand).getIssue();
		com.rreganjr.requel.project.command.EditMergeAllStepsPositionCommand mergeAll =
				projectCommandFactory.newEditMergeAllStepsPositionCommand();
		mergeAll.setEditedBy(projectUser);
		mergeAll.setIssue(issue);
		mergeAll.setText("Merge all " + ts);
		mergeAll.setMerges(merges);
		commandHandler.execute(mergeAll);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<mergeAllStepsPosition ").contains("<merge ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " MergeAll " + Instant.now().toEpochMilli());
		entityManager.flush();
		entityManager.clear();

		com.rreganjr.requel.project.impl.MergeAllStepsPosition imported = projectRepository
				.findProjectByName(reimported.getName()).getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName()))
				.flatMap(candidate -> candidate.getAnnotations().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Merge all of me " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.project.impl.MergeAllStepsPosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.MergeAllStepsPosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no MergeAllStepsPosition imported"));
		assertThat(imported.getMerges()).isEqualTo(merges);
	}

	/**
	 * #516: the project's applied domains round-trip, one this server doesn't have included: its
	 * record is kept, by name, so the overview shows it as not loaded.
	 */
	@Test
	@Transactional
	void appliedDomainsRoundTripEvenWhenTheServerLacksTheDomain() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		com.rreganjr.requel.project.impl.ProjectImpl impl = entityManager.find(
				com.rreganjr.requel.project.impl.ProjectImpl.class, originalProject.getId());
		impl.getAppliedDomains().add(new com.rreganjr.requel.project.impl.AppliedDomainImpl(
				"elsewhere-domain", "A Domain From Elsewhere", 4, new java.util.Date(),
				entityManager.find(com.rreganjr.requel.user.impl.UserImpl.class, projectUser.getId())));
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<appliedDomain ").contains("key=\"elsewhere-domain\"");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Domains " + Instant.now().toEpochMilli());
		entityManager.flush();

		com.rreganjr.requel.project.impl.ProjectImpl imported = entityManager.find(
				com.rreganjr.requel.project.impl.ProjectImpl.class, reimported.getId());
		assertThat(imported.getAppliedDomains()).singleElement().satisfies(applied -> {
			assertThat(applied.getDomainKey()).isEqualTo("elsewhere-domain");
			assertThat(applied.getDomainName()).isEqualTo("A Domain From Elsewhere");
			assertThat(applied.getDomainVersion()).isEqualTo(4);
			assertThat(applied.getAppliedBy().getUsername()).isEqualTo(projectUser.getUsername());
		});
	}

	/** #515: a domain question on the project round-trips with its options' domain, version and ref. */
	@Test
	@Transactional
	void applyDomainOptionPositionRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(originalProject);
		issueCommand.setText("Self-hosted or a site builder? " + ts);
		issueCommand.setMustBeResolved(true);
		com.rreganjr.requel.annotation.Issue issue = com.rreganjr.repository.jpa.EntityProxyInterceptor
				.unwrap(commandHandler.execute(issueCommand).getIssue());
		issue = entityManager.find(com.rreganjr.requel.annotation.impl.IssueImpl.class, issue.getId());
		com.rreganjr.requel.project.impl.ApplyDomainOptionPosition option =
				new com.rreganjr.requel.project.impl.ApplyDomainOptionPosition("Self-hosted",
						entityManager.find(com.rreganjr.requel.user.impl.UserImpl.class, projectUser.getId()),
						"fixture-domain", 3, "q1/o2");
		entityManager.persist(option);
		option.getIssues().add(issue);
		issue.getPositions().add(option);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<applyDomainOptionPosition ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Domain " + Instant.now().toEpochMilli());
		entityManager.flush();

		com.rreganjr.requel.project.impl.ApplyDomainOptionPosition imported = reimported
				.getAnnotations().stream().map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Self-hosted or a site builder? " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.project.impl.ApplyDomainOptionPosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.ApplyDomainOptionPosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no ApplyDomainOptionPosition imported"));
		assertThat(imported.getText()).isEqualTo("Self-hosted");
		assertThat(imported.getDomainKey()).isEqualTo("fixture-domain");
		assertThat(imported.getDomainVersion()).isEqualTo(3);
		assertThat(imported.getOptionRef()).isEqualTo("q1/o2");
	}

	/** #581: a differing-steps question round-trips with its domain, version and scenario name. */
	@Test
	@Transactional
	void useDomainStepsPositionRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(originalProject);
		issueCommand.setText("Version 2 has different steps " + ts);
		com.rreganjr.requel.annotation.Issue issue = com.rreganjr.repository.jpa.EntityProxyInterceptor
				.unwrap(commandHandler.execute(issueCommand).getIssue());
		issue = entityManager.find(com.rreganjr.requel.annotation.impl.IssueImpl.class, issue.getId());
		com.rreganjr.requel.project.impl.UseDomainStepsPosition use =
				new com.rreganjr.requel.project.impl.UseDomainStepsPosition("Use version 2's steps.",
						entityManager.find(com.rreganjr.requel.user.impl.UserImpl.class, projectUser.getId()),
						"web-application", 2, "Pay for an order");
		entityManager.persist(use);
		use.getIssues().add(issue);
		issue.getPositions().add(use);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<useDomainStepsPosition ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Steps " + Instant.now().toEpochMilli());
		entityManager.flush();

		com.rreganjr.requel.project.impl.UseDomainStepsPosition imported = reimported
				.getAnnotations().stream().map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Version 2 has different steps " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.project.impl.UseDomainStepsPosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.UseDomainStepsPosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no UseDomainStepsPosition imported"));
		assertThat(imported.getText()).isEqualTo("Use version 2's steps.");
		assertThat(imported.getDomainKey()).isEqualTo("web-application");
		assertThat(imported.getDomainVersion()).isEqualTo(2);
		assertThat(imported.getDomainScenarioName()).isEqualTo("Pay for an order");
	}

	/** #647: a written answer round-trips with its question, what it fills and the item it filled. */
	@Test
	@Transactional
	void answerDomainQuestionPositionRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(originalProject);
		issueCommand.setText("Who approves refunds? " + ts);
		com.rreganjr.requel.annotation.Issue issue = com.rreganjr.repository.jpa.EntityProxyInterceptor
				.unwrap(commandHandler.execute(issueCommand).getIssue());
		issue = entityManager.find(com.rreganjr.requel.annotation.impl.IssueImpl.class, issue.getId());
		com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition answer =
				new com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition("Customer Operations",
						entityManager.find(com.rreganjr.requel.user.impl.UserImpl.class, projectUser.getId()),
						"web-shop", 2, "q-refunds", com.rreganjr.requel.project.DomainAnswerField.STAKEHOLDER_NAME);
		answer.setItemKey("SH-7Q2K9M");
		entityManager.persist(answer);
		answer.getIssues().add(issue);
		issue.getPositions().add(answer);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<answerDomainQuestionPosition ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Answer " + Instant.now().toEpochMilli());
		entityManager.flush();

		com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition imported = reimported
				.getAnnotations().stream().map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Who approves refunds? " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no AnswerDomainQuestionPosition imported"));
		assertThat(imported.getText()).isEqualTo("Customer Operations");
		assertThat(imported.getDomainKey()).isEqualTo("web-shop");
		assertThat(imported.getDomainVersion()).isEqualTo(2);
		assertThat(imported.getQuestionRef()).isEqualTo("q-refunds");
		assertThat(imported.getAnswerField())
				.isEqualTo(com.rreganjr.requel.project.DomainAnswerField.STAKEHOLDER_NAME);
		assertThat(imported.getItemKey()).isEqualTo("SH-7Q2K9M");
	}

	/** #468: the two new positions round-trip with what they change. */
	@Test
	@Transactional
	void setStepActorAndAddActorToUseCasePositionsRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditIssueCommand issueCommand =
				annotationCommandFactory.newEditIssueCommand();
		issueCommand.setEditedBy(projectUser);
		issueCommand.setGroupingObject(originalProject);
		issueCommand.setAnnotatable(goal);
		issueCommand.setText("Who does it " + ts);
		issueCommand.setMustBeResolved(false);
		com.rreganjr.requel.annotation.Issue issue = commandHandler.execute(issueCommand).getIssue();
		com.rreganjr.requel.project.command.EditSetStepActorPositionCommand set =
				projectCommandFactory.newEditSetStepActorPositionCommand();
		set.setEditedBy(projectUser);
		set.setIssue(issue);
		set.setText("Set the actor to Clerk: \"Clerk files it " + ts + "\".");
		set.setProposedName("files it " + ts);
		set.setExpectedName("File it " + ts);
		set.setActorRoleName("NAMED");
		set.setActorName("Clerk");
		commandHandler.execute(set);
		com.rreganjr.requel.project.command.EditAddActorToUseCasePositionCommand add =
				projectCommandFactory.newEditAddActorToUseCasePositionCommand();
		add.setEditedBy(projectUser);
		add.setIssue(issue);
		add.setText("Add \"Clerk\" to the use case \"Close " + ts + "\".");
		add.setActorName("Clerk");
		add.setUseCaseName("Close " + ts);
		commandHandler.execute(add);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.contains("<setStepActorPosition ").contains("<addActorToUseCasePosition ");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Pos " + Instant.now().toEpochMilli());
		entityManager.flush();

		java.util.List<Object> positions = reimported.getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow().getAnnotations().stream().map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().equals("Who does it " + ts))
				.flatMap(candidate -> candidate.getPositions().stream())
				.map(position -> (Object) org.hibernate.Hibernate.unproxy(position)).toList();
		com.rreganjr.requel.project.impl.SetStepActorPosition importedSet = positions.stream()
				.filter(com.rreganjr.requel.project.impl.SetStepActorPosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.SetStepActorPosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no SetStepActorPosition"));
		assertThat(importedSet.getProposedName()).isEqualTo("files it " + ts);
		assertThat(importedSet.getExpectedName()).isEqualTo("File it " + ts);
		assertThat(importedSet.getActorRoleName()).isEqualTo("NAMED");
		assertThat(importedSet.getActorName()).isEqualTo("Clerk");
		com.rreganjr.requel.project.impl.AddActorToUseCasePosition importedAdd = positions.stream()
				.filter(com.rreganjr.requel.project.impl.AddActorToUseCasePosition.class::isInstance)
				.map(com.rreganjr.requel.project.impl.AddActorToUseCasePosition.class::cast)
				.findFirst().orElseThrow(() -> new AssertionError("no AddActorToUseCasePosition"));
		assertThat(importedAdd.getActorName()).isEqualTo("Clerk");
		assertThat(importedAdd.getUseCaseName()).isEqualTo("Close " + ts);
	}

	/**
	 * #468: each actor role on a step, and a role on a scenario's own name, round-trips; a NAMED
	 * role keeps its actor.
	 */
	@Test
	@Transactional
	void stepActorRolesRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Actor actor = originalProject.getActors().iterator().next();
		String ts = Long.toString(System.nanoTime());

		EditScenarioStepCommand primary = newScenarioStepCommand(originalProject, projectUser,
				"ends the room " + ts, null, ScenarioType.Primary);
		primary.setActorRoleName("PRIMARY_ACTOR");
		EditScenarioStepCommand system = newScenarioStepCommand(originalProject, projectUser,
				"logs the end " + ts, null, ScenarioType.Primary);
		system.setActorRoleName("SYSTEM");
		EditScenarioStepCommand named = newScenarioStepCommand(originalProject, projectUser,
				"approves the end " + ts, null, ScenarioType.Primary);
		named.setActorName(actor.getName());
		EditScenarioStepCommand plain = newScenarioStepCommand(originalProject, projectUser,
				"Someone tidies up " + ts, null, ScenarioType.Primary);
		EditScenarioCommand scenarioCommand = projectCommandFactory.newEditScenarioCommand();
		scenarioCommand.setAnalysisEnabled(false);
		scenarioCommand.setEditedBy(projectUser);
		scenarioCommand.setProjectOrDomain(originalProject);
		scenarioCommand.setName("ends a room " + ts);
		scenarioCommand.setScenarioTypeName(ScenarioType.Primary.name());
		scenarioCommand.setActorRoleName("PRIMARY_ACTOR");
		scenarioCommand.setStepCommands(List.of(primary, system, named, plain));
		commandHandler.execute(scenarioCommand);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String exported = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(exported).as("exported XML").contains("actorRole=\"PRIMARY_ACTOR\"")
				.contains("actorRole=\"SYSTEM\"").contains("actorRole=\"NAMED\"")
				.contains("actorRef>");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Roles " + Instant.now().toEpochMilli());
		entityManager.flush();

		java.util.Map<String, Step> byName = new java.util.HashMap<>();
		for (Scenario scenario : reimported.getScenarios()) {
			byName.put(scenario.getName(), scenario);
			for (Step step : scenario.getSteps()) {
				byName.put(step.getName(), step);
			}
		}
		assertThat(byName.get("ends a room " + ts).getActorRole())
				.isEqualTo(com.rreganjr.requel.project.ActorRole.PRIMARY_ACTOR);
		assertThat(byName.get("ends the room " + ts).getActorRole())
				.isEqualTo(com.rreganjr.requel.project.ActorRole.PRIMARY_ACTOR);
		assertThat(byName.get("logs the end " + ts).getActorRole())
				.isEqualTo(com.rreganjr.requel.project.ActorRole.SYSTEM);
		Step importedNamed = byName.get("approves the end " + ts);
		assertThat(importedNamed.getActorRole())
				.isEqualTo(com.rreganjr.requel.project.ActorRole.NAMED);
		assertThat(importedNamed.getActor().getName()).isEqualTo(actor.getName());
		assertThat(importedNamed.getActor().getProjectOrDomain()).isEqualTo(reimported);
		assertThat(byName.get("Someone tidies up " + ts).getActorRole()).isNull();
	}

	/** Issue #578: a story's scenarios round-trip in the story's order. */
	@Test
	@Transactional
	void storyScenariosRoundTripInOrder() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Story story = originalProject.getStories().iterator().next();
		Scenario standalone = originalProject.getScenarios().stream()
				.filter(s -> s.getName().startsWith("Standalone Scenario ")).findFirst().orElseThrow();
		Scenario primary = originalProject.getUseCases().iterator().next().getScenario();
		for (Scenario scenario : List.of(standalone, primary)) {
			com.rreganjr.requel.project.command.AddScenarioToStoryCommand add = projectCommandFactory
					.newAddScenarioToStoryCommand();
			add.setEditedBy(projectUser);
			add.setStory(story);
			add.setScenario(scenario);
			commandHandler.execute(add);
		}
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		assertThat(new String(exportedBytes, StandardCharsets.UTF_8)).as("exported XML")
				.containsPattern("<(\\w+:)?scenarios>\\s*<(\\w+:)?scenarioRef>");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Stories " + Instant.now().toEpochMilli());
		entityManager.flush();

		Story imported = findStoryByName(reimported, story.getName());
		assertThat(imported.getScenarios()).extracting(Scenario::getName)
				.containsExactly(standalone.getName(), primary.getName());
		assertThat(imported.getScenarios()).allSatisfy(
				s -> assertThat(s.getProjectOrDomain()).isEqualTo(reimported));
	}

	/**
	 * Issue #582: the solution tree round-trips as nesting, with each element's kind, technology,
	 * external flag, key and annotations.
	 */
	@Test
	@Transactional
	void solutionElementsRoundTripAsATree() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		com.rreganjr.requel.project.SolutionElement shop = solutionElement(originalProject, projectUser,
				"Shop", com.rreganjr.requel.project.SolutionElementKind.SYSTEM, null, null, null);
		solutionElement(originalProject, projectUser, "Stripe",
				com.rreganjr.requel.project.SolutionElementKind.SYSTEM, null, "Payments API", true);
		com.rreganjr.requel.project.SolutionElement api = solutionElement(originalProject, projectUser,
				"API", com.rreganjr.requel.project.SolutionElementKind.CONTAINER, shop, "Spring Boot", null);
		com.rreganjr.requel.project.SolutionElement cart = solutionElement(originalProject, projectUser,
				"Cart", com.rreganjr.requel.project.SolutionElementKind.COMPONENT, api, null, null);
		solutionElement(originalProject, projectUser, "Pricing",
				com.rreganjr.requel.project.SolutionElementKind.MODULE, cart, null, null);
		addNote(originalProject, cart, projectUser, "The cart holds at most 50 lines.");
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").containsPattern(
				"<(\\w+:)?solutionElements>\\s*<(\\w+:)?solutionElement [^>]*kind=\"SYSTEM\"");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Solution " + Instant.now().toEpochMilli());
		entityManager.flush();

		java.util.Map<String, com.rreganjr.requel.project.SolutionElement> byName = new java.util.HashMap<>();
		reimported.getSolutionElements().forEach(e -> byName.put(e.getName(), e));
		assertThat(byName).containsOnlyKeys("Shop", "Stripe", "API", "Cart", "Pricing");
		assertThat(byName.get("Stripe").isExternal()).isTrue();
		assertThat(byName.get("Stripe").getTechnology()).isEqualTo("Payments API");
		assertThat(byName.get("Shop").isExternal()).isFalse();
		assertThat(byName.get("API").getKind()).isEqualTo(com.rreganjr.requel.project.SolutionElementKind.CONTAINER);
		assertThat(byName.get("API").getTechnology()).isEqualTo("Spring Boot");
		assertThat(byName.get("API").getParent().getId()).isEqualTo(byName.get("Shop").getId());
		assertThat(byName.get("Cart").getParent().getId()).isEqualTo(byName.get("API").getId());
		assertThat(byName.get("Pricing").getParent().getId()).isEqualTo(byName.get("Cart").getId());
		assertThat(byName.get("Stripe").getParent()).isNull();
		assertThat(byName.get("Shop").getChildren()).extracting(com.rreganjr.requel.project.SolutionElement::getName)
				.containsExactly("API");
		assertThat(byName.get("Cart").getEntityKey()).isEqualTo(cart.getEntityKey()).startsWith("SE-");
		assertThat(byName.get("Cart").getAnnotations()).extracting(Annotation::getText)
				.containsExactly("The cart holds at most 50 lines.");
	}

	/**
	 * #611 (AC): an actor's kind round-trips, a chosen Person included; an actor with none, as in a
	 * file from before 2.3, has no attribute and comes back a person nobody chose.
	 */
	@Test
	@Transactional
	void actorKindsRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String suffix = " " + UUID.randomUUID();
		Actor payments = createActor(originalProject, "Payments" + suffix, "Takes payments.", projectUser);
		Actor clerk = createActor(originalProject, "Clerk" + suffix, "Packs orders.", projectUser);
		createActor(originalProject, "Buyer" + suffix, "Buys things.", projectUser);
		setKind(payments, com.rreganjr.requel.project.ActorKind.SYSTEM, projectUser);
		setKind(clerk, com.rreganjr.requel.project.ActorKind.PERSON, projectUser);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").containsPattern("<(\\w+:)?actor [^>]*kind=\"SYSTEM\"")
				.containsPattern("<(\\w+:)?actor [^>]*kind=\"PERSON\"");
		assertThat(xml.split("<(\\w+:)?actor [^>]*kind=")).as("only the chosen kinds").hasSize(3);
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Kinds " + Instant.now().toEpochMilli());
		entityManager.flush();

		java.util.Map<String, Actor> byName = new java.util.HashMap<>();
		reimported.getActors().forEach(a -> byName.put(a.getName(), a));
		assertThat(byName.get("Payments" + suffix).getKind())
				.isEqualTo(com.rreganjr.requel.project.ActorKind.SYSTEM);
		assertThat(byName.get("Clerk" + suffix).getChosenKind())
				.isEqualTo(com.rreganjr.requel.project.ActorKind.PERSON);
		assertThat(byName.get("Buyer" + suffix).getKind())
				.isEqualTo(com.rreganjr.requel.project.ActorKind.PERSON);
		assertThat(byName.get("Buyer" + suffix).getChosenKind()).isNull();

		// #653: a hand edit
		String unknown = xml.replace("kind=\"SYSTEM\"", "kind=\"ROBOT\"");
		assertThatThrownBy(() -> importProject(unknown.getBytes(StandardCharsets.UTF_8), projectUser,
				originalProject.getName() + " Unknown kind " + Instant.now().toEpochMilli()))
				.hasStackTraceContaining("actor Payments" + suffix
						+ ": Unknown actor kind ROBOT: expected PERSON or SYSTEM");
	}

	/**
	 * #648 (AC): a user stakeholder's, a non-user stakeholder's and a report's keys are exported,
	 * match the schema and come back on import; a file without them imports and gets new ones.
	 */
	@Test
	@Transactional
	void stakeholderAndReportKeysRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		com.rreganjr.requel.project.command.EditReportGeneratorCommand report = projectCommandFactory
				.newEditReportGeneratorCommand();
		report.setEditedBy(projectUser);
		report.setProjectOrDomain(originalProject);
		report.setName("Summary " + UUID.randomUUID());
		report.setText("<xsl:stylesheet version=\"1.0\" xmlns:xsl=\"http://www.w3.org/1999/XSL/Transform\"/>");
		// the command leaves the open transaction's copy of the project's reports as it was
		com.rreganjr.requel.project.ReportGenerator summary = commandHandler.execute(report).getReportGenerator();
		entityManager.find(com.rreganjr.requel.project.impl.ProjectImpl.class, originalProject.getId())
				.getReportGenerators().add(entityManager.find(
						com.rreganjr.requel.project.impl.ReportGeneratorImpl.class, summary.getId()));
		entityManager.flush();
		Set<String> stakeholderKeys = keysOf(originalProject.getStakeholders());
		Set<String> reportKeys = keysOf(originalProject.getReportGenerators());
		assertThat(stakeholderKeys).hasSizeGreaterThanOrEqualTo(2).allMatch(k -> k.startsWith("SH-"));
		assertThat(reportKeys).isNotEmpty().allMatch(k -> k.startsWith("RP-"));

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").containsPattern("<(\\w+:)?user-stakeholder [^>]*key=\"SH-")
				.containsPattern("<(\\w+:)?nonuser-stakeholder [^>]*key=\"SH-")
				.containsPattern("<(\\w+:)?report [^>]*key=\"RP-");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Keys " + Instant.now().toEpochMilli());
		entityManager.flush();
		assertThat(keysOf(reimported.getStakeholders())).containsAll(stakeholderKeys);
		assertThat(keysOf(reimported.getReportGenerators())).containsAll(reportKeys);

		byte[] older = xml.replaceAll(" key=\"(SH|RP)-[0-9A-Z]{6}\"", "").getBytes(StandardCharsets.UTF_8);
		assertXmlMatchesProjectSchema(older);
		Project fromOlder = importProject(older, projectUser,
				originalProject.getName() + " Older " + Instant.now().toEpochMilli());
		entityManager.flush();
		assertThat(keysOf(fromOlder.getStakeholders())).hasSameSizeAs(fromOlder.getStakeholders())
				.allMatch(k -> k.startsWith("SH-")).doesNotContainAnyElementsOf(stakeholderKeys);
		assertThat(keysOf(fromOlder.getReportGenerators())).hasSameSizeAs(fromOlder.getReportGenerators())
				.allMatch(k -> k.startsWith("RP-")).doesNotContainAnyElementsOf(reportKeys);
	}

	private static Set<String> keysOf(java.util.Collection<? extends com.rreganjr.requel.project.Keyed> entities) {
		return entities.stream().map(com.rreganjr.requel.project.Keyed::getEntityKey)
				.collect(java.util.stream.Collectors.toSet());
	}

	private void setKind(Actor actor, com.rreganjr.requel.project.ActorKind kind, User user) throws Exception {
		com.rreganjr.requel.project.command.EditActorCommand command = projectCommandFactory
				.newEditActorCommand();
		command.setEditedBy(user);
		command.setActor(actor);
		command.setKind(kind);
		commandHandler.execute(command);
	}

	/**
	 * Issue #583 (AC): an actor-to-container relationship citing two use cases round-trips, with
	 * its key, technology, description and annotations; so does an element-to-element one.
	 */
	@Test
	@Transactional
	void relationshipsRoundTripWithTheirUseCases() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String suffix = " " + UUID.randomUUID();
		Actor customer = createActor(originalProject, "Customer" + suffix, "Buys things.", projectUser);
		com.rreganjr.requel.project.SolutionElement shop = solutionElement(originalProject, projectUser,
				"Shop", com.rreganjr.requel.project.SolutionElementKind.SYSTEM, null, null, null);
		com.rreganjr.requel.project.SolutionElement web = solutionElement(originalProject, projectUser,
				"Web App", com.rreganjr.requel.project.SolutionElementKind.CONTAINER, shop, "Angular", null);
		com.rreganjr.requel.project.SolutionElement api = solutionElement(originalProject, projectUser,
				"API", com.rreganjr.requel.project.SolutionElementKind.CONTAINER, shop, "Spring Boot", null);
		UseCase browse = createUseCase(originalProject, "Customer" + suffix,
				List.of(newScenarioStepCommand(originalProject, projectUser, "Browse step" + suffix,
						"The customer browses.", ScenarioType.Primary)),
				"Browse" + suffix, "Browse the catalog.", projectUser);
		UseCase buy = createUseCase(originalProject, "Customer" + suffix,
				List.of(newScenarioStepCommand(originalProject, projectUser, "Buy step" + suffix,
						"The customer buys.", ScenarioType.Primary)),
				"Buy" + suffix, "Buy an item.", projectUser);
		com.rreganjr.requel.project.ModelRelationship uses = relationship(originalProject, projectUser,
				customer, web, "Shops using", "HTTPS", List.of(browse, buy));
		relationship(originalProject, projectUser, web, api, "Calls", "JSON/HTTPS", List.of());
		addNote(originalProject, uses, projectUser, "Mostly mobile.");
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").containsPattern(
				"<(\\w+:)?relationships>\\s*<(\\w+:)?relationship [^>]*from=\"ACT_");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Relationships " + Instant.now().toEpochMilli());
		entityManager.flush();

		java.util.Map<String, com.rreganjr.requel.project.ModelRelationship> byName = new java.util.HashMap<>();
		reimported.getModelRelationships().forEach(r -> byName.put(r.getName(), r));
		assertThat(byName).containsOnlyKeys("Customer" + suffix + " \u2192 Web App", "Web App \u2192 API");
		com.rreganjr.requel.project.ModelRelationship back = byName.get("Customer" + suffix + " \u2192 Web App");
		assertThat(back.getFrom()).isInstanceOf(Actor.class);
		assertThat(back.getTo()).isInstanceOf(com.rreganjr.requel.project.SolutionElement.class);
		assertThat(back.getTechnology()).isEqualTo("HTTPS");
		assertThat(back.getText()).isEqualTo("Shops using");
		assertThat(back.getEntityKey()).isEqualTo(uses.getEntityKey()).startsWith("RL-");
		assertThat(back.getUseCases()).extracting(UseCase::getName)
				.containsExactlyInAnyOrder("Browse" + suffix, "Buy" + suffix);
		assertThat(back.getAnnotations()).extracting(Annotation::getText).containsExactly("Mostly mobile.");
		assertThat(byName.get("Web App \u2192 API").getUseCases()).isEmpty();
	}

	/**
	 * #688: an item of every type a glossary term can be linked to is still linked after an import, on
	 * the item and on the term. A use case, a scenario, a step and a stakeholder used to lose it.
	 */
	@Test
	@Transactional
	void glossaryTermLinksRoundTripForEveryType() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		String suffix = " " + UUID.randomUUID();
		Actor customer = createActor(originalProject, "Customer" + suffix, "Buys things.", projectUser);
		com.rreganjr.requel.project.SolutionElement shop = solutionElement(originalProject, projectUser,
				"Shop", com.rreganjr.requel.project.SolutionElementKind.SYSTEM, null, null, null);
		relationship(originalProject, projectUser, customer, shop, "Shops using", "HTTPS", List.of());
		String termName = "Every type" + suffix;
		createGlossaryTerm(originalProject, termName, "A term every item mentions.", projectUser);
		Project original = linkTermToEveryItem(termName, originalProject.getName(), projectUser);
		GlossaryTerm term = findTermByName(original, termName);
		Set<String> linkable = java.util.Arrays.stream(GlossaryTermImpl.class.getMethod("getReferers")
				.getAnnotationsByType(org.hibernate.annotations.AnyDiscriminatorValue.class))
				.map(org.hibernate.annotations.AnyDiscriminatorValue::discriminator)
				// not a ProjectOrDomainEntity, so it can't be linked
				.filter(type -> !type.equals(Project.class.getName())).collect(Collectors.toSet());
		assertThat(((GlossaryTermImpl) term).getReferers().stream()
				.map(item -> item.getProjectOrDomainEntityInterface().getName()).collect(Collectors.toSet()))
				.as("the types this test links").isEqualTo(linkable);
		Set<String> linked = referersOf(term);
		assertThat(itemsLinkedTo(original, term)).isEqualTo(linked);

		byte[] exportedBytes = exportProject(original);
		assertXmlMatchesProjectSchema(exportedBytes);
		String reName = original.getName() + " Links " + Instant.now().toEpochMilli();
		importProject(exportedBytes, projectUser, reName);
		// A hand edit: links to a term the file doesn't have.
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		String unlinked = xml.replaceAll("(<(\\w+:)?glossaryTermRef>)[^<]+<", "$1TRM_none<");
		assertThat(unlinked).isNotEqualTo(xml);
		String unlinkedName = original.getName() + " Unlinked " + Instant.now().toEpochMilli();
		importProject(unlinked.getBytes(StandardCharsets.UTF_8), projectUser, unlinkedName);
		entityManager.flush();
		entityManager.clear();

		Project reimported = projectRepository.findProjectByName(reName);
		GlossaryTerm importedTerm = findTermByName(reimported, termName);
		assertThat(referersOf(importedTerm)).as("the term's side").containsExactlyInAnyOrderElementsOf(linked);
		assertThat(itemsLinkedTo(reimported, importedTerm)).as("the items' side")
				.containsExactlyInAnyOrderElementsOf(linked);

		Project withoutLinks = projectRepository.findProjectByName(unlinkedName);
		GlossaryTerm unlinkedTerm = findTermByName(withoutLinks, termName);
		assertThat(referersOf(unlinkedTerm)).isEmpty();
		assertThat(itemsLinkedTo(withoutLinks, unlinkedTerm)).isEmpty();
		assertThat(withoutLinks.getUseCases()).as("its items still import").hasSameSizeAs(original.getUseCases());
	}

	private static Set<String> referersOf(GlossaryTerm term) {
		return ((GlossaryTermImpl) term).getReferers().stream().map(ProjectOrDomainEntity::getDescription)
				.collect(Collectors.toSet());
	}

	/** The project's items that have the term among their own. */
	private static Set<String> itemsLinkedTo(Project project, GlossaryTerm term) {
		return itemsOf(project).filter(item -> item.getGlossaryTerms().contains(term))
				.map(ProjectOrDomainEntity::getDescription).collect(Collectors.toSet());
	}

	/** Every item a glossary term can be linked to, steps too. */
	private static java.util.stream.Stream<ProjectOrDomainEntity> itemsOf(Project project) {
		return java.util.stream.Stream.<java.util.Collection<? extends ProjectOrDomainEntity>>of(
				project.getActors(), project.getGoals(), project.getStories(), project.getUseCases(),
				project.getScenarios(), project.getStakeholders(), project.getSolutionElements(),
				project.getModelRelationships(),
				project.getScenarios().stream().flatMap(scenario -> scenario.getSteps().stream()).toList())
				.flatMap(java.util.Collection::stream);
	}

	/** #645: a name is only unique in one place, so an import keeps both, and the arrows to each. */
	@Test
	@Transactional
	void elementsOfOneNameInDifferentPlacesRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Actor customer = createActor(originalProject, "Customer " + UUID.randomUUID(), "Buys things.", projectUser);
		for (String system : List.of("Shop", "Back Office")) {
			com.rreganjr.requel.project.SolutionElement parent = solutionElement(originalProject, projectUser,
					system, com.rreganjr.requel.project.SolutionElementKind.SYSTEM, null, null, null);
			relationship(originalProject, projectUser, customer, solutionElement(originalProject, projectUser,
					"API", com.rreganjr.requel.project.SolutionElementKind.CONTAINER, parent, null, null),
					"Calls the one in " + system, null, List.of());
		}
		String termName = "Same name " + UUID.randomUUID();
		createGlossaryTerm(originalProject, termName, "A term every item mentions.", projectUser);
		Project original = linkTermToEveryItem(termName, originalProject.getName(), projectUser);

		byte[] exported = exportProject(original);
		// #653: an export from before items had keys
		byte[] withoutKeys = new String(exported, StandardCharsets.UTF_8).replaceAll(" key=\"[^\"]+\"", "")
				.getBytes(StandardCharsets.UTF_8);
		assertThat(withoutKeys.length).isLessThan(exported.length);
		for (byte[] file : List.of(exported, withoutKeys)) {
			Project imported = importProject(file, projectUser,
					original.getName() + " Same Name " + UUID.randomUUID());
			entityManager.flush();
			entityManager.clear();
			Project reimported = projectRepository.findProjectByName(imported.getName());

			assertThat(reimported.getSolutionElements())
					.extracting(e -> e.getName() + (e.getParent() == null ? "" : " in " + e.getParent().getName()))
					.containsExactlyInAnyOrder("Shop", "Back Office", "API in Shop", "API in Back Office");
			assertThat(reimported.getModelRelationships())
					.extracting(r -> r.getText() + ": "
							+ ((com.rreganjr.requel.project.SolutionElement) r.getTo()).getParent().getName())
					.containsExactlyInAnyOrder("Calls the one in Shop: Shop",
							"Calls the one in Back Office: Back Office");
			assertThat(findTermByName(reimported, termName).getReferers()).as("#653: the term keeps both")
					.extracting(ProjectOrDomainEntity::getId)
					.containsExactlyInAnyOrderElementsOf(itemsOf(reimported).map(ProjectOrDomainEntity::getId)
							.toList());
		}
	}

	/** Issue #583: a file whose relationship joins two actors is refused, saying why. */
	@Test
	@Transactional
	void aRelationshipThatBreaksAnEndRuleIsRefused() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Actor clerk = createActor(originalProject, "Clerk " + UUID.randomUUID(), "Works the till.", projectUser);
		entityManager.flush();
		String xml = new String(exportProject(originalProject), StandardCharsets.UTF_8);
		java.util.regex.Matcher actorIds = java.util.regex.Pattern.compile("<(\\w+:)?actor [^>]*id=\"(ACT_\\d+)\"")
				.matcher(xml);
		List<String> ids = new java.util.ArrayList<>();
		String p = "";
		while (actorIds.find()) {
			ids.add(actorIds.group(2));
			p = actorIds.group(1) == null ? "" : actorIds.group(1);
		}
		assertThat(ids).hasSizeGreaterThanOrEqualTo(2);
		java.util.regex.Matcher organization = java.util.regex.Pattern
				.compile("<(\\w+:)?organization[ >]").matcher(xml);
		assertThat(organization.find()).isTrue();
		String broken = xml.substring(0, organization.start()) + "<" + p + "relationships><" + p
				+ "relationship id=\"REL_1\" from=\"" + ids.get(0) + "\" to=\"" + ids.get(1)
				+ "\" revision=\"1\"/></" + p + "relationships>" + xml.substring(organization.start());

		assertThatThrownBy(() -> importProject(broken.getBytes(StandardCharsets.UTF_8), projectUser,
				originalProject.getName() + " Broken " + Instant.now().toEpochMilli()))
				.hasStackTraceContaining("A relationship can't join two actors");
		assertThat(clerk.getId()).isNotNull();
	}

	private com.rreganjr.requel.project.ModelRelationship relationship(Project project, User editor,
			com.rreganjr.requel.project.ProjectOrDomainEntity from,
			com.rreganjr.requel.project.ProjectOrDomainEntity to, String text, String technology,
			List<UseCase> useCases) throws Exception {
		com.rreganjr.requel.project.command.EditModelRelationshipCommand command = projectCommandFactory
				.newEditModelRelationshipCommand();
		command.setEditedBy(editor);
		command.setProjectOrDomain(project);
		command.setFrom(from);
		command.setTo(to);
		command.setText(text);
		command.setTechnology(technology);
		command.setUseCases(useCases);
		return commandHandler.execute(command).getModelRelationship();
	}

	/** Issue #582: a file whose solution tree breaks the level rules is refused, saying which. */
	@Test
	@Transactional
	void aSolutionTreeThatBreaksTheRulesIsRefused() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		entityManager.flush();
		String xml = new String(exportProject(originalProject), StandardCharsets.UTF_8);
		java.util.regex.Matcher organization = java.util.regex.Pattern
				.compile("<(\\w+:)?organization[ >]").matcher(xml);
		assertThat(organization.find()).as("the project's organization element").isTrue();
		String p = organization.group(1) == null ? "" : organization.group(1);
		String broken = xml.substring(0, organization.start()) + "<" + p + "solutionElements><" + p
				+ "solutionElement id=\"SEL_1\" kind=\"CONTAINER\" revision=\"1\"><" + p
				+ "name>Loose</" + p + "name></" + p + "solutionElement></" + p + "solutionElements>"
				+ xml.substring(organization.start());

		assertThatThrownBy(() -> importProject(broken.getBytes(StandardCharsets.UTF_8), projectUser,
				originalProject.getName() + " Broken " + Instant.now().toEpochMilli()))
				.hasStackTraceContaining("A CONTAINER must sit in a SYSTEM; Loose has no parent.");
	}

	private com.rreganjr.requel.project.SolutionElement solutionElement(Project project, User editor,
			String name, com.rreganjr.requel.project.SolutionElementKind kind,
			com.rreganjr.requel.project.SolutionElement parent, String technology, Boolean external)
			throws Exception {
		com.rreganjr.requel.project.command.EditSolutionElementCommand command = projectCommandFactory
				.newEditSolutionElementCommand();
		command.setEditedBy(editor);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText(name + " text.");
		command.setKind(kind);
		command.setParent(parent);
		command.setTechnology(technology);
		command.setExternal(external);
		return commandHandler.execute(command).getSolutionElement();
	}

	/**
	 * Issue #320: ignored findings and the IgnorePosition marker round-trip, with each key
	 * rebuilt for the entity's new id and pointing at the imported issue.
	 */
	@Test
	@Transactional
	void ignoredFindingsRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = Long.toString(System.nanoTime());

		com.rreganjr.requel.annotation.command.EditLexicalIssueCommand lexical =
				annotationCommandFactory.newEditLexicalIssueCommand();
		lexical.setEditedBy(projectUser);
		lexical.setGroupingObject(originalProject);
		lexical.setAnnotatable(goal);
		lexical.setWord("zorblat" + ts);
		lexical.setAnnotatableEntityPropertyName("Name");
		lexical.setText("The word zorblat" + ts + " is not recognized.");
		lexical.setMustBeResolved(true);
		com.rreganjr.requel.annotation.Issue issue = commandHandler.execute(lexical).getIssue();
		com.rreganjr.requel.annotation.command.EditIgnorePositionCommand ignorePosition =
				annotationCommandFactory.newEditIgnorePositionCommand();
		ignorePosition.setEditedBy(projectUser);
		ignorePosition.setIssue(issue);
		ignorePosition.setText("Ignore this word.");
		com.rreganjr.requel.annotation.Position ignore = commandHandler.execute(ignorePosition)
				.getPosition();
		com.rreganjr.requel.annotation.command.ResolveIssueCommand resolve =
				annotationCommandFactory.newResolveIssueCommand(ignore);
		resolve.setEditedBy(projectUser);
		resolve.setIssue(issue);
		resolve.setPosition(ignore);
		commandHandler.execute(resolve);
		String suffix = "unknown-word:Name:zorblat" + ts;
		ignoredFindingStore.record(new com.rreganjr.requel.project.IgnoredFindingStore.Spec(
				originalProject.getId(), "Goal", goal.getId(), "legacy-lexical", "unknown-word",
				"Name", suffix, "zorblat" + ts, issue.getId()), projectUser);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").contains("<ignorePosition ").contains("<ignoredFinding ");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " Ignores " + Instant.now().toEpochMilli();
		Project reimported = importProject(exportedBytes, projectUser, reName);
		entityManager.flush();

		Goal importedGoal = reimported.getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow(() -> new AssertionError("goal " + goal.getName() + " not imported"));
		List<com.rreganjr.requel.project.IgnoredFinding> ignored = ignoredFindingStore
				.list(reimported.getId());
		assertThat(ignored).as("ignored findings on the reimported project").hasSize(1);
		com.rreganjr.requel.project.IgnoredFinding row = ignored.get(0);
		assertThat(row.getIdempotencyKey())
				.isEqualTo("legacy-lexical:Goal:" + importedGoal.getId() + ":" + suffix);
		com.rreganjr.requel.annotation.Issue importedIssue = importedGoal.getAnnotations().stream()
				.map(org.hibernate.Hibernate::unproxy)
				.filter(com.rreganjr.requel.annotation.Issue.class::isInstance)
				.map(com.rreganjr.requel.annotation.Issue.class::cast)
				.filter(candidate -> candidate.getText().startsWith("The word zorblat" + ts))
				.findFirst().orElseThrow();
		assertThat(row.getAnnotationId()).isEqualTo(importedIssue.getId());
		assertThat(org.hibernate.Hibernate.unproxy(importedIssue.getResolvedByPosition()))
				.isInstanceOf(com.rreganjr.requel.annotation.impl.IgnorePosition.class);
		// The original keeps its own.
		assertThat(ignoredFindingStore.list(originalProject.getId())).hasSize(1);
	}

	/**
	 * Issue #272: sources and their links travel with the project. The external id keeps its
	 * case, the hashes and the fingerprint are kept, and the links point at the imported entities.
	 */
	@Test
	@Transactional
	void externalSourcesAndTheirLinksRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String key = "CON-" + System.nanoTime();
		var source = provenanceStore.recordSource(new com.rreganjr.requel.project.ProvenanceStore
				.SourceSpec(originalProject.getId(), "jira", key,
						com.rreganjr.requel.project.SourceLocatorType.URL,
						"https://tracker.example.com/browse/" + key, "The ticket", "v7"),
				projectUser).source();
		String fingerprint = com.rreganjr.requel.project.TargetFingerprint.of(goal);
		var originalLink = provenanceStore.link(new com.rreganjr.requel.project.ProvenanceStore
				.LinkSpec(source, com.rreganjr.requel.project.SourceLinkRelation.DERIVED_FROM, "Goal",
						goal.getId(), "AC-1", "fragmenthash", "v7", fingerprint), projectUser);
		java.util.Date ingested = java.util.Date.from(Instant.parse("2026-01-02T03:04:05Z"));
		provenanceStore.restoreIngestedAt(originalLink.getId(), ingested);
		provenanceStore.restoreLastIngestedAt(source.getId(), ingested);
		var guide = provenanceStore.recordSource(new com.rreganjr.requel.project.ProvenanceStore
				.SourceSpec(originalProject.getId(), "doc", "docs/guide.pdf",
						com.rreganjr.requel.project.SourceLocatorType.PATH, "docs/guide.pdf", null,
						null), projectUser).source();
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).as("exported XML").contains("<externalSource ").contains("<sourceLink ");
		assertXmlMatchesProjectSchema(exportedBytes);

		String reName = originalProject.getName() + " Sources " + Instant.now().toEpochMilli();
		Project reimported = importProject(exportedBytes, projectUser, reName);
		entityManager.flush();

		Goal importedGoal = reimported.getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow(() -> new AssertionError("goal " + goal.getName() + " not imported"));
		var sources = provenanceStore.listSources(reimported.getId());
		assertThat(sources).extracting(com.rreganjr.requel.project.ExternalSource::getExternalId)
				.containsExactlyInAnyOrder(key, "docs/guide.pdf");
		var imported = provenanceStore.findSource(reimported.getId(), "jira", key).orElseThrow();
		assertThat(imported.getLocator()).isEqualTo("https://tracker.example.com/browse/" + key);
		assertThat(imported.getContentHash()).isEqualTo("v7");
		assertThat(imported.getTitle()).isEqualTo("The ticket");
		var links = provenanceStore.linksForSource(imported.getId());
		assertThat(links).hasSize(1);
		var link = links.get(0);
		assertThat(link.getTargetId()).isEqualTo(importedGoal.getId());
		assertThat(link.getFragment()).isEqualTo("AC-1");
		assertThat(link.getFragmentHash()).isEqualTo("fragmenthash");
		assertThat(link.getSourceHashSeen()).isEqualTo("v7");
		assertThat(link.getEntityFingerprint()).isEqualTo(fingerprint)
				.isEqualTo(com.rreganjr.requel.project.TargetFingerprint.of(importedGoal));
		assertThat(link.getIngestedAt()).as("ingest time kept").isEqualTo(ingested);
		assertThat(imported.getLastIngestedAt()).as("source ingest time kept").isEqualTo(ingested);
		assertThat(provenanceStore.findSource(reimported.getId(), "doc", "docs/guide.pdf")
				.orElseThrow().getLocatorType())
				.isEqualTo(com.rreganjr.requel.project.SourceLocatorType.PATH);
		assertThat(guide.getId()).isNotNull();
		// The original keeps its own.
		assertThat(provenanceStore.listSources(originalProject.getId())).hasSize(2);
	}

	/**
	 * Issue #273: a reference's kind and note, a citation (which import used to turn into a
	 * DERIVED_FROM link) and a defers-to edge travel with the project. A link with an unknown
	 * relation, or an edge naming a source that is not in the file, is skipped rather than failing
	 * the import.
	 */
	@Test
	@Transactional
	void referencesCitationsAndPrecedenceRoundTrip() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		Project originalProject = createSampleProject(projectUser);
		Goal goal = originalProject.getGoals().iterator().next();
		String ts = String.valueOf(System.nanoTime());
		var guide = provenanceStore.recordSource(new com.rreganjr.requel.project.ProvenanceStore
				.SourceSpec(originalProject.getId(), "doc", "guide-" + ts, null, null, "The guide",
						null, "guide", "Operator procedures"), projectUser).source();
		var runbook = provenanceStore.recordSource(new com.rreganjr.requel.project.ProvenanceStore
				.SourceSpec(originalProject.getId(), "doc", "RUNBOOK-" + ts, null, null, null, null,
						"runbook", null), projectUser).source();
		provenanceStore.addAuthority(guide, runbook, "operational detail", projectUser);
		provenanceStore.link(new com.rreganjr.requel.project.ProvenanceStore.LinkSpec(runbook,
				com.rreganjr.requel.project.SourceLinkRelation.CITES, "Goal", goal.getId(), "§4",
				null, null, null), projectUser);
		// #509: a source with both links and a defers-to edge, which exported out of schema order.
		provenanceStore.link(new com.rreganjr.requel.project.ProvenanceStore.LinkSpec(guide,
				com.rreganjr.requel.project.SourceLinkRelation.CITES, "Goal", goal.getId(), "§2",
				null, null, null), projectUser);
		entityManager.flush();

		byte[] exportedBytes = exportProject(originalProject);
		String xml = new String(exportedBytes, StandardCharsets.UTF_8);
		assertThat(xml).contains("relation=\"CITES\"").contains("<defersTo ")
				.contains("note=\"Operator procedures\"");
		assertXmlMatchesProjectSchema(exportedBytes);

		Project reimported = importProject(exportedBytes, projectUser,
				originalProject.getName() + " Refs " + Instant.now().toEpochMilli());
		entityManager.flush();
		Goal importedGoal = reimported.getGoals().stream()
				.filter(candidate -> candidate.getName().equals(goal.getName())).findFirst()
				.orElseThrow();
		var importedGuide = provenanceStore.findSource(reimported.getId(), "doc", "guide-" + ts)
				.orElseThrow();
		assertThat(importedGuide.getKind()).isEqualTo("guide");
		assertThat(importedGuide.getNote()).isEqualTo("Operator procedures");
		assertThat(provenanceStore.linksForSource(importedGuide.getId()))
				.as("the deferring source's own citation survives import").hasSize(1);
		var importedRunbook = provenanceStore.findSource(reimported.getId(), "doc", "RUNBOOK-" + ts)
				.orElseThrow();
		var links = provenanceStore.linksForSource(importedRunbook.getId());
		assertThat(links).hasSize(1);
		assertThat(links.get(0).getRelation()).as("the relation survives import")
				.isEqualTo(com.rreganjr.requel.project.SourceLinkRelation.CITES);
		assertThat(links.get(0).getTargetId()).isEqualTo(importedGoal.getId());
		assertThat(links.get(0).getFragment()).isEqualTo("§4");
		var edges = provenanceStore.authorityEdges(reimported.getId());
		assertThat(edges).hasSize(1);
		assertThat(edges.get(0).getSubordinate().getId()).isEqualTo(importedGuide.getId());
		assertThat(edges.get(0).getSuperior().getId()).isEqualTo(importedRunbook.getId());
		assertThat(edges.get(0).getNote()).isEqualTo("operational detail");

		// A hand-edited file: an unknown relation and an edge to a source that is not there.
		String tampered = xml.replace("relation=\"CITES\"", "relation=\"SUPERSEDES\"")
				.replaceAll("(<(?:\\w+:)?defersTo\\b[^>]*externalId=\")RUNBOOK-" + ts,
						"$1MISSING-" + ts);
		assertThat(tampered).contains("SUPERSEDES").contains("MISSING-" + ts);
		Project skipped = importProject(tampered.getBytes(StandardCharsets.UTF_8), projectUser,
				originalProject.getName() + " Tampered " + Instant.now().toEpochMilli());
		entityManager.flush();
		var skippedRunbook = provenanceStore.findSource(skipped.getId(), "doc", "RUNBOOK-" + ts)
				.orElseThrow();
		assertThat(provenanceStore.linksForSource(skippedRunbook.getId()))
				.as("the unknown relation is skipped").isEmpty();
		assertThat(provenanceStore.authorityEdges(skipped.getId()))
				.as("the edge to a missing source is skipped").isEmpty();
		assertThat(provenanceStore.findSource(skipped.getId(), "doc", "guide-" + ts)).isPresent();
	}

	private com.rreganjr.requel.annotation.Issue addIssue(Project project, Goal goal, User editor,
			String text) throws Exception {
		com.rreganjr.requel.annotation.command.EditIssueCommand command =
				annotationCommandFactory.newEditIssueCommand();
		command.setEditedBy(editor);
		command.setGroupingObject(project);
		command.setAnnotatable(goal);
		command.setText(text);
		command.setMustBeResolved(true);
		return commandHandler.execute(command).getIssue();
	}

	private void resolveWith(com.rreganjr.requel.annotation.Issue issue, User editor,
			String positionText) throws Exception {
		com.rreganjr.requel.annotation.command.EditPositionCommand position =
				annotationCommandFactory.newEditPositionCommand();
		position.setEditedBy(editor);
		position.setIssue(issue);
		position.setText(positionText);
		com.rreganjr.requel.annotation.Position created = commandHandler.execute(position)
				.getPosition();
		com.rreganjr.requel.annotation.command.ResolveIssueCommand resolve =
				annotationCommandFactory.newResolveIssueCommand(created);
		resolve.setEditedBy(editor);
		resolve.setIssue(issue);
		resolve.setPosition(created);
		commandHandler.execute(resolve);
	}

	private static com.rreganjr.requel.annotation.Issue issueWithText(
			List<com.rreganjr.requel.annotation.Issue> issues, String text) {
		return issues.stream().filter(issue -> text.equals(issue.getText())).findFirst()
				.orElseThrow(() -> new AssertionError("no imported issue '" + text + "'; got "
						+ issues.stream().map(Annotation::getText).collect(Collectors.toList())));
	}

	private void assignImportedTagForTest(User user, Project projectScope, Goal goal,
			String category, String value) throws Exception {
		com.rreganjr.requel.tagging.command.EditTagCommand edit = tagCommandFactory.newEditTagCommand();
		edit.setEditedBy(user);
		edit.setProjectScope(projectScope);
		edit.setCategory(category);
		edit.setValue(value);
		edit.execute();

		com.rreganjr.requel.tagging.command.AssignTagCommand assign = tagCommandFactory.newAssignTagCommand();
		assign.setEditedBy(user);
		assign.setProjectScope(projectScope);
		assign.setTag(edit.getTag());
		assign.setTaggable((com.rreganjr.requel.tagging.Taggable) goal);
		assign.execute();
	}

	@Test
	@Transactional
	void importingSampleXmlPreservesCanonicalGlossaryTerms() throws Exception {
		initializeBaselineData();
		User projectUser = ensureProjectUserExists();
		// The canonical sample lives at <repo-root>/doc/samples/Requel.xml.
		// Reading it via a relative filesystem path doesn't work under surefire
		// (CWD is the module root, not the repo root). The repo-root copy is
		// copied onto the test classpath at doc/samples/Requel.xml by a
		// <testResource> block in this module's pom.xml.
		byte[] sampleXml;
		try (InputStream sampleStream = getClass().getClassLoader()
				.getResourceAsStream("doc/samples/Requel.xml")) {
			if (sampleStream == null) {
				throw new IllegalStateException(
						"doc/samples/Requel.xml not found on test classpath. "
								+ "Check the <testResource> block in modules/requel-app/pom.xml.");
			}
			sampleXml = sampleStream.readAllBytes();
		}
		String importedProjectName = "Sample Import " + UUID.randomUUID();
		Project imported = importProject(sampleXml, projectUser, importedProjectName);

		GlossaryTerm alias = imported.getGlossaryTerms().stream()
				.filter(term -> "Interested Party".equals(term.getName()))
				.findFirst()
				.orElseThrow(() -> new AssertionError("Alias glossary term not imported"));
		GlossaryTerm canonical = imported.getGlossaryTerms().stream()
				.filter(term -> "Stakeholder".equals(term.getName()))
				.findFirst()
				.orElseThrow(() -> new AssertionError("Canonical glossary term not imported"));

		assertThat(alias.getCanonicalTerm())
				.as("Alias term canonical reference")
				.isNotNull()
				.isEqualTo(canonical);
		assertThat(canonical.getAlternateTerms())
				.as("Canonical term alternates include alias")
				.contains(alias);
	}

	private User ensureProjectUserExists() throws NoSuchUserException {
		try {
			return userRepository.findUserByUsername("project");
		} catch (NoSuchUserException missing) {
			createProjectUser();
			return userRepository.findUserByUsername("project");
		}
	}

	private void createProjectUser() {
		try {
			EditUserCommand command = userCommandFactory.newEditUserCommand();
			command.setUsername("project");
			command.setPassword("project");
			command.setRepassword("project");
			command.setName("Builtin Project User");
			command.setEmailAddress("project@requel.invalid");
			command.setOrganizationName("Requel");
			command.addUserRoleName(ProjectUserRole.getRoleName(ProjectUserRole.class));
			command.addUserRolePermissionName(ProjectUserRole.getRoleName(ProjectUserRole.class),
					ProjectUserRole.createProjects.getName());
			commandHandler.execute(command);
		} catch (Exception e) {
			throw new RuntimeException("Failed to initialize project user for streaming round-trip test", e);
		}
	}

	/**
	 * Establishes baseline users/roles/permissions before the round-trip
	 * exercises. As of the move to Spring Boot's {@code DatabaseInitializationRunner}
	 * (an {@code @EventListener(ApplicationReadyEvent.class)} that iterates
	 * every {@code SystemInitializer} bean), every initializer already runs
	 * during application context startup — long before any test method
	 * executes. The previous body of this method re-ran each initializer and
	 * also explicitly granted the project role to admin/assistant/project,
	 * which collided with the application-startup state and produced
	 * "detached entity passed to persist: JpaUserRolePermission" errors when
	 * the test's {@code @Transactional} context tried to re-persist permission
	 * entities that were already managed in a different persistence context.
	 *
	 * <p>Keeping the method (rather than deleting the call sites) makes the
	 * intent explicit at the call site and gives us a single place to add
	 * additional baseline state if the test fixture needs it later.
	 */
	private void initializeBaselineData() {
		// DatabaseInitializationRunner has already established the baseline.
	}

	private Project createSampleProject(User creator) throws Exception {
		String uniqueifier = UUID.randomUUID().toString();
		String projectName = SAMPLE_PROJECT_NAME_PREFIX + uniqueifier;
		String organizationName = "Org " + uniqueifier;

		String goalName = "Goal " + uniqueifier;
		String actorName = "Actor " + uniqueifier;
		String storyName = "Story " + uniqueifier;
		String useCaseName = "Use Case " + uniqueifier;
		String standaloneScenarioName = "Standalone Scenario " + uniqueifier;
		String standaloneScenarioStepName = "Standalone Scenario Step " + uniqueifier;
		String standaloneScenarioStepText = "The standalone scenario step executes unique flow " + uniqueifier + ".";
		String stepNameOne = "Authenticate User " + uniqueifier;
		String stepNameTwo = "Persist Project " + uniqueifier;
		String nonUserStakeholderName = "Regulatory Board " + uniqueifier;

		EditProjectCommand projectCommand = projectCommandFactory.newEditProjectCommand();
		projectCommand.setAnalysisEnabled(false);
		projectCommand.setEditedBy(creator);
		projectCommand.setName(projectName);
		projectCommand.setText("Sample project created for XML regression testing.");
		projectCommand.setOrganizationName(organizationName);
		projectCommand = commandHandler.execute(projectCommand);

		Project project = projectCommand.getProject();

		createGoal(project, goalName, "Ensure requirements are captured accurately.", creator);
		createActor(project, actorName, "Represents a primary system user.", creator);
		createStory(project, storyName, "As a user I want to manage requirements.", actorName, creator);

		List<EditScenarioStepCommand> stepCommands = List.of(
				newScenarioStepCommand(project, creator, stepNameOne,
						"The system validates user credentials.", ScenarioType.Primary),
				newScenarioStepCommand(project, creator, stepNameTwo,
						"The system saves the new project details.", ScenarioType.Primary));

	createUseCase(project, actorName, stepCommands,
			useCaseName, "Facilitates project creation.", creator);

	createStandaloneScenario(project, creator, standaloneScenarioName,
			standaloneScenarioStepName, standaloneScenarioStepText,
			"Standalone scenario outside any use case.", ScenarioType.Primary);

		createUserStakeholder(project, creator, "assistant" + uniqueifier);
		createNonUserStakeholder(project, nonUserStakeholderName,
				"Ensures system compliance with regulations.", creator);

		Project refreshed = projectRepository.findProjectByName(projectName);

		Goal goal = findGoalByName(refreshed, goalName);
		addNote(refreshed, goal, creator, "Goal note");

		Actor actor = findActorByName(refreshed, actorName);
		addNote(refreshed, actor, creator, "Actor note");

		Story story = findStoryByName(refreshed, storyName);
		addNote(refreshed, story, creator, "Story note");

		UseCase useCase = findUseCaseByName(refreshed, useCaseName);
		addNote(refreshed, useCase, creator, "Use case note");

		Scenario scenario = findScenarioByName(refreshed, useCaseName);
		addNote(refreshed, scenario, creator, "Scenario note");
		for (Step step : scenario.getSteps()) {
			addNote(refreshed, (Annotatable) step, creator, "Scenario step note: " + step.getName());
		}

		Scenario standaloneScenario = findScenarioByName(refreshed, standaloneScenarioName);
		addNote(refreshed, standaloneScenario, creator, "Standalone scenario note");
		for (Step step : standaloneScenario.getSteps()) {
			addNote(refreshed, (Annotatable) step, creator, "Standalone scenario step note: " + step.getName());
		}

		annotateCreatorStakeholder(refreshed, creator);

		UserStakeholder assistantStakeholder = findUserStakeholderByUsername(refreshed, "assistant");
		if (assistantStakeholder != null) {
			addNote(refreshed, assistantStakeholder, creator, "Assistant stakeholder note");
		}

		NonUserStakeholder regulator = findNonUserStakeholderByName(refreshed, nonUserStakeholderName);
		addNote(refreshed, regulator, creator, "Non-user stakeholder note");

		createGlossaryTerm(refreshed, "Term " + uniqueifier, "A sample glossary definition.", creator);
		addNote(refreshed, refreshed, creator, "Project note");

		// The commands leave this transaction's copy of the project as it was, without the term.
		Project finalProject = linkTermToEveryItem("Term " + uniqueifier, projectName, creator); // #688
		assertThat(collectAllProjectAnnotations(finalProject))
				.as("Project annotations persisted")
				.isNotEmpty();
		return finalProject;
	}

	private Goal createGoal(Project project, String name, String text, User creator) throws Exception {
		EditGoalCommand command = projectCommandFactory.newEditGoalCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setGoalContainer(project);
		command.setName(name);
		command.setText(text);
		command = commandHandler.execute(command);
		assertThat(command.getGoal()).as("Created goal").isNotNull();
		return command.getGoal();
	}

	private Actor createActor(Project project, String name, String text, User creator) throws Exception {
		EditActorCommand command = projectCommandFactory.newEditActorCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText(text);
		command = commandHandler.execute(command);
		assertThat(command.getActor()).as("Created actor").isNotNull();
		return command.getActor();
	}

	private Story createStory(Project project, String name, String text, String primaryActorName, User creator) throws Exception {
		EditStoryCommand command = projectCommandFactory.newEditStoryCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setStoryContainer(project);
		command.setName(name);
		command.setText(text);
		command.setStoryTypeName(StoryType.Success.name());
		command.setPrimaryActorName(primaryActorName);
		command = commandHandler.execute(command);
		assertThat(command.getStory()).as("Created story").isNotNull();
		return command.getStory();
	}

	private EditScenarioStepCommand newScenarioStepCommand(Project project, User creator, String name,
			String text, ScenarioType scenarioType) {
		EditScenarioStepCommand command = projectCommandFactory.newEditScenarioStepCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText(text);
		command.setScenarioTypeName(scenarioType.name());
		return command;
	}

private UseCase createUseCase(Project project, String primaryActorName,
		List<EditScenarioStepCommand> stepCommands, String name, String text, User creator)
		throws Exception {
		EditUseCaseCommand command = projectCommandFactory.newEditUseCaseCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText(text);
		command.setPrimaryActorName(primaryActorName);
		command.setStepCommands(stepCommands);
		command = commandHandler.execute(command);
		assertThat(command.getUseCase()).as("Created use case").isNotNull();
		return command.getUseCase();
}

	private Scenario createStandaloneScenario(Project project, User creator, String scenarioName,
			String stepName, String stepText, String scenarioText, ScenarioType scenarioType)
		throws Exception {
		EditScenarioCommand scenarioCommand = projectCommandFactory.newEditScenarioCommand();
		scenarioCommand.setAnalysisEnabled(false);
		scenarioCommand.setEditedBy(creator);
		scenarioCommand.setProjectOrDomain(project);
		scenarioCommand.setName(scenarioName);
		scenarioCommand.setText(scenarioText);
		scenarioCommand.setScenarioTypeName(scenarioType.name());
		scenarioCommand.setStepCommands(List.of(
				newScenarioStepCommand(project, creator, stepName, stepText, scenarioType)));
		scenarioCommand = commandHandler.execute(scenarioCommand);
		Scenario scenario = scenarioCommand.getScenario();
		assertThat(scenario).as("Created standalone scenario").isNotNull();
		return scenario;
	}

	private UserStakeholder createUserStakeholder(Project project, User creator, String username) throws Exception {
		try {
			User targetUser = userRepository.findUserByUsername(username);
			EditUserStakeholderCommand command = projectCommandFactory.newEditUserStakeholderCommand();
			command.setAnalysisEnabled(false);
			command.setEditedBy(creator);
			command.setProjectOrDomain(project);
			command.setUsername(targetUser.getUsername());
			command = commandHandler.execute(command);
			return command.getStakeholder();
		} catch (NoSuchUserException e) {
			return null;
		}
	}

	private NonUserStakeholder createNonUserStakeholder(Project project, String name, String text, User creator)
			throws Exception {
		EditNonUserStakeholderCommand command = projectCommandFactory.newEditNonUserStakeholderCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText(text);
		command = commandHandler.execute(command);
		assertThat(command.getStakeholder()).as("Created non-user stakeholder").isNotNull();
		return command.getStakeholder();
	}

	private byte[] exportProject(Project project) throws Exception {
		ByteArrayOutputStream exportedXml = new ByteArrayOutputStream();
		ExportProjectCommand exportCommand = projectCommandFactory.newExportProjectCommand();
		exportCommand.setProject(project);
		exportCommand.setOutputStream(exportedXml);
		commandHandler.execute(exportCommand);
		byte[] exportedBytes = exportedXml.toByteArray();
		Path tempFile = Files.createTempFile("project-roundtrip-export-", ".xml");
		Files.write(tempFile, exportedBytes);
		Path workspaceFile = Path.of("target", "project-streaming-roundtrip-export.xml");
		Files.createDirectories(workspaceFile.getParent());
		Files.write(workspaceFile, exportedBytes);
		System.out.println("Exported project XML written to " + tempFile + " and " + workspaceFile);
		return exportedBytes;
	}

	private Project importProject(byte[] exportedBytes, User importUser, String importedProjectName) throws Exception {
		try (ByteArrayInputStream reimportStream = new ByteArrayInputStream(exportedBytes)) {
			ImportProjectCommand importCommand = applicationContext.getBean(
					"importProjectCommand", ImportProjectCommand.class);
			importCommand.setAnalysisEnabled(false);
			importCommand.setEditedBy(importUser);
			importCommand.setName(importedProjectName);
			importCommand.setInputStream(reimportStream);
			commandHandler.execute(importCommand);
		}
		return projectRepository.findProjectByName(importedProjectName);
	}

	private ProjectSnapshot snapshotProject(Project project) {
		String createdByUsername = project.getCreatedBy() != null ? project.getCreatedBy().getUsername() : null;
		String organizationName = project.getOrganization() != null ? project.getOrganization().getName() : null;
		Set<Annotation> allAnnotations = collectAllProjectAnnotations(project);
		int annotationCount = countAnnotationsFor(allAnnotations, project);

		Set<EntitySummary> actorSummaries = project.getActors()
				.stream()
				.map(actor -> new EntitySummary(actor.getName(), actor.getText(),
						countAnnotationsFor(allAnnotations, actor)))
				.collect(Collectors.toSet());

		Set<EntitySummary> goalSummaries = project.getGoals()
				.stream()
				.map(goal -> new EntitySummary(goal.getName(), goal.getText(),
						countAnnotationsFor(allAnnotations, goal)))
				.collect(Collectors.toSet());

		Set<StorySummary> storySummaries = project.getStories()
				.stream()
				.map(story -> new StorySummary(story.getName(), story.getText(),
						story.getStoryType() != null ? story.getStoryType().name() : null,
						story.getPrimaryActor() != null ? story.getPrimaryActor().getName() : null,
						countAnnotationsFor(allAnnotations, story)))
				.collect(Collectors.toSet());

		Set<ScenarioSummary> scenarioSummaries = project.getScenarios()
				.stream()
				.map(scenario -> new ScenarioSummary(
						scenario.getName(),
						scenario.getText(),
						typeName(scenario.getType()),
						scenario.getSteps()
							.stream()
							.map(step -> new StepSummary(step.getName(), step.getText(),
									typeName(step.getType()), countAnnotationsFor(allAnnotations, (Annotatable) step)))
							.collect(Collectors.toSet()),
						countAnnotationsFor(allAnnotations, scenario)))
				.collect(Collectors.toSet());

		Set<UseCaseSummary> useCaseSummaries = project.getUseCases()
				.stream()
				.map(useCase -> new UseCaseSummary(
						useCase.getName(),
						useCase.getText(),
						useCase.getPrimaryActor() != null ? useCase.getPrimaryActor().getName() : null,
						useCase.getScenario() != null ? useCase.getScenario().getName() : null,
						countAnnotationsFor(allAnnotations, useCase)))
				.collect(Collectors.toSet());

		Set<UserStakeholderSummary> userStakeholders = project.getStakeholders()
				.stream()
				.filter(Stakeholder::isUserStakeholder)
				.map(stakeholder -> (UserStakeholder) stakeholder)
				.map(userStakeholder -> new UserStakeholderSummary(
						userStakeholder.getUser().getUsername(),
						countAnnotationsFor(allAnnotations, userStakeholder)))
				.collect(Collectors.toSet());

		Set<NonUserStakeholderSummary> nonUserStakeholders = project.getStakeholders()
				.stream()
				.filter(stakeholder -> !stakeholder.isUserStakeholder())
				.map(stakeholder -> (NonUserStakeholder) stakeholder)
				.map(nonUserStakeholder -> new NonUserStakeholderSummary(
						nonUserStakeholder.getName(),
						nonUserStakeholder.getText(),
						countAnnotationsFor(allAnnotations, nonUserStakeholder)))
				.collect(Collectors.toSet());

		Set<GlossaryTermSummary> glossaryTerms = project.getGlossaryTerms()
				.stream()
				.map(term -> new GlossaryTermSummary(
						term.getName(),
						term.getText(),
						term.getCanonicalTerm() != null ? term.getCanonicalTerm().getName() : null,
						countAnnotationsFor(allAnnotations, term),
						referersOf(term), itemsLinkedTo(project, term)))
				.collect(Collectors.toSet());

		return new ProjectSnapshot(organizationName, createdByUsername, annotationCount, actorSummaries,
				goalSummaries, storySummaries, scenarioSummaries, useCaseSummaries, userStakeholders,
				nonUserStakeholders, glossaryTerms);
	}

	private void assertSnapshotsEquivalent(ProjectSnapshot expected, ProjectSnapshot actual) {
		assertThat(actual.organizationName())
				.as("Organization name")
				.isEqualTo(expected.organizationName());
		if (actual.annotationCount() != expected.annotationCount()) {
			System.out.println("Project annotation count mismatch: expected " + expected.annotationCount()
					+ " but was " + actual.annotationCount());
		}
		assertThat(actual.createdByUsername())
				.as("Created by username")
				.isEqualTo(expected.createdByUsername());
		assertThat(actual.actors())
				.as("Actors")
				.containsExactlyInAnyOrderElementsOf(expected.actors());
		assertThat(actual.goals())
				.as("Goals")
				.containsExactlyInAnyOrderElementsOf(expected.goals());
		assertThat(actual.stories())
				.as("Stories")
				.containsExactlyInAnyOrderElementsOf(expected.stories());
		assertThat(actual.scenarios())
				.as("Scenarios")
				.containsExactlyInAnyOrderElementsOf(expected.scenarios());
		assertThat(actual.useCases())
				.as("Use cases")
				.containsExactlyInAnyOrderElementsOf(expected.useCases());
		assertThat(actual.userStakeholders())
				.as("User stakeholders")
				.containsExactlyInAnyOrderElementsOf(expected.userStakeholders());
			assertThat(actual.nonUserStakeholders())
					.as("Non-user stakeholders")
					.containsExactlyInAnyOrderElementsOf(expected.nonUserStakeholders());
			assertThat(actual.glossaryTerms())
					.as("Glossary terms")
					.containsExactlyInAnyOrderElementsOf(expected.glossaryTerms());
	}

	private void annotateCreatorStakeholder(Project project, User creator) throws Exception {
		for (Stakeholder stakeholder : project.getStakeholders()) {
			if (stakeholder.isUserStakeholder()) {
				UserStakeholder userStakeholder = (UserStakeholder) stakeholder;
				if (userStakeholder.getUser().getUsername().equals(creator.getUsername())) {
					addNote(project, userStakeholder, creator, "Creator stakeholder note");
					break;
				}
			}
		}
	}

	private void assertXmlMatchesProjectSchema(byte[] xmlBytes) throws Exception {
		SchemaFactory schemaFactory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
		try (ByteArrayInputStream xmlInput = new ByteArrayInputStream(xmlBytes);
				InputStream schemaStream = getClass().getClassLoader()
						.getResourceAsStream("doc/samples/project.xsd")) {
			if (schemaStream == null) {
				throw new IllegalStateException("project.xsd not found on test classpath");
			}
			StreamSource schemaSource = new StreamSource(schemaStream);
			schemaSource.setSystemId("classpath:doc/samples/project.xsd");
			Schema schema = schemaFactory.newSchema(schemaSource);
			Validator validator = schema.newValidator();
			validator.validate(new StreamSource(xmlInput));
		}
	}

	private Set<Annotation> collectAllProjectAnnotations(Project project) {
		Set<Annotation> annotations = new HashSet<>(project.getAnnotations());
		project.getProjectEntities().forEach(entity -> annotations.addAll(entity.getAnnotations()));
		return annotations;
	}

	private void addNote(Project project, Annotatable annotatable, User editor, String text) throws Exception {
		EditNoteCommand command = annotationCommandFactory.newEditNoteCommand();
		command.setEditedBy(editor);
		command.setGroupingObject(project);
		command.setAnnotatable(annotatable);
		command.setText(text);
		EditNoteCommand executed = commandHandler.execute(command);
		assertThat(executed.getNote()).as("Created note for " + annotatable.getClass().getSimpleName()).isNotNull();
	}

	private int countAnnotationsFor(Set<Annotation> allAnnotations, Annotatable annotatable) {
		return (int) allAnnotations.stream()
				.filter(annotation -> sameEntity(annotation.getGroupingObject(), annotatable)
						|| annotation.getAnnotatables().stream()
								.anyMatch(candidate -> sameEntity(candidate, annotatable)))
				.count();
	}

	private boolean sameEntity(Object left, Object right) {
		if ((left == null) || (right == null)) {
			return false;
		}
		if (left == right) {
			return true;
		}
		if (left.equals(right)) {
			return true;
		}
		Object leftId = extractId(left);
		Object rightId = extractId(right);
		if ((leftId != null) && leftId.equals(rightId)) {
			return left.getClass().isAssignableFrom(right.getClass())
					|| right.getClass().isAssignableFrom(left.getClass());
		}
		return false;
	}

	private Object extractId(Object entity) {
		Class<?> entityType = entity.getClass();
		while (entityType != null) {
			try {
				java.lang.reflect.Method getId = entityType.getDeclaredMethod("getId");
				getId.setAccessible(true);
				return getId.invoke(entity);
			} catch (NoSuchMethodException e) {
				entityType = entityType.getSuperclass();
			} catch (Exception e) {
				return null;
			}
		}
		return null;
	}

	private Goal findGoalByName(Project project, String name) {
		return project.getGoals().stream()
				.filter(goal -> goal.getName().equals(name))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Goal not found: " + name));
	}

	private Actor findActorByName(Project project, String name) {
		return project.getActors().stream()
				.filter(actor -> actor.getName().equals(name))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Actor not found: " + name));
	}

	private Story findStoryByName(Project project, String name) {
		return project.getStories().stream()
				.filter(story -> story.getName().equals(name))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Story not found: " + name));
	}

	private UseCase findUseCaseByName(Project project, String name) {
		return project.getUseCases().stream()
				.filter(useCase -> useCase.getName().equals(name))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Use case not found: " + name));
	}

	private Scenario findScenarioByName(Project project, String name) {
		return project.getScenarios().stream()
				.filter(scenario -> scenario.getName().equals(name))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Scenario not found: " + name));
	}

	private UserStakeholder findUserStakeholderByUsername(Project project, String username) {
		return project.getStakeholders().stream()
				.filter(Stakeholder::isUserStakeholder)
				.map(stakeholder -> (UserStakeholder) stakeholder)
				.filter(userStakeholder -> userStakeholder.getUser().getUsername().equals(username))
				.findFirst()
				.orElse(null);
	}

	private NonUserStakeholder findNonUserStakeholderByName(Project project, String name) {
		return project.getStakeholders().stream()
				.filter(stakeholder -> !stakeholder.isUserStakeholder())
				.map(stakeholder -> (NonUserStakeholder) stakeholder)
				.filter(nonUserStakeholder -> nonUserStakeholder.getName().equals(name))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Non-user stakeholder not found: " + name));
	}

	private GlossaryTerm createGlossaryTerm(Project project, String name, String text, User creator) throws Exception {
		EditGlossaryTermCommand command = projectCommandFactory.newEditGlossaryTermCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(creator);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText(text);
		command = commandHandler.execute(command);
		assertThat(command.getGlossaryTerm()).as("Created glossary term").isNotNull();
		return command.getGlossaryTerm();
	}

	/** Links a term with no links to each of the project's items, as analysis does, and reads it again. */
	private Project linkTermToEveryItem(String termName, String projectName, User editor) throws Exception {
		entityManager.flush();
		entityManager.clear();
		Project project = projectRepository.findProjectByName(projectName);
		for (ProjectOrDomainEntity item : itemsOf(project).toList()) {
			com.rreganjr.requel.project.command.AddGlossaryTermRefererCommand command = projectCommandFactory
					.newAddGlossaryTermRefererCommand();
			command.setEditedBy(editor);
			command.setGlossaryTerm(findTermByName(project, termName));
			command.setReferer(item);
			commandHandler.execute(command);
		}
		entityManager.flush();
		entityManager.clear();
		return projectRepository.findProjectByName(projectName);
	}

	private static GlossaryTerm findTermByName(Project project, String name) {
		return project.getGlossaryTerms().stream().filter(term -> term.getName().equals(name)).findFirst()
				.orElseThrow(() -> new IllegalStateException("Term not found: " + name));
	}

	private String typeName(ScenarioType type) {
		return type != null ? type.name() : null;
	}

	private record EntitySummary(String name, String text, int annotationCount) {}

	private record StorySummary(String name, String text, String type, String primaryActorName, int annotationCount) {}

	private record StepSummary(String name, String text, String type, int annotationCount) {}

	private record ScenarioSummary(String name, String text, String type, Set<StepSummary> steps,
			int annotationCount) {}

	private record UseCaseSummary(String name, String text, String primaryActorName, String scenarioName,
			int annotationCount) {}

	private record UserStakeholderSummary(String username, int annotationCount) {}

	private record NonUserStakeholderSummary(String name, String text, int annotationCount) {}

	private record GlossaryTermSummary(String name, String text, String canonicalTermName, int annotationCount,
			Set<String> referers, Set<String> linkedItems) {}

	private record ProjectSnapshot(String organizationName, String createdByUsername, int annotationCount,
			Set<EntitySummary> actors, Set<EntitySummary> goals, Set<StorySummary> stories,
			Set<ScenarioSummary> scenarios, Set<UseCaseSummary> useCases,
			Set<UserStakeholderSummary> userStakeholders, Set<NonUserStakeholderSummary> nonUserStakeholders,
			Set<GlossaryTermSummary> glossaryTerms) {}
}
