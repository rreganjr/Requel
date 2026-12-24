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
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.zip.Deflater;
import java.util.zip.GZIPInputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.BaselineStore.ImportedBaseline;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectRepository;
import com.rreganjr.requel.project.exception.NoSuchProjectException;
import com.rreganjr.requel.service.api.dto.BaselineHistoryImportDto;
import com.rreganjr.requel.service.api.dto.BaselineHistoryImportDto.RefusedBaselineDto;
import com.rreganjr.requel.user.UserRepository;
import com.rreganjr.requel.user.exception.NoSuchUserException;
import com.rreganjr.requel.utils.jaxb.imports.SecureXml;
import com.rreganjr.validator.ValidationLimits;

/**
 * #649: writes a project's whole baseline history as one zip, and reads one back into a project on
 * any server. The archive is described by {@link BaselineHistoryManifest}.
 *
 * <p>
 * An archive is a file somebody uploads, so nothing in it is taken on trust: entries are looked up
 * by the names in the manifest and never written to disk, what they unpack to is limited, and each
 * export has to match its hash and be a project export.
 */
@Service
public class BaselineHistoryService {

	/** The most one baseline's export may unpack to. */
	private static final long MAX_XML_BYTES = 100L * 1024 * 1024;

	/** What all of them may unpack to, for each byte the archive may be. An export packs about 10:1. */
	private static final int MAX_UNPACKED_RATIO = 20;

	/** The most manifest.json may be: a few hundred bytes for each baseline. */
	private static final long MAX_MANIFEST_BYTES = 4L * 1024 * 1024;
	private static final int MAX_BASELINES = 10_000;

	/** A server's clock can be a little ahead; a date further ahead than this is wrong. */
	private static final Duration CLOCK_DIFFERENCE = Duration.ofMinutes(5);

	private static final String PROJECT_NAMESPACE = "http://www.rreganjr.com/requel";
	private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");
	private static final Pattern FINGERPRINT = Pattern.compile("[0-9a-f]{1,64}");

	private final BaselineStore baselineStore;
	private final BaselineService baselineService;
	private final ProjectRepository projectRepository;
	private final UserRepository userRepository;
	private final ObjectMapper objectMapper;
	private volatile long maxBytes;

	public BaselineHistoryService(BaselineStore baselineStore, BaselineService baselineService,
			ProjectRepository projectRepository, UserRepository userRepository,
			ObjectMapper objectMapper,
			@Value("${requel.baselines.import.max-bytes:104857600}") long maxBytes) {
		this.baselineStore = baselineStore;
		this.baselineService = baselineService;
		this.projectRepository = projectRepository;
		this.userRepository = userRepository;
		this.objectMapper = objectMapper;
		this.maxBytes = maxBytes;
	}

	/** An archive, opened twice: once for the manifest, which is last, and once for the exports. */
	@FunctionalInterface
	public interface Archive {
		InputStream open() throws IOException;
	}

	/** @throws IllegalArgumentException if an archive of this size is over the limit */
	public void checkSize(long bytes) {
		if (bytes > maxBytes) {
			throw new IllegalArgumentException("The archive is " + bytes + " bytes; the limit is "
					+ maxBytes + " (requel.baselines.import.max-bytes).");
		}
	}

	/** For tests, which share one Spring context and so can't set the property per class. */
	void setMaxBytes(long maxBytes) {
		this.maxBytes = maxBytes;
	}

	long getMaxBytes() {
		return maxBytes;
	}

	// ---- export -------------------------------------------------------------------------------

