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

import java.io.IOException;
import java.util.Base64;

import jakarta.annotation.PostConstruct;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.service.api.CommandRegistry;
import com.rreganjr.requel.service.api.dto.ApplyDocumentImportInput;
import com.rreganjr.requel.service.api.dto.DecideImportCandidatesInput;
import com.rreganjr.requel.service.api.dto.DiscardDocumentImportInput;
import com.rreganjr.requel.service.api.dto.StartDocumentImportInput;

/**
 * #503: registers the document import commands.
 */
@Component
public class DocumentImportCommandRegistrar {

	private static final Logger log = LoggerFactory.getLogger(DocumentImportCommandRegistrar.class);

	private final CommandRegistry registry;
	private final ProjectRepository projectRepository;
	private final DocumentImportService service;

	public DocumentImportCommandRegistrar(CommandRegistry registry,
			ProjectRepository projectRepository, DocumentImportService service) {
		this.registry = registry;
		this.projectRepository = projectRepository;
		this.service = service;
	}

	@PostConstruct
	void registerCommands() {
		// A file uploaded with the command (multipart, as ImportProject takes one) is the document.
		registry.register("StartDocumentImport", StartDocumentImportInput.class, null, null,
				(cmd, file) -> ((DocumentImportCommand) cmd).setUpload(upload((MultipartFile) file)),
				cmd -> ((DocumentImportCommand) cmd).getResult(),
				input -> {
					StartDocumentImportInput i = (StartDocumentImportInput) input;
					return new DocumentImportCommand(
							projectRepository.findProjectByName(i.projectName()),
							cmd -> service.start(cmd.getProject(), cmd.getEditedBy(),
									withUpload(i, cmd.getUpload())));
				});
		registry.registerWithBuilder("DecideImportCandidates", DecideImportCandidatesInput.class,
				(DecideImportCandidatesInput input) -> new DocumentImportCommand(
						projectRepository.findProjectByName(input.projectName()),
						cmd -> service.decide(cmd.getProject(), input.sessionId(),
								input.candidateIds(), input.decision(), input.editedPayload())),
				cmd -> ((DocumentImportCommand) cmd).getResult());
		registry.registerWithBuilder("ApplyDocumentImport", ApplyDocumentImportInput.class,
				(ApplyDocumentImportInput input) -> new DocumentImportCommand(
						projectRepository.findProjectByName(input.projectName()),
						cmd -> service.apply(cmd.getProject(), input.sessionId(),
								Boolean.TRUE.equals(input.keepRemaining()))),
				cmd -> ((DocumentImportCommand) cmd).getResult());
		registry.registerWithBuilder("DiscardDocumentImport", DiscardDocumentImportInput.class,
				(DiscardDocumentImportInput input) -> new DocumentImportCommand(
						projectRepository.findProjectByName(input.projectName()),
						cmd -> {
							service.discard(cmd.getProject(), input.sessionId());
							return null;
						}),
				cmd -> null);
		log.info("Registered 4 document import command types");
	}

	/**
	 * The uploaded file: text and Markdown as UTF-8 text without a byte-order mark; #563 Word and
	 * PDF as base64, read once the import can run. Refused over the size limit or of a type no
	 * reader reads.
	 */
	DocumentImportCommand.Upload upload(MultipartFile file) {
		if (file.getSize() > service.maxUploadBytes()) {
			throw new IllegalArgumentException("The file is " + file.getSize() + " bytes; the limit"
					+ " is " + service.maxUploadBytes() + " (requel.import.max-upload-bytes).");
		}
		String fileName = file.getOriginalFilename();
		String mediaType = DocumentImportService.mediaTypeOf(file.getContentType(), fileName);
		if (!DocumentImportService.MEDIA_TYPES.contains(mediaType)) {
			throw new IllegalArgumentException(DocumentImportService.unsupported(mediaType,
					fileName));
		}
		try {
			byte[] bytes = file.getBytes();
			if (DocumentReaders.isBinary(mediaType)) {
				return new DocumentImportCommand.Upload(null, fileName, mediaType,
						Base64.getEncoder().encodeToString(bytes));
			}
			return new DocumentImportCommand.Upload(DocumentReaders.TEXT.read(bytes, fileName),
					fileName, mediaType, null);
		} catch (IOException e) {
			throw new IllegalStateException("Failed to read the uploaded file", e);
		}
	}

	private static StartDocumentImportInput withUpload(StartDocumentImportInput input,
			DocumentImportCommand.Upload upload) {
		if (upload == null) {
			return input;
		}
		String title = input.sourceTitle() != null && !input.sourceTitle().isBlank()
				? input.sourceTitle() : upload.fileName();
		return new StartDocumentImportInput(input.projectName(), title, upload.text(),
				upload.mediaType(), upload.fileName(), input.mode(), upload.contentBase64());
	}
}
