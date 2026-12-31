/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.service.query;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.rreganjr.requel.project.ProjectAssistantDefinitions;
import com.rreganjr.requel.service.query.ProjectDefinitionsController.DefinitionDetailDto;
import com.rreganjr.requel.user.Organization;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.exception.NoSuchOrganizationException;

/**
 * Issue #370: an organization's assistant definitions, read for its authoring page. Under
 * {@code /api/admin}, so only a SystemAdmin reads them (as only a SystemAdmin writes them);
 * project members see them as part of their project's definitions.
 *
 * <ul>
 * <li>{@code GET /api/admin/organizations/{name}/definitions}: every definition in effect in the
 * organization - bundled, overridden by its own - by task type then key.</li>
 * <li>{@code GET /api/admin/organizations/{name}/definitions/{key}}: one of them, with the
 * bundled baseline when its key is bundled.</li>
 * </ul>
 */
@RestController
@RequestMapping("/api/admin/organizations")
public class OrganizationDefinitionsController {

	private final UserRepository userRepository;
	private ProjectAssistantDefinitions definitions;

	@Autowired
	public OrganizationDefinitionsController(UserRepository userRepository) {
		this.userRepository = userRepository;
	}

	@Autowired(required = false)
	public void setDefinitions(ProjectAssistantDefinitions definitions) {
		this.definitions = definitions;
	}

	@GetMapping("/{name}/definitions")
	@Transactional(readOnly = true)
	public ResponseEntity<?> list(@PathVariable String name) {
		try {
			Organization organization = userRepository.findOrganizationByName(name);
			if (definitions == null) {
				return ResponseEntity.ok(List.of());
			}
			return ResponseEntity.ok(definitions.organizationEffective(organization.getId())
					.stream().map(view -> AssistantDefinitionDtos.toDto(view, null)).toList());
		} catch (NoSuchOrganizationException e) {
			return ResponseEntity.notFound().build();
		}
	}

	@GetMapping("/{name}/definitions/{key}")
	@Transactional(readOnly = true)
	public ResponseEntity<?> get(@PathVariable String name, @PathVariable String key) {
		try {
			Organization organization = userRepository.findOrganizationByName(name);
			if (definitions == null) {
				return ResponseEntity.notFound().build();
			}
			var view = definitions.organizationFind(organization.getId(), key);
			if (view.isEmpty()) {
				return ResponseEntity.notFound().build();
			}
			return ResponseEntity.ok(new DefinitionDetailDto(
					AssistantDefinitionDtos.toDto(view.get(), null),
					definitions.bundled(key).map(b -> AssistantDefinitionDtos.toDto(b, null))
							.orElse(null),
					definitions.organizationRevertTarget(organization.getId(), key)
							.map(t -> AssistantDefinitionDtos.toDto(t, null)).orElse(null)));
		} catch (NoSuchOrganizationException e) {
			return ResponseEntity.notFound().build();
		}
	}
}
