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
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainBundleMember.DomainEntityType;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.TextEntity;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntitiesDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntityDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainOptionDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainQuestionDto;
import com.rreganjr.requel.service.api.dto.DomainSummaryDto;
import com.rreganjr.requel.tagging.Tag;
import com.rreganjr.requel.tagging.TagRepository;

/**
 * #514: domain reads. A domain's base set is its entities in no option's bundle; steps come with
 * their scenarios and aren't listed on their own.
 */
@Service
@Transactional(readOnly = true)
public class DomainQueryService {

	/** The tagging registry's names for the taggable types. */
	private static final Map<DomainEntityType, String> TAGGABLE = Map.of(DomainEntityType.GOAL,
			"Goal", DomainEntityType.ACTOR, "Actor", DomainEntityType.STORY, "Story",
			DomainEntityType.USE_CASE, "UseCase", DomainEntityType.SCENARIO, "Scenario");

	private final DomainRepository domainRepository;
	private final ObjectProvider<TagRepository> tagRepository;

	public DomainQueryService(DomainRepository domainRepository,
			ObjectProvider<TagRepository> tagRepository) {
		this.domainRepository = domainRepository;
		this.tagRepository = tagRepository;
	}

	public List<DomainSummaryDto> listDomains() {
		List<DomainSummaryDto> domains = new ArrayList<>();
		for (Domain domain : domainRepository.findDomains()) {
			domains.add(new DomainSummaryDto(domain.getKey(), domain.getName(), domain.getText(),
					domain.getDomainVersion(), entities(domain).size(), domain.getQuestions().size()));
		}
		return domains;
	}

	public DomainDto getDomain(String key) {
		Domain domain = domainRepository.findDomainByKey(key)
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
						"No domain has the key '" + key + "'."));
		Set<String> bundled = new HashSet<>();
		for (DomainQuestion question : domain.getQuestions()) {
			for (DomainOption option : question.getOptions()) {
				for (DomainBundleMember member : option.getBundle()) {
					bundled.add(member.entityType() + ":" + member.entityId());
				}
			}
		}
		List<ProjectOrDomainEntity> base = new ArrayList<>();
		for (ProjectOrDomainEntity entity : entities(domain)) {
			String id = DomainEntityType.of(entity).orElseThrow() + ":" + entity.getId();
			if (!bundled.contains(id)) {
				base.add(entity);
			}
		}
		List<DomainQuestionDto> questions = new ArrayList<>();
		for (DomainQuestion question : domain.getTopLevelQuestions()) {
			questions.add(question(domain, question));
		}
		return new DomainDto(domain.getKey(), domain.getName(), domain.getText(),
				domain.getDomainVersion(), group(base), questions);
	}

	/** The entities a bundle can hold: everything in the domain but steps. */
	private static List<ProjectOrDomainEntity> entities(Domain domain) {
		List<ProjectOrDomainEntity> entities = new ArrayList<>();
		entities.addAll(domain.getGoals());
		entities.addAll(domain.getActors());
		entities.addAll(domain.getStories());
		entities.addAll(domain.getUseCases());
		entities.addAll(domain.getScenarios());
		entities.addAll(domain.getGlossaryTerms());
		return entities;
	}

	private DomainQuestionDto question(Domain domain, DomainQuestion question) {
		List<DomainOptionDto> options = new ArrayList<>();
		for (DomainOption option : question.getOptions()) {
			List<ProjectOrDomainEntity> adds = new ArrayList<>();
			for (DomainBundleMember member : option.getBundle()) {
				domainRepository.findBundleMember(domain, member).ifPresent(adds::add);
			}
			List<DomainQuestionDto> raised = new ArrayList<>();
			for (DomainQuestion child : option.getRaisedQuestions()) {
				raised.add(question(domain, child));
			}
			options.add(new DomainOptionDto(option.getId(), option.getText(), group(adds), raised));
		}
		return new DomainQuestionDto(question.getId(), question.getText(),
				question.getSeverity().name(), options);
	}

	private DomainEntitiesDto group(List<ProjectOrDomainEntity> entities) {
		List<DomainEntityDto> goals = new ArrayList<>();
		List<DomainEntityDto> actors = new ArrayList<>();
		List<DomainEntityDto> stories = new ArrayList<>();
		List<DomainEntityDto> useCases = new ArrayList<>();
		List<DomainEntityDto> scenarios = new ArrayList<>();
		List<DomainEntityDto> terms = new ArrayList<>();
		for (ProjectOrDomainEntity entity : entities) {
			DomainEntityDto dto = entity(entity);
			if (entity instanceof Goal) {
				goals.add(dto);
			} else if (entity instanceof Actor) {
				actors.add(dto);
			} else if (entity instanceof Story) {
				stories.add(dto);
			} else if (entity instanceof UseCase) {
				useCases.add(dto);
			} else if (entity instanceof Scenario) {
				scenarios.add(dto);
			} else if (entity instanceof GlossaryTerm) {
				terms.add(dto);
			}
		}
		for (List<DomainEntityDto> list : List.of(goals, actors, stories, useCases, scenarios, terms)) {
			list.sort(Comparator.comparing(DomainEntityDto::name, String.CASE_INSENSITIVE_ORDER));
		}
		return new DomainEntitiesDto(goals, actors, stories, useCases, scenarios, terms);
	}

	private DomainEntityDto entity(ProjectOrDomainEntity entity) {
		DomainEntityType type = DomainEntityType.of(entity).orElseThrow();
		String text = null;
		if (entity instanceof TextEntity textEntity) {
			text = textEntity.getText();
		} else if (entity instanceof GlossaryTerm term) {
			text = term.getText();
		}
		List<String> steps = new ArrayList<>();
		if (entity instanceof Scenario scenario) {
			for (Step step : scenario.getSteps()) {
				steps.add(step.getName());
			}
		}
		return new DomainEntityDto(entity.getId(), type.name(), entity.getName(), text,
				tags(type, entity.getId()), steps);
	}

	private List<String> tags(DomainEntityType type, Long id) {
		String taggableType = TAGGABLE.get(type);
		TagRepository tags = tagRepository.getIfAvailable();
		if (taggableType == null || tags == null) {
			return List.of();
		}
		List<String> tokens = new ArrayList<>();
		for (Tag tag : tags.findTagsOnEntity(taggableType, id)) {
			tokens.add(tag.getCategory() == null ? tag.getValue()
					: tag.getCategory() + ":" + tag.getValue());
		}
		tokens.sort(null);
		return tokens;
	}
}
