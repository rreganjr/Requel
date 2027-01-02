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
package com.rreganjr.requel.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import com.rreganjr.nlp.dictionary.GrammaticalStructureLevel;
import com.rreganjr.nlp.dictionary.NLPProcessor;
import com.rreganjr.nlp.dictionary.NLPProcessorFactory;
import com.rreganjr.nlp.dictionary.NLPText;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.annotation.ArgumentPositionSupportLevel;
import com.rreganjr.requel.annotation.Issue;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.command.EditArgumentCommand;
import com.rreganjr.requel.annotation.command.EditIssueCommand;
import com.rreganjr.requel.annotation.impl.LexicalIssue;
import com.rreganjr.requel.assistant.api.AnnotationAction;
import com.rreganjr.requel.assistant.api.AssistantContext;
import com.rreganjr.requel.assistant.api.AssistantResult;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.api.RequelAssistant;
import com.rreganjr.requel.assistant.core.AssistantProjectGate;
import com.rreganjr.requel.assistant.core.AssistantResultApplicator;
import com.rreganjr.requel.assistant.core.AssistantRunStore;
import com.rreganjr.requel.assistant.core.AssistantRunWorker;
import com.rreganjr.requel.assistant.core.AssistantTargetLoader;
import com.rreganjr.requel.assistant.core.SimpleAssistantRegistry;
import com.rreganjr.requel.assistant.legacynlp.LexicalComplexityAssistant;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.IgnoredFinding;
import com.rreganjr.requel.project.IgnoredFindingStore;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.CopyGoalCommand;
import com.rreganjr.requel.project.command.CreateBaselineCommand;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.project.command.RestoreBaselineCommand;
import com.rreganjr.requel.project.command.RestoreBaselineOverProjectCommand;

/**
 * #706: a complex-sentence issue offers "Ignore this sentence." A release before that gave it the
 * "Ignore this word." that a project's word issues share, so these cases start from such an issue:
 * in the database, in a file, and in a baseline.
 * <p>
 * The assistant, the run worker, the applicator and the commands are the real ones. Only the parser
 * is a stand-in, which finds every sentence that starts with "Although" complex: the dictionary the
 * real one needs takes too long to load on MySQL, where {@link ComplexSentenceIgnoreMySqlIT} runs
 * the same cases. {@link IgnoredFindingTest} has one with the real parser.
 */
public class ComplexSentenceIgnoreIT extends AbstractLexicalAssistantTest {

	private static final String IGNORE_SENTENCE = "Ignore this sentence.";
	private static final String IGNORE_WORD = "Ignore this word.";

	/** One sentence, which the stand-in parser finds complex. */
	protected static final String SENTENCE = "Although the shed is shut, a member who booked a"
			+ " drill that someone else still has can pick one up.";
	/** The same with the word that {@link WordAssistant} reports. */
	protected static final String SENTENCE_WITH_WORD = "Although the shed is shut, a member who"
			+ " booked a drilk that someone else still has can pick one up.";
	private static final String WORD = "drilk";
	/** What a sentence becomes that isn't complex any more. */
	private static final String SIMPLE = "Members can book a drilk.";

	@Autowired
	private AssistantRunStore runStore;
	@Autowired
	private AssistantResultApplicator applicator;
	@Autowired
	private List<AssistantTargetLoader> targetLoaders;
	@Autowired
	private AssistantProjectGate projectGate;
	@Autowired
	private PlatformTransactionManager transactionManager;
	@Autowired
	private IgnoredFindingStore ignoredFindingStore;
	@Autowired
	protected JdbcTemplate jdbc;

	/** Every run of this test goes through the real worker, with these two assistants only. */
	@BeforeEach
	void useTheStandInParser() {
		setAssistantRunWorker(new AssistantRunWorker(runStore,
				new SimpleAssistantRegistry(List.of(new LexicalComplexityAssistant(parser()),
						new WordAssistant())),
				applicator, targetLoaders, projectGate, transactionManager));
	}

	@Test
	void aNewIssueOffersToIgnoreTheSentenceAndAWordIssueTheWord() throws Exception {
		Goal goal = newGoal(newProject("New"), projectUser(), "Pick up " + stamp(),
				SENTENCE_WITH_WORD);

		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
		assertThat(positionsOf(wordIssue(goal))).containsExactly(IGNORE_WORD);
	}

	@Test
	void anOpenIssueFromBeforeGetsTheNewPositionAndTheWordIssueKeepsTheOld() throws Exception {
		Project project = newProject("Shared");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		Long shared = ignoreOn(issue).getId();
		assertThat(ignoreOn(wordIssue(goal)).getId()).as("one position for both").isEqualTo(shared);

		checkAgain(goal);

		assertThat(sentenceIssue(goal).getId()).as("the same issue").isEqualTo(issue.getId());
		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
		assertThat(ignoreOn(wordIssue(goal)).getId()).isEqualTo(shared);
		assertThat(positionsOf(wordIssue(goal))).containsExactly(IGNORE_WORD);
	}

