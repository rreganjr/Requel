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
package com.rreganjr.requel.service.baseline;

import java.text.SimpleDateFormat;
import java.util.List;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.BaselineRefDto;
import com.rreganjr.requel.service.api.dto.BaselineDto;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.service.query.ProjectReadAccess;

/**
 * #500: the baseline reads: list, download and compare. Each answers 404 for a missing project or
 * baseline and 403 without read access to the project. Taking, renaming, deleting and restoring
 * are commands ({@code CreateBaseline} and so on).
 */
@RestController
@RequestMapping("/api/projects")
public class BaselineQueryController {

	/** The {@code to} of a diff that compares with the project as it is now. */
	public static final String NOW = "now";

	private final ProjectRepository projectRepository;
	private final BaselineStore baselineStore;
	private final BaselineService baselineService;
	private final CurrentUserResolver currentUserResolver;
	private final BaselineAccessPreview accessPreview;
	private final BaselineHistoryService historyService;

	public BaselineQueryController(ProjectRepository projectRepository, BaselineStore baselineStore,
			BaselineService baselineService, CurrentUserResolver currentUserResolver,
			BaselineAccessPreview accessPreview, BaselineHistoryService historyService) {
		this.accessPreview = accessPreview;
		this.historyService = historyService;
		this.projectRepository = projectRepository;
		this.baselineStore = baselineStore;
		this.baselineService = baselineService;
		this.currentUserResolver = currentUserResolver;
	}

	/** GET /api/projects/{name}/baselines — newest first. */
	@GetMapping("/{name}/baselines")
	public ResponseEntity<?> listBaselines(@PathVariable String name) {
		try {
			Project project = readableProject(name);
			List<BaselineDto> baselines = baselineStore.list(project.getId()).stream()
					.map(BaselineDtos::of).toList();
			return ResponseEntity.ok(baselines);
		} catch (NoSuchProjectException e) {
			return ResponseEntity.notFound().build();
		} catch (AuthorizationException e) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
	}

	/** GET /api/projects/{name}/baselines/{id}/xml — the stored export, as a download. */
	@GetMapping("/{name}/baselines/{id}/xml")
	public void downloadBaseline(@PathVariable String name, @PathVariable Long id,
			HttpServletResponse response) throws java.io.IOException {
		try {
			Project project = readableProject(name);
			Baseline baseline = baselineStore.find(project.getId(), id).orElse(null);
			byte[] xmlGz = baseline == null ? null
					: baselineStore.readXmlGz(project.getId(), id).orElse(null);
			if (xmlGz == null) {
				response.setStatus(HttpServletResponse.SC_NOT_FOUND);
				return;
			}
			byte[] xml = BaselineService.gunzip(xmlGz);
			response.setContentType("application/xml");
			response.setHeader("Content-Disposition",
					"attachment; filename=\"" + fileName(project, baseline) + "\"");
			response.setContentLength(xml.length);
			response.getOutputStream().write(xml);
		} catch (NoSuchProjectException e) {
			response.setStatus(HttpServletResponse.SC_NOT_FOUND);
		} catch (AuthorizationException e) {
			response.setStatus(HttpServletResponse.SC_FORBIDDEN);
		}
	}

	/** #649: GET /api/projects/{name}/baselines/archive — every baseline, as one zip. */
	@GetMapping("/{name}/baselines/archive")
	public void downloadHistory(@PathVariable String name, HttpServletResponse response)
			throws java.io.IOException {
		try {
			Project project = readableProject(name);
			response.setContentType("application/zip");
			response.setHeader("Content-Disposition", "attachment; filename=\""
					+ (project.getName() + "-baselines").replaceAll("[^a-zA-Z0-9._-]", "_") + ".zip\"");
			historyService.export(project, response.getOutputStream());
		} catch (NoSuchProjectException e) {
			response.setStatus(HttpServletResponse.SC_NOT_FOUND);
		} catch (AuthorizationException e) {
			response.setStatus(HttpServletResponse.SC_FORBIDDEN);
		}
	}

