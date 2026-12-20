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
package com.rreganjr.requel.service.docimport;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.api.dto.ImportAvailabilityDto;
import com.rreganjr.requel.service.api.dto.ImportSessionDto;
import com.rreganjr.requel.service.auth.CurrentUserResolver;
import com.rreganjr.requel.service.command.NotFoundInputException;
import com.rreganjr.requel.service.query.ProjectReadAccess;

/**
 * #503: the document import reads. Starting, deciding, applying and discarding are commands
 * ({@code /api/commands/StartDocumentImport} and the rest; a file is uploaded with the multipart
 * form of StartDocumentImport).
 */
@RestController
@RequestMapping("/api/projects")
public class DocumentImportQueryController {

	private final ProjectRepository projectRepository;
	private final DocumentImportService service;
	private final CurrentUserResolver currentUserResolver;

	public DocumentImportQueryController(ProjectRepository projectRepository,
			DocumentImportService service, CurrentUserResolver currentUserResolver) {
		this.projectRepository = projectRepository;
		this.service = service;
		this.currentUserResolver = currentUserResolver;
	}

	/** GET /api/projects/{name}/imports — the project's import sessions, newest first. */
	@GetMapping("/{name}/imports")
	public ResponseEntity<?> listImportSessions(@PathVariable String name) {
		try {
			List<ImportSessionDto> sessions = service.list(readableProject(name));
			return ResponseEntity.ok(sessions);
		} catch (NoSuchProjectException e) {
			return ResponseEntity.notFound().build();
		} catch (AuthorizationException e) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
	}

	/**
	 * GET /api/projects/{name}/imports/availability[?mode=PROPOSE] — whether an import of the mode
	 * (EXTRACT when none is given) can start, and limits.
	 */
	@GetMapping("/{name}/imports/availability")
	public ResponseEntity<?> importAvailability(@PathVariable String name,
			@RequestParam(required = false) String mode) {
		try {
			ImportAvailabilityDto availability = service.availability(readableProject(name),
					DocumentImportService.modeOf(mode));
			return ResponseEntity.ok(availability);
		} catch (IllegalArgumentException e) {
			return ResponseEntity.badRequest().body(java.util.Map.of("message", e.getMessage()));
		} catch (NoSuchProjectException e) {
			return ResponseEntity.notFound().build();
		} catch (AuthorizationException e) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
	}

	/** GET /api/projects/{name}/imports/{id} — a session with its candidates. */
	@GetMapping("/{name}/imports/{id}")
	public ResponseEntity<?> getImportSession(@PathVariable String name, @PathVariable Long id) {
		try {
			return ResponseEntity.ok(service.get(readableProject(name), id));
		} catch (NoSuchProjectException | NotFoundInputException e) {
			return ResponseEntity.notFound().build();
		} catch (AuthorizationException e) {
			return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
		}
	}

	private Project readableProject(String name) {
		Project project = projectRepository.findProjectByName(name);
		User user = currentUserResolver.resolve();
		if (!ProjectReadAccess.canRead(project, user)) {
			throw new AuthorizationException("You do not have access to this project.");
		}
		return project;
	}
}