	/** The old position goes with the last issue that has it. */
	@Test
	void issuesThatShareTheOldPositionEndUpSharingTheNewOne() throws Exception {
		Project project = newProject("Several");
		Goal first = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		Goal second = newGoal(project, projectUser(), "Bring back " + stamp(), SENTENCE);
		asBefore(project, sentenceIssue(first));
		Long old = ignoreOn(asBefore(project, sentenceIssue(second))).getId();
		assertThat(ignoreOn(sentenceIssue(first)).getId()).isEqualTo(old);

		checkAgain(first);

		assertThat(positionsOf(sentenceIssue(first))).containsExactly(IGNORE_SENTENCE);
		assertThat(ignoreOn(sentenceIssue(second)).getId()).as("not checked yet").isEqualTo(old);

		checkAgain(second);

		assertThat(positionsOf(sentenceIssue(second))).containsExactly(IGNORE_SENTENCE);
		assertThat(ignoreOn(sentenceIssue(second)).getId())
				.isEqualTo(ignoreOn(sentenceIssue(first)).getId());
		assertThat(rowsIn("positions", old)).as("nothing has the old one any more").isZero();
	}

	/** One argument anywhere in the project is under the position of all its issues. */
	@Test
	void anArgumentUnderTheSharedPositionStaysThereAndIsCopied() throws Exception {
		Project project = newProject("SharedArgument");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		Long shared = ignoreOn(issue).getId();
		argue(ignoreOn(issue), "It is a trade name.");
		argue(ignoreOn(issue), "We can rename it.");
		argue(ignoreOn(issue), "It is in no dictionary.");
		jdbc.update("UPDATE arguments SET date_created = '2026-03-04 05:06:07', support_level = ?,"
				+ " created_by_id = (SELECT id FROM users WHERE username = 'admin')"
				+ " WHERE position_id = ? AND text = ?",
				ArgumentPositionSupportLevel.StronglyAgainst.ordinal(), shared, "We can rename it.");
		jdbc.update("UPDATE arguments SET created_by_id = (SELECT created_by_id FROM positions"
				+ " WHERE id = ?) WHERE text = ? AND position_id = ?", shared, "It is in no dictionary.",
				shared);
		List<String> before = argumentsInFull(shared);
		assertThat(before).hasSize(3);

		checkAgain(goal);

		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
		assertThat(positionsOf(wordIssue(goal))).containsExactly(IGNORE_WORD);
		assertThat(ignoreOn(wordIssue(goal)).getId()).isEqualTo(shared);
		assertThat(argumentsInFull(shared)).as("the originals").isEqualTo(before);
		assertThat(argumentsInFull(ignoreOn(sentenceIssue(goal)).getId()))
				.as("author, date, level and text of each, without the one of the assistant")
				.isEqualTo(before.stream().filter(each -> !each.contains("dictionary")).toList());
	}

	/** Issues leave the shared position one after the other, and the new one is shared as well. */
	@Test
	void twoIssuesThatLeaveASharedPositionCopyItsArgumentOnce() throws Exception {
		Project project = newProject("CopiedOnce");
		Goal first = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		Goal second = newGoal(project, projectUser(), "Bring back " + stamp(), SENTENCE);
		asBefore(project, sentenceIssue(first));
		Long shared = ignoreOn(asBefore(project, sentenceIssue(second))).getId();
		argue(ignoreOn(sentenceIssue(second)), "Members know this rule.");
		List<String> before = argumentsInFull(shared);

		checkAgain(first);
		checkAgain(second);

		Long next = ignoreOn(sentenceIssue(first)).getId();
		assertThat(ignoreOn(sentenceIssue(second)).getId()).isEqualTo(next);
		assertThat(argumentsInFull(next)).isEqualTo(before);
		assertThat(argumentsInFull(shared)).as("the word issue has it still").isEqualTo(before);
	}

	/** The last one to leave takes the original along, which the first one made a copy of. */
	@Test
	void theLastIssueThatLeavesASharedPositionDoesNotDoubleItsArgument() throws Exception {
		Project project = newProject("LastOne");
		Goal first = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		Goal second = newGoal(project, projectUser(), "Bring back " + stamp(), SENTENCE);
		asBefore(project, sentenceIssue(first));
		Long shared = ignoreOn(asBefore(project, sentenceIssue(second))).getId();
		argue(ignoreOn(sentenceIssue(second)), "Members know this rule.");
		List<String> before = argumentsInFull(shared);

		checkAgain(first);
		argue(ignoreOn(sentenceIssue(second)), "New ones don't.");
		checkAgain(second);

		assertThat(rowsIn("positions", shared)).isZero();
		Long next = ignoreOn(sentenceIssue(first)).getId();
		assertThat(ignoreOn(sentenceIssue(second)).getId()).isEqualTo(next);
		assertThat(argumentsInFull(next)).hasSize(2).containsAll(before);
		assertThat(argumentsUnder(next)).containsExactlyInAnyOrder("Members know this rule.",
				"New ones don't.");
	}