	/**
	 * Write the archive, reading one export at a time. The manifest is last, so it lists exactly
	 * what was written even if a baseline is pruned meanwhile, and an export that is cut off has none.
	 */
	public void export(Project project, OutputStream out) throws IOException {
		List<Baseline> oldestFirst = new ArrayList<>(baselineStore.list(project.getId()));
		Collections.reverse(oldestFirst);
		ZipOutputStream zip = new ZipOutputStream(out);
		zip.setLevel(Deflater.NO_COMPRESSION); // the exports are already compressed
		List<BaselineHistoryManifest.Entry> entries = new ArrayList<>();
		for (Baseline baseline : oldestFirst) {
			byte[] xmlGz = baselineStore.readXmlGz(project.getId(), baseline.getId()).orElse(null);
			if (xmlGz == null) {
				continue;
			}
			String file = String.format("baselines/%04d.xml.gz", entries.size() + 1);
			ZipEntry entry = new ZipEntry(file);
			entry.setTime(baseline.getDateCreated().getTime());
			zip.putNextEntry(entry);
			zip.write(xmlGz);
			zip.closeEntry();
			entries.add(new BaselineHistoryManifest.Entry(file, baseline.getName(),
					baseline.getTrigger().name(), instant(baseline.getDateCreated()).toString(),
					baseline.getCreatedBy() != null ? baseline.getCreatedBy().getUsername()
							: baseline.getCreatedByName(),
					baseline.getContentFingerprint(), baseline.getExportSha256(), xmlGz.length));
		}
		zip.putNextEntry(new ZipEntry(BaselineHistoryManifest.FILE_NAME));
		zip.write(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(
				new BaselineHistoryManifest(BaselineHistoryManifest.FORMAT,
						BaselineHistoryManifest.FORMAT_VERSION, project.getName(),
						Instant.now().toString(), entries)));
		zip.closeEntry();
		zip.finish();
		zip.flush();
	}

	private static Instant instant(Date date) {
		return Instant.ofEpochMilli(date.getTime()); // a java.sql.Timestamp has its own toInstant
	}

	// ---- import -------------------------------------------------------------------------------

	/**
	 * Which baseline it is. The hash alone doesn't say: a baseline someone names when nothing has
	 * changed since the daily one has the same content, and both belong in the history.
	 */
	private record Taken(String exportSha256, long at) {
	}

	/** An entry that can't be imported, and why. The rest still are. */
	private static final class RefusedException extends Exception {
		private static final long serialVersionUID = 1L;

		RefusedException(String reason) {
			super(reason, null, false, false);
		}
	}

	/**
	 * Store the archive's baselines in the project. The project's own content doesn't change.
	 *
	 * @throws OtherProjectArchiveException if it is another project's and that isn't confirmed
	 * @throws ImportException              if it isn't an archive this Requel can read
	 */
	@Transactional
	public BaselineHistoryImportDto importInto(Project project, Archive archive,
			boolean confirmOtherProject) {
		try {
			BaselineHistoryManifest manifest = readManifest(archive);
			if (!confirmOtherProject && !project.getName().equals(manifest.projectName())) {
				throw new OtherProjectArchiveException(manifest.projectName(), project.getName());
			}
			return store(project, archive, manifest);
		} catch (IOException e) {
			throw new ImportException("The archive can't be read: " + e.getMessage(), e);
		}
	}

	private BaselineHistoryManifest readManifest(Archive archive) throws IOException {
		try (Unzip zip = new Unzip(archive.open())) {
			while (zip.next()) {
				if (!BaselineHistoryManifest.FILE_NAME.equals(zip.name())) {
					zip.skip();
					continue;
				}
				BaselineHistoryManifest manifest;
				try {
					manifest = objectMapper.readValue(zip.read(MAX_MANIFEST_BYTES),
							BaselineHistoryManifest.class);
				} catch (JsonProcessingException e) {
					throw notAnArchive("its manifest.json can't be read");
				}
				if (manifest == null || !BaselineHistoryManifest.FORMAT.equals(manifest.format())
						|| manifest.formatVersion() == null || manifest.baselines() == null
						|| manifest.projectName() == null) {
					throw notAnArchive("its manifest.json is of something else");
				}
				if (manifest.formatVersion() != BaselineHistoryManifest.FORMAT_VERSION) {
					throw new ImportException("This archive is in format version "
							+ manifest.formatVersion() + ", and this Requel reads version "
							+ BaselineHistoryManifest.FORMAT_VERSION + ".");
				}
				if (manifest.baselines().size() > MAX_BASELINES) {
					throw new ImportException("The archive has " + manifest.baselines().size()
							+ " baselines; the limit is " + MAX_BASELINES + ".");
				}
				return manifest;
			}
		}
		throw notAnArchive("it has no manifest.json");
	}

