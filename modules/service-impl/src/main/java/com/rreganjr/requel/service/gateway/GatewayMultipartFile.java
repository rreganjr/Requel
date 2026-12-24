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

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;

import org.springframework.web.multipart.MultipartFile;

import com.rreganjr.requel.gateway.GatewayFile;

/**
 * #649: a file sent through the gateway, as the {@link MultipartFile} a command's registration
 * takes when the same command is posted to {@code /api/commands}.
 */
record GatewayMultipartFile(GatewayFile file) implements MultipartFile {

	@Override
	public String getName() {
		return "file";
	}

	@Override
	public String getOriginalFilename() {
		return file.name();
	}

	@Override
	public String getContentType() {
		return null;
	}

	@Override
	public boolean isEmpty() {
		return file.size() == 0;
	}

	@Override
	public long getSize() {
		return file.size();
	}

	@Override
	public byte[] getBytes() throws IOException {
		try (InputStream in = getInputStream()) {
			return in.readAllBytes();
		}
	}

	@Override
	public InputStream getInputStream() throws IOException {
		return file.content().open();
	}

	@Override
	public void transferTo(File destination) throws IOException {
		try (InputStream in = getInputStream()) {
			Files.copy(in, destination.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
		}
	}
}