	/** Who changed the level of an argument since it was copied said something else. */
	@Test
	void aLevelThatWasChangedSinceTheCopyIsNotLost() throws Exception {
		Project project = newProject("ChangedLevel");
		Goal first = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		Goal second = newGoal(project, projectUser(), "Bring back " + stamp(), SENTENCE);
		asBefore(project, sentenceIssue(first));
		Long shared = ignoreOn(asBefore(project, sentenceIssue(second))).getId();
		argue(ignoreOn(sentenceIssue(second)), "Members know this rule.");
		List<String> both = new ArrayList<>(argumentsInFull(shared));

		checkAgain(first);
		jdbc.update("UPDATE arguments SET support_level = ? WHERE position_id = ?",
				ArgumentPositionSupportLevel.StronglyAgainst.ordinal(), shared);
		both.addAll(argumentsInFull(shared));
		assertThat(both).hasSize(2).doesNotHaveDuplicates();
		checkAgain(second);

		assertThat(rowsIn("positions", shared)).isZero();
		assertThat(argumentsInFull(ignoreOn(sentenceIssue(second)).getId()))
				.containsExactlyInAnyOrderElementsOf(both);
	}

	/** An import gives an argument and its copy a new date each. */
	@Test
	void anArgumentIsNotCopiedAgainWhenItsDateDiffersFromTheCopy() throws Exception {
		Project project = newProject("OtherDate");
		Goal first = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		Goal second = newGoal(project, projectUser(), "Bring back " + stamp(), SENTENCE);
		asBefore(project, sentenceIssue(first));
		Long shared = ignoreOn(asBefore(project, sentenceIssue(second))).getId();
		argue(ignoreOn(sentenceIssue(second)), "Members know this rule.");

		checkAgain(first);
		Long next = ignoreOn(sentenceIssue(first)).getId();
		jdbc.update("UPDATE arguments SET date_created = '2026-03-04 05:06:07.001'"
				+ " WHERE position_id = ?", shared);
		jdbc.update("UPDATE arguments SET date_created = '2026-03-04 05:06:07.002'"
				+ " WHERE position_id = ?", next);
		checkAgain(second);

		assertThat(ignoreOn(sentenceIssue(second)).getId()).isEqualTo(next);
		assertThat(argumentsUnder(next)).containsExactly("Members know this rule.");
		assertThat(argumentsUnder(shared)).containsExactly("Members know this rule.");
	}

	/** #270: what a person argued about is never removed by a check, whatever it finds. */
	@Test
	void anArguedIssueStaysWhenItsSentenceIsEdited() throws Exception {
		Project project = newProject("ArguedEdited");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		argue(ignoreOn(issue), "Members voted for these words.");

		editGoal(goal, projectUser(), freshGoalName(goal.getId()), SIMPLE);

		assertOpenWithTheArgument(goal, issue.getId(), "Members voted for these words.");
	}

	@Test
	void anArguedIssueStaysWhenItsSentenceIsEditedAfterACheck() throws Exception {
		Project project = newProject("ArguedChecked");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		argue(ignoreOn(issue), "Members voted for these words.");
		checkAgain(goal);
		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);

		editGoal(goal, projectUser(), freshGoalName(goal.getId()), SIMPLE);