	private static ImportException notAnArchive(String why) {
		return new ImportException("This isn't a complete baseline history archive: " + why + ".");
	}

	private BaselineHistoryImportDto store(Project project, Archive archive,
			BaselineHistoryManifest manifest) throws IOException {
		List<RefusedBaselineDto> refused = new ArrayList<>();
		Map<String, BaselineHistoryManifest.Entry> entries = new LinkedHashMap<>();
		for (BaselineHistoryManifest.Entry entry : manifest.baselines()) {
			if (entry == null || entry.file() == null || entries.putIfAbsent(entry.file(), entry) != null) {
				refused.add(new RefusedBaselineDto(entry == null ? "?" : entry.label(),
						"The manifest names no file of its own for it."));
			}
		}
		// Unpacking and checking them all can take a while, so it comes before the lock.
		Map<String, Checked> checked = check(archive, entries, refused);

		// One import at a time, or two of the same archive would both find nothing there yet. Nothing
		// is read from the database before this, and the project may have been deleted meanwhile.
		Long projectId = project.getId();
		if (!projectRepository.lockProject(projectId)) {
			throw NoSuchProjectException.forName(project.getName());
		}
		Set<Taken> there = new HashSet<>();
		int automatic = 0;
		for (Baseline baseline : baselineStore.list(projectId)) {
			there.add(new Taken(baseline.getExportSha256(), baseline.getDateCreated().getTime()));
			automatic += baseline.isAutomatic() ? 1 : 0;
		}
		int imported = 0;
		int alreadyThere = 0;
		Map<String, User> users = new HashMap<>();
		try (Unzip zip = new Unzip(archive.open())) {
			while (zip.next()) {
				Checked baseline = checked.remove(zip.name());
				if (baseline == null) {
					zip.skip();
				} else if (there.add(new Taken(baseline.exportSha256(), baseline.taken().getTime()))) {
					baselineStore.importBaseline(projectId, new ImportedBaseline(baseline.name(),
							baseline.trigger(), user(baseline.createdBy(), users), baseline.createdBy(),
							baseline.taken(), baseline.contentFingerprint(), baseline.exportSha256(),
							zip.read(maxBytes)));
					imported++;
					automatic += baseline.name() == null ? 1 : 0;
				} else {
					zip.skip();
					alreadyThere++;
				}
			}
		}
		int keep = baselineService.getAutoKeep();
		return new BaselineHistoryImportDto(project.getName(), manifest.projectName(), imported,
				alreadyThere, refused, automatic > keep ? automatic + 1 - keep : 0, keep);
	}

	/** An entry whose export has been read and is what the manifest says it is. */
	private record Checked(String name, BaselineTrigger trigger, String createdBy, Date taken,
			String contentFingerprint, String exportSha256) {
	}

