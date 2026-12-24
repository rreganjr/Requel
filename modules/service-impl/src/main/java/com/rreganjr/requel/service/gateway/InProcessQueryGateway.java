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
package com.rreganjr.requel.service.gateway;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import com.rreganjr.requel.annotation.IssueSeverity;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.service.api.dto.ActorDto;
import com.rreganjr.requel.service.api.dto.AnnotationsDto;
import com.rreganjr.requel.service.api.dto.EntityReferenceDto;
import com.rreganjr.requel.service.api.dto.ProjectSearchPageDto;
import com.rreganjr.requel.service.api.dto.ProjectSearchResultDto;
import com.rreganjr.requel.service.api.dto.GlossaryTermDto;
import com.rreganjr.requel.service.api.dto.GoalDto;
import com.rreganjr.requel.service.api.dto.GoalRelationDto;
import com.rreganjr.requel.service.api.dto.OpenIssueDto;
import com.rreganjr.requel.service.api.dto.ProjectDto;
import com.rreganjr.requel.service.api.dto.ProjectTreeNodeDto;
import com.rreganjr.requel.service.api.dto.ScenarioDto;
import com.rreganjr.requel.service.api.dto.ServerInfoDto;
import com.rreganjr.requel.service.api.dto.StepDto;
import com.rreganjr.requel.service.api.dto.StoryDto;
import com.rreganjr.requel.service.api.dto.UseCaseDto;
import com.rreganjr.requel.service.query.AnnotationQueryController;
import com.rreganjr.requel.service.query.ProjectQueryController;

/**
 * In-process {@link QueryGateway}: the authorized, DTO-shaped read side of the gateway, backed by
 * the same query controllers the REST API uses. This is the canonical home for the read contract
 * the MCP server (and a future REST-backed client) consume — the mirror of
 * {@code InProcessCommandGateway} on the write side. Relocated from the mcp-server module so reads
 * and writes share one gateway-api contract (issue #69 Slice 4).
 */
@Component
public class InProcessQueryGateway implements QueryGateway {

	private final ProjectQueryController projectQueryController;
	private final AnnotationQueryController annotationQueryController;
	private final ServerInfoService serverInfoService;

	public InProcessQueryGateway(ProjectQueryController projectQueryController,
			AnnotationQueryController annotationQueryController,
			ServerInfoService serverInfoService) {
		this.projectQueryController = projectQueryController;
		this.annotationQueryController = annotationQueryController;
		this.serverInfoService = serverInfoService;
	}

	/** Issue #449: open to any signed-in caller; the gateway chains already require one. */
	@Override
	public ServerInfoDto getServerInfo() {
		return serverInfoService.current();
	}

	@Override
	public List<ProjectDto> listProjects() {
		return projectQueryController.listProjects();
	}

	@Override
	public ProjectDto getProject(String projectName) {
		return unwrap(projectQueryController.getProject(projectName), ProjectDto.class);
	}

	@Override
	public List<ProjectTreeNodeDto> getProjectTree(String projectName) {
		ResponseEntity<List<ProjectTreeNodeDto>> response = projectQueryController.getProjectTree(
				projectName);
		return unwrap(response);
	}

	@Override
	@SuppressWarnings("unchecked")
	public List<GlossaryTermDto> getGlossaryTerms(String projectName) {
		return (List<GlossaryTermDto>) unwrap(projectQueryController.listTerms(projectName));
	}

	@Override
	@SuppressWarnings("unchecked")
	public List<OpenIssueDto> getOpenIssues(String projectName,
			IssueSeverity minSeverity) {
		return (List<OpenIssueDto>) unwrap(projectQueryController.getOpenIssues(projectName,
				minSeverity));
	}

	@Override
	public AnnotationsDto getAnnotations(String projectName, String entityType, long entityId) {
		return unwrap(annotationQueryController.getAnnotations(projectName, entityType, entityId));
	}

