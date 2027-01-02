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
package com.rreganjr.requel.service.domain;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.rreganjr.requel.domain.format.DomainContent;
import com.rreganjr.requel.domain.format.DomainContent.Item;
import com.rreganjr.requel.domain.format.DomainContent.Option;
import com.rreganjr.requel.domain.format.DomainContent.Question;
import com.rreganjr.requel.domain.format.DomainContent.Step;
import com.rreganjr.requel.project.DomainDrafts;
import com.rreganjr.requel.project.DomainDrafts.Draft;
import com.rreganjr.requel.project.DomainDrafts.Review;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.service.api.dto.DomainDraftDto;
import com.rreganjr.requel.service.api.dto.DomainDraftReviewDto;
import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntityDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainOptionDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainQuestionDto;

/** #646: reads of domain drafts, for the administrators who edit them. */
@Service
@Transactional(readOnly = true)
public class DomainDraftQueryService {

	private final DomainDrafts drafts;
	private final DomainRepository domainRepository;
	private final DomainQueryService domains;

	public DomainDraftQueryService(DomainDrafts drafts, DomainRepository domainRepository, DomainQueryService domains) {
		this.drafts = drafts;
		this.domainRepository = domainRepository;
		this.domains = domains;
	}

	public DomainDraftDto draft(String key) {
		check(key);
		return toDto(drafts.read(key));
	}

	public DomainDraftReviewDto review(String key) {
		check(key);
		Review review = drafts.review(key);
		return new DomainDraftReviewDto(toDto(review.draft()), review.changes(), review.affected());
	}

	/** The draft as the domain's page would show it once published. */
	public DomainDto preview(String key) {
		check(key);
		Draft draft = drafts.read(key);
		DomainContent content = draft.content();
		Map<String, DomainEntityDto> items = items(content);
		Set<String> answerItems = content.answerItems();
		List<DomainEntityDto> starter = new ArrayList<>();
		items.forEach((id, item) -> {
			if (!answerItems.contains(id)) {
				starter.add(item);
			}
		});
		return new DomainDto(key, content.name() == null ? "" : content.name(), content.description(), draft.nextVersion(),
				DomainQueryService.byType(starter), questions(content.questions(), items, new long[1]));
	}

	private void check(String key) {
		if (!domains.isSystemAdmin()) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only a system administrator edits domains.");
		}
		if (domainRepository.findDomainByKey(key).isEmpty()) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No domain has the key '" + key + "'.");
		}
	}

	static DomainDraftDto toDto(Draft draft) {
		return new DomainDraftDto(draft.key(), draft.loadedName(), draft.revision(), draft.baseVersion(),
				draft.loadedVersion(), draft.nextVersion(),
				draft.updatedAt() == null ? null : draft.updatedAt().toInstant().toString(),
				draft.updatedBy() == null ? null : draft.updatedBy().getUsername(), draft.content(), draft.problems());
	}

	/** Each item by its id in the file, numbered, since it has no database id yet. */
	private static Map<String, DomainEntityDto> items(DomainContent content) {
		Map<String, String> names = new HashMap<>();
		content.items().forEach(item -> names.put(item.id(), item.name() == null ? "" : item.name()));
		Map<String, DomainEntityDto> items = new java.util.LinkedHashMap<>();
		for (Item item : content.items()) {
			String name = DomainContent.MODEL_RELATIONSHIP.equals(item.type())
					? names.getOrDefault(item.from(), "?") + " → " + names.getOrDefault(item.to(), "?")
					: names.get(item.id());
			items.put(item.id(), new DomainEntityDto((long) items.size() + 1, item.type(), name, item.text(),
					item.tags().stream().sorted().toList(), item.steps().stream().map(step -> stepName(step, names)).toList(),
					item.kind(), item.technology(), item.parent() == null ? null : names.get(item.parent()),
					scenarios(item, names)));
		}
		return items;
	}

	/** #720: a use case's; the first it lists is its main one. */
	private static List<String> scenarios(Item item, Map<String, String> names) {
		if (!DomainContent.USE_CASE.equals(item.type()) || item.scenarios().isEmpty()) {
			return List.of();
		}
		List<String> scenarios = item.scenarios().stream().map(id -> names.getOrDefault(id, "")).toList();
		return DomainQueryService.scenarios(scenarios.get(0), scenarios.stream().skip(1));
	}

	private static String stepName(Step step, Map<String, String> names) {
		String name = step.scenario() ? names.get(step.id()) : step.name();
		return name == null ? "" : name;
	}

	private static List<DomainQuestionDto> questions(List<Question> questions, Map<String, DomainEntityDto> items,
			long[] last) {
		List<DomainQuestionDto> dtos = new ArrayList<>();
		for (Question question : questions) {
			long id = ++last[0];
			List<DomainOptionDto> options = new ArrayList<>();
			for (Option option : question.options()) {
				options.add(new DomainOptionDto(++last[0], option.text() == null ? "" : option.text(),
						DomainQueryService.byType(option.adds().stream().map(items::get).filter(java.util.Objects::nonNull).toList()),
						questions(option.questions(), items, last), option.ref()));
			}
			dtos.add(new DomainQuestionDto(id, question.text() == null ? "" : question.text(),
					question.severity() == null ? "MEDIUM" : question.severity(), options, question.openText() != null,
					question.openText() == null ? null : question.openText().fills()));
		}
		return dtos;
	}
}
