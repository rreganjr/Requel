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
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineRecorder;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ProjectCommandFactory;
import com.rreganjr.requel.service.query.ProjectFingerprint;

/**
 * #500: takes baselines (manual, daily and before an import) and runs the daily job.
 *
 * <p>
 * A baseline is the project's XML export, gzipped, with two hashes: the Emit fingerprint
 * ({@link ProjectFingerprint}), shown so an emitted spec can be matched to a baseline, and a
 * SHA-256 of the uncompressed export, which the daily job compares. The export carries review
 * status, stakeholders and everything else the baseline restores, so the job notices a change to
 * any of it.
 */
@Service
public class BaselineService implements BaselineRecorder {

	private static final Logger log = LoggerFactory.getLogger(BaselineService.class);

	private final ProjectCommandFactory projectCommandFactory;
	private final ProjectRepository projectRepository;
	private final BaselineStore baselineStore;
	private final ProjectFingerprint projectFingerprint;
	private final TransactionTemplate perProject;
	private volatile int autoKeep;

	public BaselineService(ProjectCommandFactory projectCommandFactory,
			ProjectRepository projectRepository, BaselineStore baselineStore,
			ProjectFingerprint projectFingerprint, PlatformTransactionManager transactionManager,
			@Value("${requel.baselines.auto.keep:30}") int autoKeep) {
		this.projectCommandFactory = projectCommandFactory;
		this.projectRepository = projectRepository;
		this.baselineStore = baselineStore;
		this.projectFingerprint = projectFingerprint;
		this.perProject = new TransactionTemplate(transactionManager);
		this.perProject.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
		this.autoKeep = autoKeep;
	}

	/** How many automatic baselines are kept per project. */
	public int getAutoKeep() {
		return autoKeep;
	}

	/** For tests, which share one Spring context and so can't set the property per class. */
	void setAutoKeep(int autoKeep) {
		this.autoKeep = autoKeep;
	}

	@Override
	@Transactional
	public Baseline take(Project project, BaselineTrigger trigger, String name, User createdBy) {
		byte[] xml = export(project);
		return store(project, trigger, name, createdBy, xml, sha256(xml));
	}

	private Baseline store(Project project, BaselineTrigger trigger, String name, User createdBy,
			byte[] xml, String exportSha256) {
		Baseline baseline = baselineStore.save(project.getId(), name, trigger, createdBy,
				projectFingerprint.of(project), exportSha256, gzip(xml));
		if (trigger != BaselineTrigger.MANUAL) {
			baselineStore.pruneAutomatic(project.getId(), autoKeep, baseline.getId());
		}
		return baseline;
	}

	/**
	 * The daily job: a DAILY baseline of each project whose export differs from its latest
	 * baseline's. Each project runs in its own transaction, and a failure is logged and skipped.
	 *
	 * @return the names of the projects baselined
	 */
	public List<String> runDaily() {
		List<String> names = perProject.execute(status -> projectRepository.findAllProjects()
				.stream().map(Project::getName).toList());
		List<String> taken = new ArrayList<>();
		for (String name : names == null ? List.<String>of() : names) {
			try {
				Boolean took = perProject.execute(status -> baselineIfChanged(name));
				if (Boolean.TRUE.equals(took)) {
					taken.add(name);
				}
			} catch (RuntimeException e) {
				log.warn("Daily baseline of project '{}' failed: {}", name, e.getMessage(), e);
			}
		}
		log.info("Daily baselines: {} of {} projects changed", taken.size(), names == null ? 0 : names.size());
		return taken;
	}

	private boolean baselineIfChanged(String projectName) {
		Project project = projectRepository.findProjectByName(projectName);
		byte[] xml = export(project);
		String sha = sha256(xml);
		Optional<Baseline> latest = baselineStore.latest(project.getId());
		if (latest.isPresent() && sha.equals(latest.get().getExportSha256())) {
			return false;
		}
		store(project, BaselineTrigger.DAILY, null, null, xml, sha);
		return true;
	}

	/** The project's XML export now, as the download and the "now" side of a diff see it. */
	@Transactional(readOnly = true)
	public byte[] export(Project project) {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		ExportProjectCommand command = projectCommandFactory.newExportProjectCommand();
		command.setProject(project);
		command.setOutputStream(out);
		try {
			command.execute();
		} catch (Exception e) {
			throw new IllegalStateException("Could not export project " + project.getName(), e);
		}
		return out.toByteArray();
	}

	/** The baseline's export, uncompressed. */
	public static byte[] gunzip(byte[] xmlGz) {
		try (InputStream in = new GZIPInputStream(new ByteArrayInputStream(xmlGz))) {
			return in.readAllBytes();
		} catch (IOException e) {
			throw new IllegalStateException("A stored baseline could not be read", e);
		}
	}

	static byte[] gzip(byte[] xml) {
		ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(xml.length / 8, 64));
		try (GZIPOutputStream gz = new GZIPOutputStream(out)) {
			gz.write(xml);
		} catch (IOException e) {
			throw new IllegalStateException("Could not compress a baseline", e);
		}
		return out.toByteArray();
	}

	static String sha256(byte[] bytes) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
