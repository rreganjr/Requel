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

import java.io.ByteArrayInputStream;
import java.util.Base64;

import jakarta.annotation.PostConstruct;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.api.CommandRegistry;
import com.rreganjr.requel.service.api.dto.ImportBaselineHistoryInput;

/**
 * #649: registers ImportBaselineHistory.
 */
@Component
public class BaselineHistoryCommandRegistrar {

	private final CommandRegistry registry;
	private final BaselineHistoryService service;
	private final ProjectRepository projectRepository;

	public BaselineHistoryCommandRegistrar(CommandRegistry registry, BaselineHistoryService service,
			ProjectRepository projectRepository) {
		this.registry = registry;
		this.service = service;
		this.projectRepository = projectRepository;
	}

	@PostConstruct
	void registerCommands() {
		registry.register("ImportBaselineHistory", ImportBaselineHistoryInput.class, null, null,
				(cmd, file) -> {
					MultipartFile upload = (MultipartFile) file;
					service.checkSize(upload.getSize());
					((ImportBaselineHistoryCommand) cmd).setArchive(upload::getInputStream);
				},
				cmd -> ((ImportBaselineHistoryCommand) cmd).getResult(),
				input -> command((ImportBaselineHistoryInput) input));
	}

	private ImportBaselineHistoryCommand command(ImportBaselineHistoryInput input) {
		if (input == null) {
			throw new IllegalArgumentException("projectName is required");
		}
		ImportBaselineHistoryCommand command = new ImportBaselineHistoryCommand(service,
				projectRepository.findProjectByName(input.projectName()),
				Boolean.TRUE.equals(input.confirmOtherProject()));
		if (input.contentBase64() != null && !input.contentBase64().isBlank()) {
			byte[] bytes;
			try {
				bytes = Base64.getMimeDecoder().decode(input.contentBase64().strip());
			} catch (IllegalArgumentException e) {
				throw new IllegalArgumentException("contentBase64 is not base64");
			}
			service.checkSize(bytes.length);
			command.setArchive(() -> new ByteArrayInputStream(bytes));
		}
		return command;
	}
}