	/** #649: the same archive, for the gateway. */
	public void writeHistory(String name, java.io.OutputStream out) throws java.io.IOException {
		historyService.export(readableProject(name), out);
	}

	/**
	 * #610: GET /api/projects/{name}/baselines/{id}/access-changes — who would gain, lose or change
	 * access if the baseline's stakeholders were restored over the project.
	 */
	@GetMapping("/{name}/baselines/{id}/access-changes")
	public ResponseEntity<?> accessChanges(@PathVariable String name, @PathVariable Long id) {
		try {
			Project project = readableProject(name);
			byte[] xmlGz = baselineStore.readXmlGz(project.getId(), id)
					.orElseThrow(BaselineNotFoundException::new);
			return ResponseEntity.ok(accessPreview.preview(project, currentUserResolver.resolve(),
					BaselineService.gunzip(xmlGz)));
		} catch (NoSuchProjectException | BaselineNotFoundException e) {
			return ResponseEntity.notFound().build();
		} catch (AuthorizationException e) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
	}

	/**
	 * GET /api/projects/{name}/baselines/diff?from={id}&amp;to={id|now} — what changed from the
	 * older baseline {@code from} to {@code to}, another baseline or the project as it is now (the
	 * default).
	 */
	@GetMapping("/{name}/baselines/diff")
	public ResponseEntity<?> diffBaselines(@PathVariable String name, @RequestParam Long from,
			@RequestParam(required = false, defaultValue = NOW) String to) {
		try {
			return ResponseEntity.ok(diff(readableProject(name), from, to));
		} catch (NoSuchProjectException | BaselineNotFoundException e) {
			return ResponseEntity.notFound().build();
		} catch (AuthorizationException e) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		} catch (IllegalArgumentException e) {
			return ResponseEntity.badRequest().build();
		}
	}

	BaselineDiffDto diff(Project project, Long fromId, String to) {
		Baseline from = baselineStore.find(project.getId(), fromId)
				.orElseThrow(BaselineNotFoundException::new);
		byte[] older = BaselineService.gunzip(baselineStore.readXmlGz(project.getId(), fromId)
				.orElseThrow(BaselineNotFoundException::new));
		Baseline toBaseline = null;
		byte[] newer;
		if (to == null || to.isBlank() || NOW.equalsIgnoreCase(to.trim())) {
			newer = baselineService.export(project);
		} else {
			Long toId;
			try {
				toId = Long.valueOf(to.trim());
			} catch (NumberFormatException e) {
				throw new IllegalArgumentException("to is a baseline id or \"now\"");
			}
			toBaseline = baselineStore.find(project.getId(), toId)
					.orElseThrow(BaselineNotFoundException::new);
			newer = BaselineService.gunzip(baselineStore.readXmlGz(project.getId(), toId)
					.orElseThrow(BaselineNotFoundException::new));
		}
		BaselineDiff.Result result = BaselineDiff.compare(older, newer);
		return new BaselineDiffDto(ref(from), toBaseline == null ? null : ref(toBaseline),
				result.entities(), result.issues());
	}

	private static BaselineRefDto ref(Baseline baseline) {
		return new BaselineRefDto(baseline.getId(), baseline.getName(), baseline.getDateCreated());
	}

	private Project readableProject(String name) {
		Project project = projectRepository.findProjectByName(name);
		User user = currentUserResolver.resolve();
		if (!ProjectReadAccess.canRead(project, user)) {
			throw new AuthorizationException("You do not have access to this project.");
		}
		return project;
	}

	private static String fileName(Project project, Baseline baseline) {
		String label = baseline.getName() != null ? baseline.getName()
				: new SimpleDateFormat("yyyy-MM-dd-HHmm").format(baseline.getDateCreated());
		return (project.getName() + "-" + label).replaceAll("[^a-zA-Z0-9._-]", "_") + ".xml";
	}

	/** A baseline id that isn't in the project. */
	static final class BaselineNotFoundException extends RuntimeException {
		private static final long serialVersionUID = 1L;
	}
}
