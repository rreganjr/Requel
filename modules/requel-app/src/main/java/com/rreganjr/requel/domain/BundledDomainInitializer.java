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
package com.rreganjr.requel.domain;

import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Comparator;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Scope;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

import com.rreganjr.platform.bootstrap.AbstractSystemInitializer;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DomainLoadResult;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.InvalidDomainFileException;
import com.rreganjr.requel.user.UserRepository;

/**
 * Loads the bundled domain files at startup (#514): every {@code domains/*.xml} on the classpath,
 * in file-name order, each in its own transaction. A file already loaded at its version changes
 * nothing; a newer version replaces the older. A file that can't be loaded is logged and skipped,
 * and startup goes on. The domains' entities are created by the assistant user, so this runs after
 * that user's initializer.
 */
@Component("bundledDomainInitializer")
@Scope("prototype")
public class BundledDomainInitializer extends AbstractSystemInitializer {

	private final DomainLoader domainLoader;
	private final UserRepository userRepository;
	private final String location;

	@Autowired
	public BundledDomainInitializer(DomainLoader domainLoader, UserRepository userRepository,
			@Value("${requel.domains.location:classpath*:domains/*.xml}") String location) {
		super(300);
		this.domainLoader = domainLoader;
		this.userRepository = userRepository;
		this.location = location;
	}

	@Override
	public void initialize() {
		Resource[] files;
		try {
			files = new PathMatchingResourcePatternResolver().getResources(location);
		} catch (IOException e) {
			log.warn("bundled domains at " + location + " could not be listed: " + e.getMessage());
			return;
		}
		if (files.length == 0) {
			return;
		}
		User loadedBy = userRepository.findUserByUsername(User.ASSISTANT_USERNAME);
		Arrays.sort(files, Comparator.comparing(r -> String.valueOf(r.getFilename())));
		for (Resource file : files) {
			try (InputStream in = file.getInputStream()) {
				DomainLoadResult result = domainLoader.load(in.readAllBytes(), loadedBy);
				log.info("bundled domain " + file.getFilename() + ": " + result.key() + " v"
						+ result.version() + " " + result.outcome());
			} catch (InvalidDomainFileException e) {
				log.error("bundled domain " + file.getFilename() + " not loaded: " + e.getMessage());
			} catch (IOException | RuntimeException e) {
				log.error("bundled domain " + file.getFilename() + " not loaded", e);
			}
		}
	}
}
