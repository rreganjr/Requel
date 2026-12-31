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

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import jakarta.annotation.PostConstruct;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.rreganjr.requel.project.DomainAddResult;
import com.rreganjr.requel.project.DomainApplier;
import com.rreganjr.requel.project.DomainDrafts;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.api.dto.AddDomainInput;
import com.rreganjr.requel.service.api.dto.AddDomainResultDto;
import com.rreganjr.requel.service.api.dto.DiscardDomainDraftInput;
import com.rreganjr.requel.service.api.dto.HideDomainInput;
import com.rreganjr.requel.service.api.dto.HideDomainResultDto;
import com.rreganjr.requel.project.DomainLoadResult;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.service.api.CommandRegistry;
import com.rreganjr.requel.service.api.dto.DomainLoadResultDto;
import com.rreganjr.requel.service.api.dto.LoadDomainInput;
import com.rreganjr.requel.service.api.dto.PublishDomainDraftInput;
import com.rreganjr.requel.service.api.dto.RebaseDomainDraftInput;
import com.rreganjr.requel.service.api.dto.SaveDomainDraftInput;

/**
 * #514: registers LoadDomain.
 */
@Component
public class DomainCommandRegistrar {

	/** The largest domain file accepted. */
	static final int MAX_BYTES = 5 * 1024 * 1024;

	private final CommandRegistry registry;
	private final DomainLoader loader;
	private final DomainApplier applier;
	private final ProjectRepository projectRepository;
	private final DomainDrafts drafts;

	public DomainCommandRegistrar(CommandRegistry registry, DomainLoader loader, DomainApplier applier,
			ProjectRepository projectRepository, DomainDrafts drafts) {
		this.registry = registry;
		this.loader = loader;
		this.applier = applier;
		this.projectRepository = projectRepository;
		this.drafts = drafts;
	}

	@PostConstruct
	void registerCommands() {
		registry.register("LoadDomain", LoadDomainInput.class, null, null,
				(cmd, file) -> {
					byte[] uploaded = upload((MultipartFile) file);
					if (uploaded != null) {
						((LoadDomainCommand) cmd).setContent(uploaded);
					}
				},
				cmd -> toDto(((LoadDomainCommand) cmd).getResult()),
				input -> new LoadDomainCommand(loader, content((LoadDomainInput) input)));

		// #516: add a domain to a project; hide or show a domain
		registry.registerWithBuilder("AddDomain", AddDomainInput.class,
				(AddDomainInput input) -> new AddDomainCommand(applier,
						projectRepository.findProjectByName(input.projectName()), input.domainKey(),
						input.expectedVersion()),
				cmd -> toDto(((AddDomainCommand) cmd).getResult()));
		registry.registerWithBuilder("HideDomain", HideDomainInput.class,
				(HideDomainInput input) -> new HideDomainCommand(applier, input.domainKey(),
						Boolean.TRUE.equals(input.hidden())),
				cmd -> {
					HideDomainCommand hide = (HideDomainCommand) cmd;
					return new HideDomainResultDto(hide.getDomainKey(), hide.isHidden(), hide.isChanged());
				});

		// #646: a domain's draft
		registry.registerWithBuilder("SaveDomainDraft", SaveDomainDraftInput.class,
				(SaveDomainDraftInput input) -> new DomainDraftCommand(input.domainKey(), input.revision(),
						user -> DomainDraftQueryService.toDto(drafts.save(input.domainKey(), input.revision(),
								input.baseVersion(), input.content(), user))),
				DomainCommandRegistrar::draftResult);
		registry.registerWithBuilder("DiscardDomainDraft", DiscardDomainDraftInput.class,
				(DiscardDomainDraftInput input) -> new DomainDraftCommand(input.domainKey(), input.revision(), user -> {
					drafts.discard(input.domainKey(), input.revision());
					return null;
				}), DomainCommandRegistrar::draftResult);
		registry.registerWithBuilder("RebaseDomainDraft", RebaseDomainDraftInput.class,
				(RebaseDomainDraftInput input) -> new DomainDraftCommand(input.domainKey(), input.revision(),
						user -> DomainDraftQueryService.toDto(drafts.rebase(input.domainKey(), input.revision(),
								input.version(), user))),
				DomainCommandRegistrar::draftResult);
		registry.registerWithBuilder("PublishDomainDraft", PublishDomainDraftInput.class,
				(PublishDomainDraftInput input) -> new DomainDraftCommand(input.domainKey(), input.revision(),
						user -> toDto(drafts.publish(input.domainKey(), input.revision(), input.decisions(), user))),
				DomainCommandRegistrar::draftResult);
	}

	private static Object draftResult(Object command) {
		return ((DomainDraftCommand) command).getResult();
	}

	static AddDomainResultDto toDto(DomainAddResult result) {
		return result == null ? null
				: new AddDomainResultDto(result.key(), result.name(), result.version(),
						result.previousVersion(), result.outcome().name(), result.created(),
						result.linked(), result.questionsRaised());
	}

	/** The file from the input: content as UTF-8, or contentBase64 decoded; null if neither. */
	static byte[] content(LoadDomainInput input) {
		if (input == null) {
			return null;
		}
		byte[] bytes = null;
		if (input.contentBase64() != null && !input.contentBase64().isBlank()) {
			try {
				bytes = Base64.getMimeDecoder().decode(input.contentBase64().strip());
			} catch (IllegalArgumentException e) {
				throw new IllegalArgumentException("contentBase64 is not base64");
			}
		} else if (input.content() != null && !input.content().isBlank()) {
			bytes = input.content().getBytes(StandardCharsets.UTF_8);
		}
		if (bytes != null && bytes.length > MAX_BYTES) {
			throw new IllegalArgumentException("The domain file is " + bytes.length
					+ " bytes; the limit is " + MAX_BYTES + ".");
		}
		return bytes;
	}

	private static byte[] upload(MultipartFile file) {
		if (file == null) {
			return null;
		}
		if (file.getSize() > MAX_BYTES) {
			throw new IllegalArgumentException("The domain file is " + file.getSize()
					+ " bytes; the limit is " + MAX_BYTES + ".");
		}
		try {
			return file.getBytes();
		} catch (IOException e) {
			throw new IllegalStateException("Failed to read the uploaded domain file", e);
		}
	}

	static DomainLoadResultDto toDto(DomainLoadResult result) {
		return result == null ? null
				: new DomainLoadResultDto(result.key(), result.version(), result.outcome().name(),
						result.previousVersion());
	}
}