	@Override
	public Object getEntity(String projectName, String entityType, long entityId) {
		String id = String.valueOf(entityId);
		ResponseEntity<?> response = switch (entityType) {
			case "Goal" -> projectQueryController.getGoal(projectName, id);
			case "Story" -> projectQueryController.getStory(projectName, id);
			case "Actor" -> projectQueryController.getActor(projectName, id);
			case "UseCase" -> projectQueryController.getUseCase(projectName, id);
			case "Scenario" -> projectQueryController.getScenario(projectName, id);
			case "GlossaryTerm" -> projectQueryController.getTerm(projectName, id);
			case "SolutionElement" -> projectQueryController.getSolutionElement(projectName, id); // #582
			case "ModelRelationship" -> projectQueryController.getModelRelationship(projectName, id); // #583
			default -> throw new IllegalArgumentException("Unsupported entity type: " + entityType);
		};
		return unwrap(response);
	}

	@Override
	public Map<String, List<EntityReferenceDto>> getEntityNeighbors(String projectName,
			String entityType, long entityId) {
		Object entity = getEntity(projectName, entityType, entityId);
		Map<String, List<EntityReferenceDto>> neighbors = new LinkedHashMap<>();
		if (entity instanceof GoalDto goal) {
			neighbors.put("relationsFromThisGoal", goalRelationRefs(goal.relationsFromThisGoal()));
			neighbors.put("relationsToThisGoal", goalRelationRefs(goal.relationsToThisGoal()));
			neighbors.put("referencedBy", nullToEmpty(goal.referencedBy()));
		} else if (entity instanceof StoryDto story) {
			neighbors.put("goals", nullToEmpty(story.goals()));
			neighbors.put("actors", nullToEmpty(story.actors()));
		} else if (entity instanceof ActorDto actor) {
			neighbors.put("goals", nullToEmpty(actor.goals()));
			neighbors.put("referencedByUseCases", nullToEmpty(actor.referencedByUseCases()));
			neighbors.put("referencedByStories", nullToEmpty(actor.referencedByStories()));
		} else if (entity instanceof UseCaseDto useCase) {
			neighbors.put("goals", refs("Goal", useCase.goals(), GoalDto::id, GoalDto::name, GoalDto::entityKey));
			neighbors.put("actors", refs("Actor", useCase.actors(), ActorDto::id, ActorDto::name, ActorDto::entityKey));
			neighbors.put("stories", refs("Story", useCase.stories(), StoryDto::id, StoryDto::name, StoryDto::entityKey));
			List<EntityReferenceDto> scenarios = new ArrayList<>();
			if (useCase.scenarioId() != null) {
				scenarios.add(new EntityReferenceDto("Scenario", useCase.scenarioId(),
						useCase.scenarioName(), useCase.scenarioKey()));
			}
			scenarios.addAll(refs("Scenario", useCase.additionalScenarios(), ScenarioDto::id,
					ScenarioDto::name, ScenarioDto::entityKey));
			neighbors.put("scenarios", scenarios);
		} else if (entity instanceof ScenarioDto scenario) {
			neighbors.put("steps", refs("Step", scenario.steps(), StepDto::id, StepDto::name, StepDto::entityKey));
		} else if (entity instanceof GlossaryTermDto term) {
			if (term.canonicalTermId() != null) {
				neighbors.put("canonicalTerm", List.of(new EntityReferenceDto("GlossaryTerm",
						term.canonicalTermId(), term.canonicalTermName(),
						term.canonicalTermKey())));
			}
			neighbors.put("alternateTerms", nullToEmpty(term.alternateTerms()));
			neighbors.put("referers", nullToEmpty(term.referers()));
		} else if (entity instanceof com.rreganjr.requel.service.api.dto.SolutionElementDto element) {
			// #582
			neighbors.put("parent", element.parent() == null ? List.of() : List.of(element.parent()));
			neighbors.put("children", nullToEmpty(element.children()));
		} else if (entity instanceof com.rreganjr.requel.service.api.dto.ModelRelationshipDto relationship) {
			// #583
			neighbors.put("from", relationship.from() == null ? List.of() : List.of(relationship.from()));
			neighbors.put("to", relationship.to() == null ? List.of() : List.of(relationship.to()));
			neighbors.put("useCases", nullToEmpty(relationship.useCases()));
		}
		return neighbors;
	}

