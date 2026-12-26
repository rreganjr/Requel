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

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.AppliedDomain;
import com.rreganjr.requel.project.DomainApplier;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.service.api.dto.ProjectDomainDto;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainBundleMember.DomainEntityType;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.DomainRepository;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.NonUserStakeholder;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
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
			DomainEntityType.USE_CASE, "UseCase", DomainEntityType.SCENARIO, "Scenario",
			DomainEntityType.STAKEHOLDER, "NonUserStakeholder", DomainEntityType.SOLUTION_ELEMENT,
			"SolutionElement", DomainEntityType.MODEL_RELATIONSHIP, "ModelRelationship");

	private final DomainRepository domainRepository;
	private final ObjectProvider<DomainApplier> domainApplier;
	private final ObjectProvider<CurrentUserResolver> currentUser;
	private final ObjectProvider<TagRepository> tagRepository;

	public DomainQueryService(DomainRepository domainRepository,
			ObjectProvider<TagRepository> tagRepository, ObjectProvider<DomainApplier> domainApplier,
			ObjectProvider<CurrentUserResolver> currentUser) {
		this.domainRepository = domainRepository;
		this.tagRepository = tagRepository;
		this.domainApplier = domainApplier;
		this.currentUser = currentUser;
	}

	/**
	 * The loaded domains, by name. #516: a hidden domain is listed only for a system administrator.
	 */
	public List<DomainSummaryDto> listDomains() {
		boolean admin = isSystemAdmin();
		List<DomainSummaryDto> domains = new ArrayList<>();
		for (Domain domain : domainRepository.findDomains()) {
			if (domain.isHidden() && !admin) {
				continue;
			}
			domains.add(new DomainSummaryDto(domain.getKey(), domain.getName(), domain.getText(),
					domain.getDomainVersion(), entities(domain).size(), domain.getQuestions().size(),
					domain.isHidden(), domain.getBaseSet().size(), domain.getTopLevelQuestions().size()));
		}
		return domains;
	}

	/** #516: the domains a project has, with the version the server has loaded of each. */
	public List<ProjectDomainDto> projectDomains(Project project) {
		DomainApplier applier = domainApplier.getIfAvailable();
		if (applier == null) {
			return List.of();
		}
		List<ProjectDomainDto> result = new ArrayList<>();
		for (AppliedDomain applied : applier.appliedDomains(project)) {
			Domain loaded = domainRepository.findDomainByKey(applied.key()).orElse(null);
			result.add(new ProjectDomainDto(applied.key(), applied.name(), applied.version(),
					loaded == null ? null : loaded.getDomainVersion(),
					loaded != null && loaded.isHidden(),
					applied.appliedAt() == null ? null : applied.appliedAt().toInstant().toString(),
					applied.appliedBy() == null ? null : applied.appliedBy().getUsername()));
		}
		return result;
	}

	private boolean isSystemAdmin() {
		CurrentUserResolver resolver = currentUser.getIfAvailable();
		try {
			User user = resolver == null ? null : resolver.resolveOrNull();
			return user != null && user.hasRole(SystemAdminUserRole.class);
		} catch (RuntimeException e) {
			return false; // an unknown principal is not an administrator
		}
	}

	public DomainDto getDomain(String key) {
		Domain domain = domainRepository.findDomainByKey(key)
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
						"No domain has the key '" + key + "'."));
		// #516: the base set is the domain's own rule, so the read and AddDomain can't disagree; #644:
		// the list of domains counts it by the same rule
		List<ProjectOrDomainEntity> base = new ArrayList<>();
		for (DomainBundleMember member : domain.getBaseSet()) {
			domainRepository.findBundleMember(domain, member).ifPresent(base::add);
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
		entities.addAll(domain.getStakeholders());
		entities.addAll(domain.getSolutionElements());
		entities.addAll(domain.getModelRelationships());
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
			options.add(new DomainOptionDto(option.getId(), option.getText(), group(adds), raised,
					option.getOptionRef()));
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
		List<DomainEntityDto> stakeholders = new ArrayList<>();
		List<DomainEntityDto> elements = new ArrayList<>();
		List<DomainEntityDto> relationships = new ArrayList<>();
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
			} else if (entity instanceof NonUserStakeholder) {
				stakeholders.add(dto);
			} else if (entity instanceof SolutionElement) {
				elements.add(dto);
			} else if (entity instanceof ModelRelationship) {
				relationships.add(dto);
			}
		}
		for (List<DomainEntityDto> list : List.of(goals, actors, stories, useCases, scenarios, terms,
				stakeholders, elements, relationships)) {
			list.sort(Comparator.comparing(DomainEntityDto::name, String.CASE_INSENSITIVE_ORDER));
		}
		return new DomainEntitiesDto(goals, actors, stories, useCases, scenarios, terms, stakeholders,
				elements, relationships);
	}

	private DomainEntityDto entity(ProjectOrDomainEntity entity) {
		DomainEntityType type = DomainEntityType.of(entity).orElseThrow();
		String text = null;
		if (entity instanceof TextEntity textEntity) {
			text = textEntity.getText();
		} else if (entity instanceof GlossaryTerm term) {
			text = term.getText();
		} else if (entity instanceof NonUserStakeholder stakeholder) {
			text = stakeholder.getText();
		}
		List<String> steps = new ArrayList<>();
		if (entity instanceof Scenario scenario) {
			for (Step step : scenario.getSteps()) {
				steps.add(step.getName());
			}
		}
		String kind = null;
		String technology = null;
		String parent = null;
		if (entity instanceof Actor actor) {
			kind = actor.getChosenKind() == null ? null : actor.getChosenKind().name();
		} else if (entity instanceof SolutionElement element) {
			kind = element.getKind().name();
			technology = element.getTechnology();
			parent = element.getParent() == null ? null : element.getParent().getName();
		} else if (entity instanceof ModelRelationship relationship) {
			technology = relationship.getTechnology();
		}
		return new DomainEntityDto(entity.getId(), type.name(), entity.getName(), text,
				tags(type, entity.getId()), steps, kind, technology, parent);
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
