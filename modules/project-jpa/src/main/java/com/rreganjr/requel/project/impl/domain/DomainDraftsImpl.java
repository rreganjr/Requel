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

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.domain.format.DomainChanges;
import com.rreganjr.requel.domain.format.DomainContent;
import com.rreganjr.requel.domain.format.DomainContent.Option;
import com.rreganjr.requel.domain.format.DomainContent.Question;
import com.rreganjr.requel.domain.format.DomainContentCheck;
import com.rreganjr.requel.domain.format.DomainContentProblem;
import com.rreganjr.requel.domain.format.DomainDocument;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainDraftConflictException;
import com.rreganjr.requel.project.DomainDrafts;
import com.rreganjr.requel.project.DomainLoadResult;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.InvalidDomainFileException;
import com.rreganjr.requel.project.impl.DomainDraftImpl;
import com.rreganjr.requel.user.impl.UserImpl;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/** @see DomainDrafts */
@Component("domainDrafts")
@Transactional(propagation = Propagation.REQUIRED)
public class DomainDraftsImpl implements DomainDrafts {

	private static final SecureRandom RANDOM = new SecureRandom();

	private final DomainRepository domainRepository;
	private final DomainExporter exporter;
	private final DomainLoader loader;

	@PersistenceContext
	private EntityManager entityManager;

	public DomainDraftsImpl(DomainRepository domainRepository, DomainExporter exporter, DomainLoader loader) {
		this.domainRepository = domainRepository;
		this.exporter = exporter;
		this.loader = loader;
	}

	/** An answer and its question, as one version words them. */
	private record Worded(String question, Option option) {

		boolean saysTheSame(Worded other) {
			return words(question).equals(words(other.question())) && words(option.text()).equals(words(other.option().text()));
		}
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Draft read(String domainKey) {
		Domain domain = domain(domainKey);
		DomainDraftImpl draft = find(domainKey).orElse(null);
		return draft(domain, draft, draft == null ? exporter.export(domain) : document(draft));
	}

	@Override
	public Draft save(String domainKey, String revision, int baseVersion, DomainContent content, User by) {
		Domain domain = domain(domainKey);
		DomainDraftImpl draft = find(domainKey).orElse(null);
		DomainDocument document;
		if (draft != null) {
			check(draft, revision);
			document = document(draft);
		} else {
			if (revision != null) {
				throw stale();
			}
			if (baseVersion != domain.getDomainVersion()) {
				throw DomainDraftConflictException.outdated(domain.getName(), baseVersion, domain.getDomainVersion());
			}
			draft = new DomainDraftImpl(domainKey, baseVersion);
			document = exporter.export(domain);
		}
		document.apply(content);
		write(draft, document, by);
		return draft(domain, draft, document);
	}

	@Override
	public void discard(String domainKey, String revision) {
		DomainDraftImpl draft = existing(domainKey, revision);
		entityManager.remove(draft);
		entityManager.flush();
	}

	@Override
	public Draft rebase(String domainKey, String revision, int version, User by) {
		DomainDraftImpl draft = existing(domainKey, revision);
		Domain domain = domain(domainKey);
		if (version != domain.getDomainVersion()) {
			throw DomainDraftConflictException.outdated(domain.getName(), version, domain.getDomainVersion());
		}
		DomainDocument document = document(draft);
		draft.setBaseVersion(version);
		write(draft, document, by);
		return draft(domain, draft, document);
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRED, readOnly = true)
	public Review review(String domainKey) {
		Domain domain = domain(domainKey);
		DomainContent loaded = exporter.export(domain).content();
		DomainDraftImpl draft = find(domainKey).orElse(null);
		DomainDocument document = draft == null ? exporter.export(domain) : document(draft);
		DomainContent content = document.content();
		return new Review(draft(domain, draft, document), DomainChanges.between(loaded, content),
				affected(domainKey, loaded, content));
	}

	@Override
	public DomainLoadResult publish(String domainKey, String revision, Map<String, Decision> decisions, User by) {
		DomainDraftImpl draft = existing(domainKey, revision);
		Domain domain = domain(domainKey);
		int loadedVersion = domain.getDomainVersion();
		if (draft.getBaseVersion() != loadedVersion) {
			throw DomainDraftConflictException.outdated(domain.getName(), draft.getBaseVersion(), loadedVersion);
		}
		DomainDocument document = document(draft);
		List<DomainContentProblem> problems = problems(domain, document);
		if (!problems.isEmpty()) {
			throw new InvalidDomainFileException(problems.stream().map(DomainContentProblem::message).toList());
		}
		List<String> retired = new ArrayList<>();
		for (AffectedAnswer answer : affected(domainKey, exporter.export(domain).content(), document.content())) {
			Decision decision = decisions == null ? null : decisions.get(answer.ref());
			if (decision == null || (decision == Decision.KEEP && !answer.canKeep())) {
				throw DomainDraftConflictException.undecided(answer.answer());
			}
			if (decision == Decision.RETIRE && answer.canKeep()) {
				retired.add(answer.ref());
			}
		}
		if (!retired.isEmpty()) {
			// under a new id it is another answer, and the open questions no longer find theirs
			DomainContent content = document.content();
			document.apply(new DomainContent(content.name(), content.description(), content.items(),
					withNewIds(content.questions(), retired)));
		}
		document.setVersion(loadedVersion + 1);
		DomainLoadResult result = loader.load(document.toXml(), by);
		if (result.outcome() != DomainLoadResult.Outcome.REPLACED) {
			throw DomainDraftConflictException.outdated(domain.getName(), loadedVersion, result.previousVersion());
		}
		entityManager.remove(draft);
		entityManager.flush();
		return result;
	}