	private Map<String, Checked> check(Archive archive,
			Map<String, BaselineHistoryManifest.Entry> entries, List<RefusedBaselineDto> refused)
			throws IOException {
		Map<String, BaselineHistoryManifest.Entry> unseen = new LinkedHashMap<>(entries);
		Map<String, Checked> checked = new HashMap<>();
		long[] unpackedLeft = { maxBytes * MAX_UNPACKED_RATIO };
		try (Unzip zip = new Unzip(archive.open())) {
			while (zip.next()) {
				BaselineHistoryManifest.Entry entry = unseen.remove(zip.name());
				if (entry == null) {
					zip.skip();
					continue;
				}
				byte[] xmlGz = zip.read(maxBytes);
				try {
					checked.put(entry.file(), check(entry, xmlGz, unpackedLeft));
				} catch (RefusedException e) {
					refused.add(new RefusedBaselineDto(entry.label(), e.getMessage()));
				}
				if (unpackedLeft[0] <= 0) {
					throw new ImportException("The archive's baselines unpack to more than "
							+ maxBytes * MAX_UNPACKED_RATIO + " bytes.");
				}
			}
		}
		unseen.values().forEach(entry -> refused.add(new RefusedBaselineDto(entry.label(),
				"Its file is missing from the archive.")));
		return checked;
	}

	/** The baseline an entry describes, once its export has been checked against it. */
	private static Checked check(BaselineHistoryManifest.Entry entry, byte[] xmlGz,
			long[] unpackedLeft) throws RefusedException {
		BaselineTrigger trigger;
		try {
			trigger = BaselineTrigger.valueOf(String.valueOf(entry.trigger()));
		} catch (IllegalArgumentException e) {
			throw new RefusedException("This Requel doesn't know the reason \"" + entry.trigger()
					+ "\" for taking a baseline.");
		}
		String name = entry.name() == null || entry.name().isBlank() ? null : entry.name().trim();
		if (name == null && trigger == BaselineTrigger.MANUAL) {
			throw new RefusedException("It was taken by hand and has no name.");
		}
		if (tooLong(name) || tooLong(entry.createdBy())) {
			throw new RefusedException("Its name, or the username of who took it, is over "
					+ ValidationLimits.ARTIFACT_NAME_MAX + " characters.");
		}
		Date taken = date(entry.createdAt());
		String fingerprint = entry.contentFingerprint();
		if (fingerprint != null && !FINGERPRINT.matcher(fingerprint).matches()) {
			throw new RefusedException("Its content fingerprint can't be read.");
		}
		if (entry.exportSha256() == null || !SHA256.matcher(entry.exportSha256()).matches()) {
			throw new RefusedException("Its hash can't be read.");
		}
		if (!entry.exportSha256().equals(hashOfProjectExport(xmlGz, unpackedLeft))) {
			throw new RefusedException("Its content doesn't match its hash, so it was changed or damaged.");
		}
		return new Checked(name, trigger, entry.createdBy(), taken, fingerprint, entry.exportSha256());
	}

	private static boolean tooLong(String text) {
		return text != null && text.length() > ValidationLimits.ARTIFACT_NAME_MAX;
	}

	private static Date date(String createdAt) throws RefusedException {
		Instant taken;
		try {
			taken = Instant.parse(String.valueOf(createdAt));
		} catch (DateTimeParseException e) {
			throw new RefusedException("Its date can't be read.");
		}
		if (taken.isBefore(Instant.EPOCH)) {
			throw new RefusedException("Its date, " + taken + ", is too long ago.");
		}
		// It would stay the newest one, which the daily job compares the project with.
		if (taken.isAfter(Instant.now().plus(CLOCK_DIFFERENCE))) {
			throw new RefusedException("Its date, " + taken + ", is in the future.");
		}
		return Date.from(taken);
	}

	/** Who took it, if they have an account here. None is created. */
	private User user(String username, Map<String, User> users) {
		if (username == null) {
			return null;
		}
		if (!users.containsKey(username)) {
			try {
				users.put(username, userRepository.findUserByUsername(username));
			} catch (NoSuchUserException e) {
				users.put(username, null);
			}
		}
		return users.get(username);
	}

