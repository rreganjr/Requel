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

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * #511: whether an import of a mode could start in a project not created yet, for the New project
 * wizard's "Start from an idea" step. Only server settings and the bundled assistant definitions
 * decide it; a project's own definitions and policy apply once it exists.
 */
@RestController
@RequestMapping("/api/imports")
public class ImportAvailabilityController {

	private final DocumentImportService service;

	public ImportAvailabilityController(DocumentImportService service) {
		this.service = service;
	}

	/** GET /api/imports/availability[?mode=PROPOSE] — server-wide availability and limits. */
	@GetMapping("/availability")
	public ResponseEntity<?> availability(@RequestParam(required = false) String mode) {
		try {
			return ResponseEntity.ok(service.availability(null, DocumentImportService.modeOf(mode)));
		} catch (IllegalArgumentException e) {
			return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
		}
	}
}