	/** #504: the project search's page, as a plain list. */
	@Override
	public List<ProjectSearchResultDto> searchProjectEntities(String projectName, String query,
			String entityType, Integer offset, Integer limit) {
		return unwrap(projectQueryController.searchProject(projectName, query, entityType, offset,
				limit), ProjectSearchPageDto.class).results();
	}

	@Override
	public com.rreganjr.requel.service.api.dto.TraceabilityDto getTraceability(String projectName,
			String kinds) {
		ResponseEntity<?> response = projectQueryController.getTraceability(projectName, kinds);
		if (response.getStatusCode().value() == HttpStatus.BAD_REQUEST.value()
				&& response.getBody() instanceof Map<?, ?> body) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, String.valueOf(body.get("error")));
		}
		return unwrap(response, com.rreganjr.requel.service.api.dto.TraceabilityDto.class);
	}

	@Override
	public Map<String, Object> getProjectContext(String projectName,
			IssueSeverity minSeverity) {
		Map<String, Object> context = new LinkedHashMap<>();
		context.put("project", getProject(projectName));
		context.put("tree", getProjectTree(projectName));
		context.put("glossary", getGlossaryTerms(projectName));
		// #338: the filter narrows the open issues only.
		context.put("openIssues", getOpenIssues(projectName, minSeverity));
		return context;
	}

	private static List<EntityReferenceDto> nullToEmpty(List<EntityReferenceDto> refs) {
		return refs == null ? List.of() : refs;
	}

	private static List<EntityReferenceDto> goalRelationRefs(List<GoalRelationDto> relations) {
		if (relations == null) {
			return List.of();
		}
		List<EntityReferenceDto> refs = new ArrayList<>(relations.size());
		for (GoalRelationDto relation : relations) {
			refs.add(new EntityReferenceDto("Goal", relation.goalId(), relation.goalName(),
					relation.goalKey()));
		}
		return refs;
	}

	private static <T> List<EntityReferenceDto> refs(String entityType, List<T> items,
			Function<T, Long> idFn, Function<T, String> nameFn, Function<T, String> keyFn) {
		if (items == null) {
			return List.of();
		}
		List<EntityReferenceDto> refs = new ArrayList<>(items.size());
		for (T item : items) {
			refs.add(new EntityReferenceDto(entityType, idFn.apply(item), nameFn.apply(item),
					keyFn.apply(item)));
		}
		return refs;
	}

	private com.rreganjr.requel.service.query.ProvenanceQueryService provenanceQueryService;

	/** Issue #272: setter-injected so the two-argument constructor stays as it is. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setProvenanceQueryService(
			com.rreganjr.requel.service.query.ProvenanceQueryService provenanceQueryService) {
		this.provenanceQueryService = provenanceQueryService;
	}

	@Override
	public com.rreganjr.requel.service.api.dto.ExternalSourceDto getSource(String projectName,
			String system, String externalId) {
		return serviceRead(() -> requireProvenance()
				.getSource(projectName, system, externalId).orElse(null));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.SourceEntitiesDto findEntitiesBySource(
			String projectName, String system, String externalId, String fragment) {
		return serviceRead(() -> requireProvenance()
				.findEntitiesBySource(projectName, system, externalId, fragment).orElse(null));
	}

	@Override
	public List<com.rreganjr.requel.service.api.dto.EntitySourceLinkDto> getEntitySources(
			String projectName, String entityType, long entityId) {
		return serviceRead(() -> requireProvenance()
				.getEntitySources(projectName, entityType, entityId));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.ProjectSourcesDto listSources(String projectName) {
		return serviceRead(() -> requireProvenance().listSources(projectName));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.SourceComparisonDto compareSources(
			String projectName, String system, String externalId, String otherSystem,
			String otherExternalId) {
		return serviceRead(() -> requireProvenance().compareSources(projectName, system,
				externalId, otherSystem, otherExternalId));
	}

	/** #575; #577 the goal graph, around a goal given by id or key. */
	@Override
	public com.rreganjr.requel.service.api.dto.DiagramDto getDiagram(String projectName, String type,
			String useCase, Long scenarioId, String goal, Integer depth, String system, String format) {
		if (com.rreganjr.requel.service.api.dto.DiagramDto.CONTEXT.equals(type)
				|| com.rreganjr.requel.service.api.dto.DiagramDto.CONTAINER.equals(type)) {
			// #585: a C4 view of one system.
			if (system == null || system.isBlank()) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
						"A " + type + " view needs a system: its id or key (SE-...).");
			}
			ResponseEntity<?> response = projectQueryController.getC4View(projectName, system.trim(), type, format);
			if (response.getStatusCode().value() == 404 && response.getBody() instanceof Map<?, ?> body) {
				throw new ResponseStatusException(HttpStatus.NOT_FOUND, String.valueOf(body.get("error")));
			}
			return diagram(response);
		}
		if (com.rreganjr.requel.service.api.dto.DiagramDto.USE_CASES.equals(type)) {
			return diagram(projectQueryController.getUseCaseDiagram(projectName, format));
		}
		if (com.rreganjr.requel.service.api.dto.DiagramDto.GOALS.equals(type)) {
			Long goalId = goal == null || goal.isBlank() ? null
					: entityId(projectName, goal.trim(), "Goal", "goal", "goal", "GO");
			return diagram(projectQueryController.getGoalGraph(projectName, format, goalId, depth));
		}
		if (useCase == null || useCase.isBlank()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
					"A " + type + " diagram needs a use case: its id or key.");
		}
		return diagram(projectQueryController.getUseCaseScenarioDiagram(projectName,
				String.valueOf(useCaseId(projectName, useCase.trim())), type, format, scenarioId));
	}

	/** #575: a 400 keeps its message (unknown type or format), so the caller can fix the call. */
	private com.rreganjr.requel.service.api.dto.DiagramDto diagram(ResponseEntity<?> response) {
		if (response.getStatusCode().value() == 400 && response.getBody() instanceof Map<?, ?> body) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, String.valueOf(body.get("error")));
		}
		return unwrap(response, com.rreganjr.requel.service.api.dto.DiagramDto.class);
	}

	/** #575: a use case given by id, or by key (#542). */
	private Long useCaseId(String projectName, String useCase) {
		return entityId(projectName, useCase, "UseCase", "use case", "useCase", "UC");
	}

	/**
	 * An entity of one type given by id, or by key (#542). #614: a value that is neither (a name,
	 * a mistyped key) gets a message naming the argument and what it takes, not the by-key lookup's.
	 */
	private Long entityId(String projectName, String idOrKey, String entityType, String what,
			String argument, String keyPrefix) {
		java.util.Optional<Long> id = com.rreganjr.requel.project.EntityKeys.idOf(idOrKey);
		if (id.isPresent()) {
			return id.get();
		}
		EntityReferenceDto entity;
		try {
			entity = getEntityByKey(projectName, idOrKey);
		} catch (ResponseStatusException e) {
			if (e.getStatusCode().value() != 404) {
				throw e;
			}
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, notFoundMessage(what, idOrKey,
					projectName, argument, keyPrefix));
		}
		if (!entityType.equals(entity.entityType())) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
					idOrKey + " is a " + entity.entityType() + ", not a " + what + ".");
		}
		return entity.id();
	}

	/** #614: "No use case "X" in project "P": useCase takes the id or key (UC-...) of one of its use cases." */
	static String notFoundMessage(String what, String value, String projectName, String argument, String keyPrefix) {
		return "No " + what + " \"" + value + "\" in project \"" + projectName + "\": " + argument
				+ " takes the id or key (" + keyPrefix + "-...) of one of its " + what + "s.";
	}

	@Override
	public EntityReferenceDto getEntityByKey(String projectName, String key) {
		return unwrap(projectQueryController.getEntityByKey(projectName, key),
				EntityReferenceDto.class);
	}

	/**
	 * #496: a report generator's document. A generator that fails, a parameter that is not
	 * allowed and a generator that isn't there pass through with their messages (422, 400, 404).
	 */
	@Override
	public com.rreganjr.requel.service.api.dto.ReportOutputDto runReport(String projectName,
			String generator, java.util.Map<String, String> parameters) {
		java.util.Map<String, List<String>> given = new java.util.LinkedHashMap<>();
		if (parameters != null) {
			parameters.forEach((name, value) -> given.put(name, List.of(value == null ? "" : value)));
		}
		try {
			return projectQueryController.runReportOutput(projectName, generator, given);
		} catch (com.rreganjr.requel.project.exception.NoSuchProjectException e) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, e.getMessage(), e);
		} catch (com.rreganjr.platform.command.AuthorizationException e) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, e.getMessage(), e);
		} catch (RuntimeException e) {
			throw e;
		} catch (Exception e) {
			throw new IllegalStateException("The report could not be run: " + e.getMessage(), e);
		}
	}

	private com.rreganjr.requel.service.domain.DomainQueryService domainQueryService;

	/** #514: setter-injected, as the baseline reads are. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setDomainQueryService(
			com.rreganjr.requel.service.domain.DomainQueryService domainQueryService) {
		this.domainQueryService = domainQueryService;
	}

	@Override
	public List<com.rreganjr.requel.service.api.dto.DomainSummaryDto> listDomains() {
		return requireDomains().listDomains();
	}

	@Override
	public com.rreganjr.requel.service.api.dto.DomainDto getDomain(String key) {
		return requireDomains().getDomain(key);
	}

	private com.rreganjr.requel.service.domain.DomainQueryService requireDomains() {
		if (domainQueryService == null) {
			throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED,
					"domain reads are not available");
		}
		return domainQueryService;
	}

	private com.rreganjr.requel.service.baseline.BaselineQueryController baselineQueryController;

	/** #500: setter-injected, as the provenance service is. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setBaselineQueryController(
			com.rreganjr.requel.service.baseline.BaselineQueryController baselineQueryController) {
		this.baselineQueryController = baselineQueryController;
	}

	@Override
	@SuppressWarnings("unchecked")
	public List<com.rreganjr.requel.service.api.dto.BaselineDto> listBaselines(String projectName) {
		return (List<com.rreganjr.requel.service.api.dto.BaselineDto>) unwrap(
				requireBaselines().listBaselines(projectName));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.BaselineDiffDto diffBaselines(String projectName,
			Long from, String to) {
		if (from == null) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "from is required");
		}
		return unwrap(requireBaselines().diffBaselines(projectName, from,
				to == null || to.isBlank() ? "now" : to),
				com.rreganjr.requel.service.api.dto.BaselineDiffDto.class);
	}

	/** #649. */
	@Override
	public void exportBaselineHistory(String projectName, java.io.OutputStream out)
			throws java.io.IOException {
		try {
			requireBaselines().writeHistory(projectName, out);
		} catch (com.rreganjr.requel.project.exception.NoSuchProjectException e) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, e.getMessage());
		} catch (com.rreganjr.platform.command.AuthorizationException e) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, e.getMessage());
		}
	}

	private com.rreganjr.requel.service.docimport.DocumentImportQueryController documentImportQueryController;

	/** #503: setter-injected, as the baseline reads are. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setDocumentImportQueryController(
			com.rreganjr.requel.service.docimport.DocumentImportQueryController controller) {
		this.documentImportQueryController = controller;
	}

	@Override
	@SuppressWarnings("unchecked")
	public List<com.rreganjr.requel.service.api.dto.ImportSessionDto> listImportSessions(
			String projectName) {
		return (List<com.rreganjr.requel.service.api.dto.ImportSessionDto>) unwrap(
				requireDocumentImports().listImportSessions(projectName));
	}

	@Override
	public com.rreganjr.requel.service.api.dto.ImportSessionDto getImportSession(String projectName,
			Long sessionId) {
		if (sessionId == null) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "sessionId is required");
		}
		return unwrap(requireDocumentImports().getImportSession(projectName, sessionId),
				com.rreganjr.requel.service.api.dto.ImportSessionDto.class);
	}

	private com.rreganjr.requel.service.docimport.DocumentImportQueryController requireDocumentImports() {
		if (documentImportQueryController == null) {
			throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED,
					"document import reads are not available");
		}
		return documentImportQueryController;
	}

	private com.rreganjr.requel.service.baseline.BaselineQueryController requireBaselines() {
		if (baselineQueryController == null) {
			throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED,
					"baseline reads are not available");
		}
		return baselineQueryController;
	}

	private com.rreganjr.requel.service.query.ProjectContentQueryService projectContentQueryService;
	private com.rreganjr.requel.service.query.ProjectModelQueryService projectModelQueryService;

	/** Issue #274: setter-injected, as the provenance service is. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setProjectContentQueryService(
			com.rreganjr.requel.service.query.ProjectContentQueryService projectContentQueryService) {
		this.projectContentQueryService = projectContentQueryService;
	}

	/** Issue #580: setter-injected, as the content read is. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	public void setProjectModelQueryService(
			com.rreganjr.requel.service.query.ProjectModelQueryService projectModelQueryService) {
		this.projectModelQueryService = projectModelQueryService;
	}

	@Override
	public com.rreganjr.requel.service.api.dto.ProjectModelDto getProjectModel(String projectName,
			String entityTypes) {
		return serviceRead(() -> {
			if (projectModelQueryService == null) {
				throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED,
						"the project model read is not available");
			}
			return projectModelQueryService.read(projectName, entityTypes);
		});
	}

	@Override
	public com.rreganjr.requel.service.api.dto.ProjectContentDto getProjectContent(
			String projectName, String annotations) {
		return serviceRead(() -> {
			if (projectContentQueryService == null) {
				throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED,
						"the project content read is not available");
			}
			return projectContentQueryService.read(projectName, annotations);
		});
	}

	private com.rreganjr.requel.service.query.ProvenanceQueryService requireProvenance() {
		if (provenanceQueryService == null) {
			throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED,
					"provenance reads are not available");
		}
		return provenanceQueryService;
	}

	/**
	 * The status mapping the controller-backed reads get from their ResponseEntity, for the reads
	 * backed by a service (provenance, #272; project content, #274). A
	 * {@link com.rreganjr.requel.gateway.ProjectContentTooLargeException} is not mapped: it passes
	 * through with its message.
	 */
	private static <T> T serviceRead(java.util.function.Supplier<T> read) {
		try {
			return read.get();
		} catch (com.rreganjr.requel.project.exception.NoSuchProjectException e) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, e.getMessage(), e);
		} catch (com.rreganjr.platform.command.AuthorizationException e) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, e.getMessage(), e);
		} catch (IllegalArgumentException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage(), e);
		}
	}

	private <T> T unwrap(ResponseEntity<?> response, Class<T> bodyType) {
		Object body = unwrap(response);
		if (!bodyType.isInstance(body)) {
			throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
					"Unexpected query response body: " + body);
		}
		return bodyType.cast(body);
	}

	private <T> T unwrap(ResponseEntity<T> response) {
		if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
			return response.getBody();
		}
		// #609: keep the controller's message (what wasn't found, and what the argument takes).
		if (response.getBody() instanceof Map<?, ?> body && body.get("error") != null) {
			throw new ResponseStatusException(HttpStatus.valueOf(response.getStatusCode().value()),
					String.valueOf(body.get("error")));
		}
		throw new ResponseStatusException(HttpStatus.valueOf(response.getStatusCode().value()));
	}
}
