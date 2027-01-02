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

import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.EntityManager;

import org.hibernate.Hibernate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;

import com.rreganjr.requel.annotation.Annotatable;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.annotation.impl.LexicalIssue;
import com.rreganjr.requel.assistant.api.EntityRef;
import com.rreganjr.requel.assistant.core.AssistantProjectGate;
import com.rreganjr.requel.assistant.core.AssistantResultApplicator;
import com.rreganjr.requel.assistant.core.AssistantRunStore;
import com.rreganjr.requel.assistant.core.AssistantRunWorker;
import com.rreganjr.requel.assistant.core.AssistantTargetLoader;
import com.rreganjr.requel.assistant.core.SimpleAssistantRegistry;
import com.rreganjr.requel.assistant.core.persistence.AssistantRunEntity;
import com.rreganjr.requel.assistant.legacynlp.LexicalComplexityAssistant;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.command.AnalyzeProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;

/**
 * #706: the nine complex-sentence issues of the sample, with the real parser. The check of 1.x made
 * them. Six quote a text of several sentences, and today's check reports its sentences one at a
 * time, so it never reports those six again.
 * {@link ComplexSentenceIgnoreIT} has the small cases, on both databases.
 */
public class ComplexSentenceSampleIT extends AbstractLexicalAssistantTest {

	private static final String IGNORE_SENTENCE = "Ignore this sentence.";
	private static final String IGNORE_WORD = "Ignore this word.";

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
	private LexicalComplexityAssistant complexSentences;

	@BeforeEach
	void checkComplexSentencesOnly() throws Exception {
		ensureDictionaryLoaded();
		setAssistantRunWorker(new AssistantRunWorker(runStore,
				new SimpleAssistantRegistry(List.of(complexSentences)), applicator, targetLoaders,
				projectGate, transactionManager));
	}

	@Test
	void theOpenIssuesOfTheSampleAllGetTheNewPosition() throws Exception {
		Project sample = importSample();
		List<Long> old = ids(complexIssues(sample));
		assertThat(old).hasSize(9);

		// The second time there is nothing left to replace, and every issue has to stay.
		List<Long> first = ids(checkTheirElements(sample));
		assertThat(first).as("the sentences of some are reported too").hasSizeGreaterThan(9);
		List<LexicalIssue> second = checkTheirElements(sample);

		assertThat(ids(second)).containsExactlyElementsOf(first).containsAll(old);
		assertThat(second).allSatisfy(issue -> {
			assertThat(issue.isResolved()).isFalse();
			// 1.x also offered to add "null" to the dictionary, and that stays.
			assertThat(issue.getPositions()).extracting(Position::getText)
					.filteredOn(text -> text.startsWith("Ignore")).containsExactly(IGNORE_SENTENCE);
		});
	}

	@Test
	void nothingNewIsRaisedWhenTheIssuesOfTheSampleWereIgnored() throws Exception {
		Project sample = importSample();
		List<LexicalIssue> old = complexIssues(sample);
		assertThat(old).hasSize(9);
		for (LexicalIssue issue : old) {
			Position ignore = issue.getPositions().stream()
					.filter(position -> IGNORE_WORD.equals(position.getText())).findFirst().orElseThrow();
			resolve(issue, ignore, issue.getAnnotatables().iterator().next(), projectUser());
		}

		List<LexicalIssue> after = checkTheirElements(sample);

		assertThat(ids(after)).as("nothing new").isEqualTo(ids(old));
		assertThat(after).allSatisfy(issue -> assertThat(issue.isResolved()).isTrue());
	}

	private Project importSample() throws Exception {
		ImportProjectCommand command = getProjectCommandFactory().newImportProjectCommand();
		command.setAnalysisEnabled(false);
		command.setEditedBy(projectUser());
		command.setName("Sample " + stamp());
		try (InputStream xml = getClass().getClassLoader()
				.getResourceAsStream("doc/samples/Requel.xml")) {
			command.setInputStream(xml);
			return getCommandHandler().execute(command).getProject();
		}
	}

	/** Checks the elements that have a complex-sentence issue, and returns these issues after it. */
	private List<LexicalIssue> checkTheirElements(Project project) throws Exception {
		Set<EntityRef> elements = new LinkedHashSet<>();
		for (LexicalIssue issue : complexIssues(project)) {
			for (Annotatable annotatable : issue.getAnnotatables()) {
				ProjectOrDomainEntity element = (ProjectOrDomainEntity) Hibernate
						.unproxy(annotatable);
				elements.add(EntityRef.of(element.getProjectOrDomainEntityInterface().getSimpleName(),
						element.getId()));
			}
		}
		AnalyzeProjectCommand analyze = getProjectCommandFactory().newAnalyzeProjectCommand();
		analyze.setEditedBy(projectUser());
		analyze.setProject(getProjectRepository().get(project));
		getCommandHandler().execute(analyze);
		List<UUID> checked = new ArrayList<>();
		for (AssistantRunEntity run : assistantRunRepository.findAll()) {
			if (project.getId().equals(run.getProjectId()) && "QUEUED".equals(run.getStatus())
					&& elements.contains(EntityRef.of(run.getTargetType(), run.getTargetId()))) {
				assistantRunWorker.run(run.getRunId());
				checked.add(run.getRunId());
			}
		}
		assertThat(checked).as("one check of each element").hasSameSizeAs(elements);
		assertThat(assistantRunRepository.findAll()).filteredOn(run -> checked.contains(
				run.getRunId())).extracting(AssistantRunEntity::getStatus).containsOnly("SUCCEEDED");
		return complexIssues(project);
	}

	private static List<Long> ids(List<LexicalIssue> issues) {
		return issues.stream().map(LexicalIssue::getId).toList();
	}

	private List<LexicalIssue> complexIssues(Project project) {
		EntityManager em = entityManagerFactory.createEntityManager();
		try {
			List<LexicalIssue> issues = em.createQuery("select i from LexicalIssue i"
					+ " where i.text like '%is complex%' order by i.id", LexicalIssue.class)
					.getResultList().stream().filter(issue -> project.getId().equals(
							((Project) Hibernate.unproxy(issue.getGroupingObject())).getId()))
					.toList();
			// what the callers read after the entity manager is closed
			issues.forEach(issue -> {
				Hibernate.initialize(issue.getPositions());
				issue.getAnnotatables().forEach(Hibernate::unproxy);
			});
			return issues;
		} finally {
			em.close();
		}
	}
}