		assertOpenWithTheArgument(goal, issue.getId(), "Members voted for these words.");
	}

	/** An ignored issue about the whole text hides the sentence, and doesn't take its issue away. */
	@Test
	void anArguedIssueStaysWhenTheWholeTextIsIgnored() throws Exception {
		Project project = newProject("ArguedIgnored");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members book a drill. "
				+ SENTENCE_WITH_WORD);
		Long wholeText = aboutTheWholeText(project, goal).getId();
		Long shared = ignoreOn(sentenceIssue(goal)).getId();
		Long assistant = jdbc.queryForObject("SELECT created_by_id FROM positions WHERE id = ?",
				Long.class, shared);
		writtenByAPerson(ignoreOn(sentenceIssue(goal)));
		checkAgain(goal);
		jdbc.update("UPDATE positions SET created_by_id = ? WHERE id = ?", assistant, shared);
		LexicalIssue sentence = sentenceIssues(goal).stream()
				.filter(issue -> !issue.getId().equals(wholeText)).findFirst().orElseThrow();
		argue(ignoreOn(asBefore(project, sentence)), "This one we do want to rewrite.");
		LexicalIssue old = sentenceIssues(goal).stream()
				.filter(issue -> issue.getId().equals(wholeText)).findFirst().orElseThrow();
		resolve(old, ignoreOn(old), goal, projectUser());

		checkAgain(goal);

		assertOpenWithTheArgument(goal, sentence.getId(), "This one we do want to rewrite.");

		editGoal(goal, projectUser(), freshGoalName(goal.getId()), SIMPLE);

		assertOpenWithTheArgument(goal, sentence.getId(), "This one we do want to rewrite.");
	}

	@Test
	void anArgumentUnderAPositionOfItsOwnMovesToTheNewOneWithItsAuthor() throws Exception {
		Project project = newProject("OwnArgument");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		Long old = ignoreOn(issue).getId();
		argue(ignoreOn(issue), "Members know this rule.");
		argue(ignoreOn(issue), "New ones don't.");
		jdbc.update("UPDATE arguments SET created_by_id = (SELECT id FROM users WHERE username ="
				+ " 'admin') WHERE position_id = ? AND text = ?", old, "New ones don't.");

		checkAgain(goal);

		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
		assertThat(jdbc.queryForList("SELECT CONCAT(u.username, ': ', a.text) FROM arguments a"
				+ " JOIN users u ON u.id = a.created_by_id WHERE a.position_id = ?", String.class,
				ignoreOn(sentenceIssue(goal)).getId())).containsExactlyInAnyOrder(
						projectUser().getUsername() + ": Members know this rule.",
						"admin: New ones don't.");
		assertThat(rowsIn("positions", old)).isZero();
	}

	/** {@code V21} made an ignore position of every "Ignore this word.", whoever wrote it. */
	@Test
	void anOldPositionThatAPersonWroteIsReplacedToo() throws Exception {
		Project project = newProject("Person");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		writtenByAPerson(ignoreOn(asBefore(project, sentenceIssue(goal))));

		checkAgain(goal);

		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
	}

	/** What a person answered is not an ignore position, and stays. */
	@Test
	void anAnswerThatAPersonWroteStays() throws Exception {
		Project project = newProject("Answer");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		addPosition(issue, projectUser(), "Split it in two.");

		checkAgain(goal);

		assertThat(positionsOf(sentenceIssue(goal)))
				.containsExactlyInAnyOrder(IGNORE_SENTENCE, "Split it in two.");
	}

	/**
	 * A person can raise an issue with the very words of the check, and do it first. The check never
	 * takes that one for its own, and still finds its own beside it when it has no record of it.
	 */
	@Test
	void anIssueThatAPersonWroteIsNeverTaken() throws Exception {
		Project project = newProject("SameText");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members can book a drill.");
		EditIssueCommand write = getAnnotationCommandFactory().newEditIssueCommand();
		write.setEditedBy(projectUser());
		write.setGroupingObject(getProjectRepository().get(project));
		write.setAnnotatable(getProjectRepository().findById(Goal.class, goal.getId()));
		write.setText("The text \"" + SENTENCE + "\" in the Text is complex and may be hard to"
				+ " understand.");
		write.setMustBeResolved(true);
		Long personal = getCommandHandler().execute(write).getIssue().getId();

		editGoal(goal, projectUser(), freshGoalName(goal.getId()), SENTENCE);

		LexicalIssue issue = sentenceIssue(goal);
		assertThat(issue.getId()).as("one of its own, and the later one").isGreaterThan(personal);
		assertThat(jdbc.queryForObject("SELECT text FROM annotations WHERE id = ?", String.class,
				personal)).as("word for word the same").isEqualTo(issue.getText());

		asBefore(project, issue);
		assertThat(jdbc.update("DELETE FROM assistant_findings WHERE applied_annotation_id = ?",
				issue.getId())).as("the record of it").isEqualTo(1);
		checkAgain(goal);

		assertThat(sentenceIssue(goal).getId()).as("not raised again").isEqualTo(issue.getId());
		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM position_issue WHERE issue_id = ?",
				Integer.class, personal)).as("the person's has no position").isZero();
	}

	/** 1.x could quote several sentences in one issue. The check never reports that one again. */
	@Test
	void anOpenIssueAboutSeveralSentencesGetsTheNewPositionToo() throws Exception {
		Project project = newProject("WholeText");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members book a drill. "
				+ SENTENCE_WITH_WORD);
		Long old = aboutTheWholeText(project, goal).getId();
		writtenByAPerson(ignoreOn(sentenceIssue(goal)));

		// The second time nothing is left to replace, and the old issue has to stay.
		for (int i = 0; i < 2; i++) {
			checkAgain(goal);

			assertThat(sentenceIssues(goal)).as("the old one, and one for the sentence").hasSize(2)
					.extracting(Issue::getId).contains(old);
			assertThat(sentenceIssues(goal)).allSatisfy(issue -> {
				assertThat(issue.isResolved()).isFalse();
				assertThat(positionsOf(issue)).containsExactly(IGNORE_SENTENCE);
			});
			assertThat(positionsOf(wordIssue(goal))).containsExactly(IGNORE_WORD);
		}
	}

	/** As since #268: the issues for its sentences take its place. */
	@Test
	void anOpenIssueAboutSeveralSentencesThatNobodyWorkedOnIsRemoved() throws Exception {
		Project project = newProject("WholeTextAlone");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members book a drill. "
				+ SENTENCE);
		Long old = aboutTheWholeText(project, goal).getId();

		checkAgain(goal);

		assertThat(sentenceIssue(goal).getId()).isNotEqualTo(old);
		assertThat(positionsOf(sentenceIssue(goal))).containsExactly(IGNORE_SENTENCE);
		assertThat(rowsIn("annotations", old)).isZero();
	}

	/** A copy has the issues of the original. The check of one leaves the other's to its own check. */
	@Test
	void anOldIssueThatNobodyWorkedOnIsRemovedFromACopyToo() throws Exception {
		Project project = newProject("WholeTextCopy");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members book a drill. "
				+ SENTENCE_WITH_WORD);
		Long old = aboutTheWholeText(project, goal).getId();
		Goal copied = copyOf(goal);
		assertThat(sentenceIssue(copied).getId()).isEqualTo(old);

		checkAgain(goal);

		assertThat(sentenceIssue(goal).getId()).isNotEqualTo(old);
		assertThat(positionsOf(sentenceIssue(copied))).as("not checked yet")
				.containsExactly(IGNORE_WORD);

		checkAgain(copied);

		assertThat(sentenceIssue(copied).getId()).isNotEqualTo(old);
		assertThat(positionsOf(sentenceIssue(copied))).containsExactly(IGNORE_SENTENCE);
		assertThat(rowsIn("annotations", old)).isZero();
	}

	/** Who ignored the whole text ignored its sentences, and not one that was added later. */
	@Test
	void theSentencesOfAnIgnoredTextAreNotRaised() throws Exception {
		Project project = newProject("WholeTextIgnored");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members book a drill. "
				+ SENTENCE_WITH_WORD);
		LexicalIssue old = aboutTheWholeText(project, goal);
		resolve(old, ignoreOn(old), goal, projectUser());

		checkAgain(goal);

		assertThat(sentenceIssue(goal).getId()).as("nothing new").isEqualTo(old.getId());
		assertIgnoredWithTheOldPosition(goal);

		String added = "Although it rains, the shed that a member booked is open.";
		editGoal(goal, projectUser(), freshGoalName(goal.getId()), "Members book a drill. "
				+ SENTENCE_WITH_WORD + " " + added);

		assertThat(sentenceIssues(goal)).filteredOn(issue -> !issue.isResolved()).singleElement()
				.satisfies(issue -> assertThat(issue.getText()).contains("\"" + added + "\""));
	}

	/** The issue that was raised beside the open one goes too, as nobody worked on it. */
	@Test
	void whoIgnoresTheWholeTextLaterIsRidOfItsSentencesToo() throws Exception {
		Project project = newProject("WholeTextLater");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), "Members book a drill. "
				+ SENTENCE);
		Long id = aboutTheWholeText(project, goal).getId();
		writtenByAPerson(ignoreOn(sentenceIssue(goal)));
		checkAgain(goal);
		assertThat(sentenceIssues(goal)).hasSize(2);
		LexicalIssue old = sentenceIssues(goal).stream().filter(issue -> issue.getId().equals(id))
				.findFirst().orElseThrow();
		resolve(old, ignoreOn(old), goal, projectUser());

		checkAgain(goal);

		assertThat(sentenceIssue(goal).getId()).isEqualTo(id);
		assertThat(sentenceIssue(goal).isResolved()).isTrue();
	}

	@Test
	void anIssueIgnoredBeforeStaysIgnored() throws Exception {
		Project project = newProject("Ignored");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = ignoredBefore(project, goal);

		checkAgain(goal);

		assertIgnoredWithTheOldPosition(goal);
		assertThat(sentenceIssue(goal).getId()).isEqualTo(issue.getId());
	}

	@Test
	void anIssueThatWasResolvedAnotherWayIsLeftAlone() throws Exception {
		Project project = newProject("Resolved");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		resolve(issue, addPosition(issue, projectUser(), "Split it in two."), goal, projectUser());

		checkAgain(goal);

		assertThat(sentenceIssue(goal).isResolved()).isTrue();
		assertThat(positionsOf(sentenceIssue(goal)))
				.containsExactlyInAnyOrder(IGNORE_WORD, "Split it in two.");
	}

	/** An export since 2.0 has the type of the position and the record of the ignore. */
	@Test
	void anIssueIgnoredInAnOlderExportStaysIgnored() throws Exception {
		Project project = newProject("Export");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		ignoredBefore(project, goal);
		String xml = export(project);
		assertThat(xml).contains("<ignorePosition", "<ignoredFinding ", IGNORE_WORD)
				.doesNotContain(IGNORE_SENTENCE);

		Project imported = importProject(xml);
		Goal importedGoal = onlyGoal(imported);
		checkAgain(importedGoal);

		assertIgnoredWithTheOldPosition(importedGoal);
		assertThat(ignoredFindingStore.list(imported.getId())).extracting(
				IgnoredFinding::getFindingType).containsExactly("complex-text");
	}

	/** The form of 1.x has neither: the resolved issue is all that says it was ignored. */
	@Test
	void anIssueIgnoredInA1xExportStaysIgnored() throws Exception {
		Project project = newProject("Export1x");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		ignoredBefore(project, goal);

		Goal importedGoal = onlyGoal(importProject(as1x(export(project))));
		checkAgain(importedGoal);

		assertIgnoredWithTheOldPosition(importedGoal);
	}

	/**
	 * The import makes the person who imports the creator of the position, so the old issue counts as
	 * one that a person worked on, and the check doesn't clear it. The word issue of a 1.x file keeps
	 * its plain position beside the new one, with the same text (#386).
	 */
	@Test
	void anOpenIssueOfAnOlderExportGetsTheNewPosition() throws Exception {
		Project project = newProject("OpenExport");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		asBefore(project, sentenceIssue(goal));
		String xml = export(project);

		for (String file : List.of(xml, as1x(xml))) {
			Goal importedGoal = onlyGoal(importProject(file));
			checkAgain(importedGoal);

			assertThat(sentenceIssues(importedGoal)).hasSize(1);
			assertThat(positionsOf(sentenceIssue(importedGoal))).containsExactly(IGNORE_SENTENCE);
			assertThat(positionsOf(wordIssue(importedGoal))).containsOnly(IGNORE_WORD);
		}
	}

	/** An issue that people discussed is never removed, so the check has to find it again. */
	@Test
	void anOpenIssueOfAnOlderExportThatPeopleDiscussedGetsTheNewPosition() throws Exception {
		Project project = newProject("DiscussedExport");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		argue(ignoreOn(issue), "It is a trade name.");
		String xml = export(project);

		for (String file : List.of(xml, as1x(xml))) {
			Goal importedGoal = onlyGoal(importProject(file));
			checkAgain(importedGoal);

			assertThat(sentenceIssues(importedGoal)).hasSize(1);
			assertThat(positionsOf(sentenceIssue(importedGoal))).containsExactly(IGNORE_SENTENCE);
			assertThat(wordIssue(importedGoal).getPositions().stream()
					.flatMap(position -> argumentsUnder(position.getId()).stream()).toList())
					.as("the argument is still in the project").containsExactly("It is a trade name.");
		}
	}

	/** A copy has the issues of the original, and the check finds the one about the sentence there. */
	@Test
	void aCopyOfAGoalHasOneIssueForTheSentence() throws Exception {
		Project project = newProject("Copy");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		LexicalIssue issue = ignoredBefore(project, goal);

		Goal copied = copyOf(goal);
		checkAgain(copied);

		assertIgnoredWithTheOldPosition(copied);
		assertThat(sentenceIssue(copied).getId()).isEqualTo(issue.getId());
	}

	@Test
	void anIgnoredIssueStaysIgnoredInAProjectRestoredFromABaseline() throws Exception {
		Project project = newProject("Baseline");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		ignoredBefore(project, goal);

		RestoreBaselineCommand restore = getProjectCommandFactory().newRestoreBaselineCommand();
		restore.setEditedBy(projectUser());
		restore.setProject(getProjectRepository().get(project));
		restore.setBaselineId(takeBaseline(project));
		restore.setNewName("Baseline copy " + stamp());
		Goal restored = onlyGoal(getCommandHandler().execute(restore).getRestoredProject());
		checkAgain(restored);

		assertIgnoredWithTheOldPosition(restored);
	}

	@Test
	void anIgnoredIssueStaysIgnoredWhenABaselineIsRestoredOverItsProject() throws Exception {
		Project project = newProject("Over");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);
		ignoredBefore(project, goal);

		Goal restored = restoreOver(project, goal);
		checkAgain(restored);

		assertIgnoredWithTheOldPosition(restored);
	}

	/** A restored issue has no source. It has today's position, and isn't one that a check kept. */
	@Test
	void aRestoredIssueThatNobodyWorkedOnGoesWithItsSentence() throws Exception {
		Project project = newProject("OverEdited");
		Goal goal = newGoal(project, projectUser(), "Pick up " + stamp(), SENTENCE_WITH_WORD);

		Goal restored = restoreOver(project, goal);
		assertThat(positionsOf(sentenceIssue(restored))).containsExactly(IGNORE_SENTENCE);
		editGoal(restored, projectUser(), freshGoalName(restored.getId()), SIMPLE);

		assertThat(sentenceIssues(restored)).isEmpty();
	}

	// ---- fixtures -------------------------------------------------------------------------

	/** Edits the goal without changing its text, which checks it again. */
	protected void checkAgain(Goal goal) throws Exception {
		String text = jdbc.queryForObject("SELECT text FROM goals WHERE id = ?", String.class,
				goal.getId());
		editGoal(goal, projectUser(), freshGoalName(goal.getId()), text);
	}

	/**
	 * Gives the issue what a release before #706 gave it: the project's one "Ignore this word."
	 * With SQL, so that it doesn't depend on the code that is tested.
	 */
	protected LexicalIssue asBefore(Project project, LexicalIssue issue) {
		Long current = ignoreOn(issue).getId();
		List<Long> old = jdbc.queryForList("SELECT DISTINCT p.id FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id"
				+ " JOIN annotations a ON a.id = pi.issue_id"
				+ " WHERE p.text = ? AND a.grouping_object_id = ?", Long.class, IGNORE_WORD,
				project.getId());
		if (old.isEmpty()) {
			old = List.of(current);
			jdbc.update("UPDATE positions SET text = ? WHERE id = ?", IGNORE_WORD, current);
		} else if (!old.contains(current)) {
			jdbc.update("UPDATE position_issue SET position_id = ? WHERE position_id = ?"
					+ " AND issue_id = ?", old.get(0), current, issue.getId());
			jdbc.update("DELETE FROM positions WHERE id = ? AND id NOT IN"
					+ " (SELECT position_id FROM position_issue)", current);
		}
		assertThat(old).as("a project has one").hasSize(1);
		LexicalIssue before = lexicalIssues(goalOf(issue)).stream()
				.filter(each -> each.getId().equals(issue.getId())).findFirst().orElseThrow();
		assertThat(positionsOf(before)).containsExactly(IGNORE_WORD);
		return before;
	}

	/** As every position is after an import. */
	private void writtenByAPerson(Position position) {
		jdbc.update("UPDATE positions SET created_by_id = ? WHERE id = ?", projectUser().getId(),
				position.getId());
	}

	/** Makes the goal's issue one that 1.x made about the whole text: no source and no finding. */
	private LexicalIssue aboutTheWholeText(Project project, Goal goal) {
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		assertThat(jdbc.update("DELETE FROM assistant_findings WHERE applied_annotation_id = ?",
				issue.getId())).isEqualTo(1);
		jdbc.update("UPDATE annotations SET source = NULL, assistant_idempotency_key = NULL,"
				+ " text = CONCAT('The text \"', (SELECT text FROM goals WHERE id = ?), '\" in the Text"
				+ " is complex and may be hard to understand.') WHERE id = ?", goal.getId(),
				issue.getId());
		assertThat(sentenceIssue(goal).getText()).contains("\"Members book a drill. Although ");
		return sentenceIssue(goal);
	}

	/** The goal's sentence issue, resolved by a person with the old position. */
	private LexicalIssue ignoredBefore(Project project, Goal goal) throws Exception {
		LexicalIssue issue = asBefore(project, sentenceIssue(goal));
		resolve(issue, ignoreOn(issue), goal, projectUser());
		assertThat(ignoredFindingStore.list(project.getId())).hasSize(1);
		return sentenceIssue(goal);
	}

	/** One issue for the sentence, still resolved, with the position it was resolved with. */
	private void assertIgnoredWithTheOldPosition(Goal goal) {
		assertThat(sentenceIssues(goal)).as("not raised again").hasSize(1);
		LexicalIssue issue = sentenceIssue(goal);
		assertThat(issue.isResolved()).isTrue();
		assertThat(positionsOf(issue)).containsExactly(IGNORE_WORD);
		assertThat(wordIssue(goal).isResolved()).as("the word wasn't ignored").isFalse();
	}

	/** The issue is there and open, today's position is its only one, and the argument is under it. */
	private void assertOpenWithTheArgument(Goal goal, Long issueId, String argument) {
		assertThat(sentenceIssues(goal)).filteredOn(issue -> issueId.equals(issue.getId()))
				.singleElement().satisfies(issue -> {
					assertThat(issue.isResolved()).isFalse();
					assertThat(positionsOf(issue)).containsExactly(IGNORE_SENTENCE);
					assertThat(argumentsUnder(ignoreOn(issue).getId())).containsExactly(argument);
				});
	}

	protected void argue(Position position, String text) throws Exception {
		EditArgumentCommand command = getAnnotationCommandFactory().newEditArgumentCommand();
		command.setEditedBy(projectUser());
		command.setPosition(getAnnotationRepository().get(position));
		command.setText(text);
		command.setSupportLevelName(ArgumentPositionSupportLevel.For.name());
		getCommandHandler().execute(command);
	}

	private Goal copyOf(Goal goal) throws Exception {
		CopyGoalCommand copy = getProjectCommandFactory().newCopyGoalCommand();
		copy.setEditedBy(projectUser());
		copy.setOriginalGoal(getProjectRepository().findById(Goal.class, goal.getId()));
		copy.setNewGoalName("Copy " + stamp());
		return getCommandHandler().execute(copy).getNewGoal();
	}

	/** Takes a baseline, restores it over its project, and returns the goal that the restore made. */
	private Goal restoreOver(Project project, Goal goal) throws Exception {
		RestoreBaselineOverProjectCommand restore = getProjectCommandFactory()
				.newRestoreBaselineOverProjectCommand();
		restore.setEditedBy(projectUser());
		restore.setProject(getProjectRepository().get(project));
		restore.setBaselineId(takeBaseline(project));
		restore.setRestoreParts(Set.of());
		getCommandHandler().execute(restore);
		Goal restored = onlyGoal(project);
		assertThat(restored.getId()).as("the restore made it again").isNotEqualTo(goal.getId());
		return restored;
	}

	private Long takeBaseline(Project project) throws Exception {
		CreateBaselineCommand command = getProjectCommandFactory().newCreateBaselineCommand();
		command.setEditedBy(projectUser());
		command.setProject(getProjectRepository().get(project));
		command.setName("Before the move");
		return getCommandHandler().execute(command).getBaseline().getId();
	}

	private String export(Project project) throws Exception {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		ExportProjectCommand command = getProjectCommandFactory().newExportProjectCommand();
		command.setProject(getProjectRepository().get(project));
		command.setOutputStream(out);
		getCommandHandler().execute(command);
		return out.toString(StandardCharsets.UTF_8);
	}

	/**
	 * The export in the form of 1.x: plain positions, and no record of what was ignored. The issues
	 * in it are of today. {@link ComplexSentenceSampleIT} has some that 1.x made.
	 */
	private static String as1x(String xml) {
		String old = xml.replaceAll("<(/?)ignorePosition\\b", "<$1position")
				.replaceAll("(?s)<ignoredFindings>.*</ignoredFindings>|<ignoredFindings/>", "");
		assertThat(old).contains(IGNORE_WORD).doesNotContain("ignorePosition", "ignoredFinding");
		return old;
	}

	private Project importProject(String xml) throws Exception {
		ImportProjectCommand command = getProjectCommandFactory().newImportProjectCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(projectUser());
		command.setName("Imported " + stamp());
		command.setInputStream(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
		return getCommandHandler().execute(command).getProject();
	}

	private Goal onlyGoal(Project project) {
		Long goalId = jdbc.queryForObject("SELECT id FROM goals WHERE projectordomain_id = ?",
				Long.class, project.getId());
		return getProjectRepository().findById(Goal.class, goalId);
	}

	// ---- reads ----------------------------------------------------------------------------

	protected List<LexicalIssue> sentenceIssues(Goal goal) {
		return lexicalIssues(goal.getId()).stream()
				.filter(issue -> issue.getText().contains("is complex")).toList();
	}

	protected LexicalIssue sentenceIssue(Goal goal) {
		assertThat(sentenceIssues(goal)).hasSize(1);
		return sentenceIssues(goal).get(0);
	}

	protected LexicalIssue wordIssue(Goal goal) {
		return lexicalIssues(goal.getId()).stream().filter(issue -> WORD.equals(issue.getWord()))
				.findFirst().orElseThrow(() -> new AssertionError("no issue for " + WORD));
	}

	protected static List<String> positionsOf(Issue issue) {
		return issue.getPositions().stream().map(Position::getText).toList();
	}

	/** The issue's ignore position, by type. Bulk Ignore skips an issue that has two. */
	protected Position ignoreOn(Issue issue) {
		List<Position> ignores = issue.getPositions().stream().filter(position -> "IgnorePosition"
				.equals(com.rreganjr.requel.annotation.impl.PositionTypes.typeNameOf(position)))
				.toList();
		assertThat(ignores).as("ignore positions of issue " + issue.getId()).hasSize(1);
		return ignores.get(0);
	}

	private Long goalOf(Issue issue) {
		return jdbc.queryForObject("SELECT goal_impl_id FROM goals_annotations"
				+ " WHERE annotations_id = ?", Long.class, issue.getId());
	}

	/** Who wrote each argument, when, on which level, and its text. */
	private List<String> argumentsInFull(Long positionId) {
		return jdbc.queryForList("SELECT CONCAT(u.username, ' | ', a.date_created, ' | ',"
				+ " a.support_level, ' | ', a.text) AS line FROM arguments a"
				+ " JOIN users u ON u.id = a.created_by_id WHERE a.position_id = ? ORDER BY line",
				String.class, positionId);
	}

	protected List<String> argumentsUnder(Long positionId) {
		return jdbc.queryForList("SELECT text FROM arguments WHERE position_id = ?", String.class,
				positionId);
	}

	protected int rowsIn(String table, Long id) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE id = ?", Integer.class,
				id);
	}

	// ---- stand-ins ------------------------------------------------------------------------

	/** Ends a sentence at a full stop and a space. */
	private static NLPProcessorFactory parser() {
		NLPProcessor<Integer> depth = text -> text.getText().startsWith("Although") ? 99 : 1;
		NLPProcessorFactory factory = mock(NLPProcessorFactory.class);
		when(factory.getConstituentTreeDepthFinder()).thenReturn(depth);
		when(factory.processText(anyString())).thenAnswer(call -> parsed(call.getArgument(0)));
		when(factory.createNLPText(anyString())).thenAnswer(call -> parsed(call.getArgument(0)));
		when(factory.getSentencizer()).thenReturn(text -> text);
		return factory;
	}

	private static NLPText parsed(String text) {
		List<String> sentences = List.of(text.split("(?<=\\.) "));
		NLPText parsed = mock(NLPText.class);
		when(parsed.getText()).thenReturn(text);
		when(parsed.is(sentences.size() > 1 ? GrammaticalStructureLevel.PARAGRAPH
				: GrammaticalStructureLevel.SENTENCE)).thenReturn(true);
		if (sentences.size() > 1) {
			List<NLPText> children = sentences.stream().map(ComplexSentenceIgnoreIT::parsed).toList();
			when(parsed.getChildren()).thenReturn(children);
		}
		return parsed;
	}

	/** Reports {@link #WORD} as the spelling check does, which needs the dictionary. */
	private static final class WordAssistant implements RequelAssistant<Goal> {
		@Override
		public String assistantId() {
			return SPELLING;
		}

		@Override
		public Class<Goal> targetType() {
			return Goal.class;
		}

		@Override
		public AssistantResult analyze(AssistantContext context, Goal goal) {
			AssistantResult.Builder result = AssistantResult.builder().assistantId(SPELLING)
					.runId(context.runId()).summary("Spelling analysis");
			if (!goal.getText().contains(WORD)) {
				return result.build();
			}
			EntityRef target = EntityRef.of("Goal", goal.getId());
			String key = SPELLING + ":Goal:" + goal.getId() + ":unknown-word:Text:" + WORD;
			return result
					.annotationAction(new AnnotationAction(key,
							AnnotationAction.ActionType.CREATE_OR_UPDATE_ISSUE, target, null,
							"The word \"" + WORD + "\" in the Text is not recognized and may be"
									+ " spelled incorrectly.", null, null, List.of(),
							Map.of("kind", "LEXICAL", "word", WORD, "annotatableEntityPropertyName",
									"Text", "mustResolve", Boolean.FALSE, "findingType",
									"unknown-word")))
					.annotationAction(new AnnotationAction(key + ":ignore",
							AnnotationAction.ActionType.CREATE_OR_UPDATE_POSITION, null, key,
							IGNORE_WORD, null, null, List.of(), Map.of("kind", "IGNORE")))
					.build();
		}
	}
}