	// ---- answers projects are asked about ----

	/**
	 * The answers this draft takes away or words differently that an open question offers. One the
	 * loaded version already lacks isn't this draft's doing.
	 */
	private List<AffectedAnswer> affected(String domainKey, DomainContent loaded, DomainContent content) {
		Map<String, Worded> before = answers(loaded);
		Map<String, Worded> after = answers(content);
		List<AffectedAnswer> affected = new ArrayList<>();
		for (Object[] row : openAnswers(domainKey)) {
			String ref = (String) row[0];
			Worded was = before.get(ref);
			Worded is = after.get(ref);
			if (was == null || (is != null && was.saysTheSame(is))) {
				continue;
			}
			affected.add(new AffectedAnswer(ref, was.question(), was.option().text(), is == null ? null : is.question(),
					is == null ? null : is.option().text(), ((Number) row[1]).intValue(), ((Number) row[2]).intValue(),
					is != null && is.option().id() != null));
		}
		return affected;
	}

	/** Each answer open questions offer: its ref, how many offer it, and in how many projects. */
	@SuppressWarnings("unchecked")
	private List<Object[]> openAnswers(String domainKey) {
		return entityManager.createNativeQuery("SELECT p.domain_option_ref, COUNT(DISTINCT a.id),"
				+ " COUNT(DISTINCT a.grouping_object_id) FROM positions p"
				+ " JOIN position_issue pi ON pi.position_id = p.id JOIN annotations a ON a.id = pi.issue_id"
				+ " WHERE p.domain_key = :key AND p.domain_option_ref IS NOT NULL AND a.resolved_by_position_id IS NULL"
				+ " GROUP BY p.domain_option_ref ORDER BY MIN(p.id)").setParameter("key", domainKey).getResultList();
	}

	private static Map<String, Worded> answers(DomainContent content) {
		Map<String, Worded> answers = new LinkedHashMap<>();
		for (Question question : content.allQuestions()) {
			question.options().forEach(option -> answers.put(option.ref(), new Worded(question.text(), option)));
		}
		return answers;
	}

	private static List<Question> withNewIds(List<Question> questions, List<String> retired) {
		return questions.stream().map(question -> new Question(question.id(), question.text(), question.severity(),
				question.options().stream().map(option -> new Option(
						retired.contains(option.ref()) ? "answer-" + Long.toString(RANDOM.nextLong() >>> 1, 36) : option.id(),
						null, option.text(), option.adds(), withNewIds(option.questions(), retired))).toList(),
				question.openText())).toList();
	}

	private static String words(String text) {
		return text == null ? "" : text.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
	}

	// ---- the draft ----

	private Draft draft(Domain domain, DomainDraftImpl draft, DomainDocument document) {
		return new Draft(domain.getKey(), draft == null ? null : revision(draft),
				draft == null ? domain.getDomainVersion() : draft.getBaseVersion(), domain.getDomainVersion(),
				domain.getName(), document.content(), draft == null ? null : draft.getUpdatedAt(),
				draft == null ? null : draft.getUpdatedBy(), problems(domain, document));
	}

	private List<DomainContentProblem> problems(Domain domain, DomainDocument document) {
		List<DomainContentProblem> problems = new ArrayList<>();
		String name = document.content().name();
		if (name == null) {
			problems.add(new DomainContentProblem("The domain has no name.", null, null));
		} else if (domainRepository.findDomains().stream()
				.anyMatch(other -> !other.getKey().equals(domain.getKey()) && other.getName().equalsIgnoreCase(name))) {
			problems.add(new DomainContentProblem("Another domain is already named \"" + name + "\".", null, null));
		}
		problems.addAll(DomainContentCheck.check(document));
		return problems;
	}

	private Domain domain(String domainKey) {
		return domainRepository.findDomainByKey(domainKey)
				.orElseThrow(() -> new IllegalArgumentException("No domain has the key '" + domainKey + "'."));
	}

	private Optional<DomainDraftImpl> find(String domainKey) {
		return entityManager.createQuery("select d from DomainDraftImpl d where d.domainKey = :key", DomainDraftImpl.class)
				.setParameter("key", domainKey).getResultStream().findFirst();
	}

	private DomainDraftImpl existing(String domainKey, String revision) {
		DomainDraftImpl draft = find(domainKey).orElseThrow(DomainDraftsImpl::stale);
		check(draft, revision);
		return draft;
	}

	private static void check(DomainDraftImpl draft, String revision) {
		if (!revision(draft).equals(revision)) {
			throw stale();
		}
	}

	/** With the draft's own id: the count alone would match again in the next draft of the domain. */
	private static String revision(DomainDraftImpl draft) {
		return draft.getId() + "-" + draft.getRevision();
	}

	private static RuntimeException stale() {
		return EntityLockException.staleEntity(null, null, EntityExceptionActionType.Updating);
	}

	private static DomainDocument document(DomainDraftImpl draft) {
		return DomainDocument.parse(draft.getContent().getBytes(StandardCharsets.UTF_8));
	}

	private void write(DomainDraftImpl draft, DomainDocument document, User by) {
		draft.write(new String(document.toXml(), StandardCharsets.UTF_8),
				by == null ? null : entityManager.find(UserImpl.class, by.getId()));
		if (draft.getId() == null) {
			entityManager.persist(draft);
		}
		entityManager.flush();
	}
}