	/** Unpack and parse the export without holding it, and return its SHA-256. */
	private static String hashOfProjectExport(byte[] xmlGz, long[] unpackedLeft)
			throws RefusedException {
		try (InputStream unzipped = new GZIPInputStream(new ByteArrayInputStream(xmlGz))) {
			DigestInputStream xml = new DigestInputStream(new Limited(unzipped, MAX_XML_BYTES, unpackedLeft),
					MessageDigest.getInstance("SHA-256"));
			XMLStreamReader reader = SecureXml.createStreamReader(xml);
			while (reader.getEventType() != XMLStreamConstants.START_ELEMENT) {
				reader.next();
			}
			if (!"project".equals(reader.getLocalName())
					|| !PROJECT_NAMESPACE.equals(reader.getNamespaceURI())) {
				throw new RefusedException("It isn't a project export.");
			}
			while (reader.hasNext()) {
				reader.next();
			}
			xml.transferTo(OutputStream.nullOutputStream()); // whatever follows the document
			return HexFormat.of().formatHex(xml.getMessageDigest().digest());
		} catch (TooBigException e) {
			throw new RefusedException("Its export is over " + MAX_XML_BYTES + " bytes.");
		} catch (XMLStreamException e) {
			throw new RefusedException(e.getNestedException() instanceof TooBigException
					? "Its export is over " + MAX_XML_BYTES + " bytes."
					: "It isn't a project export.");
		} catch (IOException | ImportException e) {
			throw new RefusedException("It isn't a project export.");
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	// ---- reading what somebody uploaded -------------------------------------------------------

	private static final class TooBigException extends IOException {
		private static final long serialVersionUID = 1L;

		TooBigException(String message) {
			super(message);
		}
	}

	/** Stops a stream that unpacks to more than expected, itself or with those before it. */
	private static final class Limited extends FilterInputStream {
		private long left;
		private final long[] allLeft;

		Limited(InputStream in, long limit, long[] allLeft) {
			super(in);
			this.left = limit;
			this.allLeft = allLeft;
		}

		@Override
		public int read() throws IOException {
			int b = super.read();
			if (b >= 0) {
				count(1);
			}
			return b;
		}

		@Override
		public int read(byte[] bytes, int offset, int length) throws IOException {
			int read = super.read(bytes, offset, length);
			return read <= 0 ? read : count(read);
		}

		/** The JDK's XML parser closes what it reads at the end of the document; the hash isn't done. */
		@Override
		public void close() {
			// whoever opened the stream closes it
		}

		private int count(int read) throws TooBigException {
			left -= read;
			allLeft[0] -= read;
			if (left < 0 || allLeft[0] < 0) {
				throw new TooBigException("too big");
			}
			return read;
		}
	}

	/**
	 * Reads the archive's entries in order. The exports are stored as they are, so an archive
	 * unpacks to about its own size, and one that unpacks to more than the limit isn't one of ours.
	 */
	private final class Unzip implements AutoCloseable {
		private final ZipInputStream zip;
		private final byte[] buffer = new byte[8192];
		private long left = maxBytes;
		private ZipEntry entry;

		Unzip(InputStream in) {
			this.zip = new ZipInputStream(in);
		}

		boolean next() throws IOException {
			entry = zip.getNextEntry();
			return entry != null;
		}

		String name() {
			return entry.getName();
		}

		byte[] read(long limit) throws IOException {
			java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
			drain(out, limit);
			return out.toByteArray();
		}

		void skip() throws IOException {
			drain(OutputStream.nullOutputStream(), maxBytes);
		}

		private void drain(OutputStream out, long limit) throws IOException {
			long entryLeft = limit;
			for (int read; (read = zip.read(buffer)) > 0;) {
				left -= read;
				entryLeft -= read;
				if (left < 0) {
					throw new TooBigException("it unpacks to more than " + maxBytes + " bytes");
				}
				if (entryLeft < 0) {
					throw new TooBigException(name() + " is over " + limit + " bytes");
				}
				out.write(buffer, 0, read);
			}
		}

		@Override
		public void close() throws IOException {
			zip.close();
		}
	}
}
