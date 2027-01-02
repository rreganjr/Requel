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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.Baseline;
import com.rreganjr.requel.project.BaselineRecorder;
import com.rreganjr.requel.project.BaselineStore;
import com.rreganjr.requel.project.BaselineTrigger;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectAssistantSettingsStore;
import com.rreganjr.requel.project.StakeholderPermissionType;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditUserStakeholderCommand;
import com.rreganjr.requel.project.impl.StakeholderPermissionImpl;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.user.command.EditUserCommand;

/**
 * #649: a project's baseline history out to an archive and back. "Another server" is the same
 * project deleted and made again: its row, its items and its baselines all get new ids.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "requel.gateway.write.enabled=true")
public class BaselineHistoryArchiveIT extends AbstractIntegrationTestCase {

	private static final String PASSWORD = "history-test";

	@Autowired
	private MockMvc mockMvc;
	@Autowired
	private ObjectMapper objectMapper;
	@Autowired
	private BaselineStore baselineStore;
	@Autowired
	private BaselineRecorder baselineRecorder;
	@Autowired
	private BaselineService baselineService;
	@Autowired
	private BaselineHistoryService historyService;
	@Autowired
	private JdbcTemplate jdbc;
	@Autowired
	private ProjectAssistantSettingsStore assistantSettingsStore;

	private User admin;
	private String token;
	private String ts;
	private String name;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
		token = login("admin", "admin");
		ts = Long.toString(System.nanoTime());
		name = "history " + ts;
		newProject(name);
	}

	// ---- out and back -------------------------------------------------------------------------

	/** AC: the copy has the same baselines: names, reasons, dates, takers and hashes. */
	@Test
	void theHistoryMovesToACopyOfTheProjectOnAnotherServer() throws Exception {
		aHistory();
		List<String> before = history();
		assertThat(before).hasSize(5);
		// A named one taken when nothing had changed since the daily one has the same content.
		assertThat(baseline("Signed off").getExportSha256()).isEqualTo(baselineStore.list(projectId())
				.stream().filter(b -> b.getTrigger() == BaselineTrigger.DAILY).findFirst().orElseThrow()
				.getExportSha256());
		byte[] archive = export(token);

		moveToAnotherServer();
		assertThat(history()).isEmpty();
		JsonNode result = ok(importArchive(token, name, false, archive));

		assertThat(result.get("imported").asInt()).as(result.toString()).isEqualTo(5);
		assertThat(result.get("alreadyThere").asInt()).isZero();
		assertThat(result.get("refused")).isEmpty();
		assertThat(history()).isEqualTo(before);
		assertThat(baselineStore.list(projectId())).allSatisfy(b -> {
			assertThat(b.getDateImported()).isNotNull();
			assertThat(b.getProjectId()).isEqualTo(projectId());
		});
	}

	/** AC: importing the same archive twice adds nothing the second time. */
	@Test
	void importingItAgainAddsNothing() throws Exception {
		aHistory();
		byte[] archive = export(token);
		JsonNode sameServer = ok(importArchive(token, name, false, archive));
		assertThat(sameServer.get("imported").asInt()).isZero();
		assertThat(sameServer.get("alreadyThere").asInt()).isEqualTo(5);

		moveToAnotherServer();
		ok(importArchive(token, name, false, archive));
		// Renaming one here doesn't make it another baseline.
		Baseline signedOff = baseline("Signed off");
		ok(command(token, "EditBaseline", Map.of("projectName", name, "baselineId",
				signedOff.getId(), "name", "Approved")));
		List<String> once = history();
		JsonNode again = ok(importArchive(token, name, false, archive));
		assertThat(again.get("imported").asInt()).isZero();
		assertThat(again.get("alreadyThere").asInt()).isEqualTo(5);
		assertThat(history()).isEqualTo(once);
	}

	/** AC: an imported baseline can be compared, downloaded and restored like any other. */
	@Test
	void anImportedBaselineWorksLikeAnyOther() throws Exception {
		aHistory();
		byte[] archive = export(token);
		byte[] signedOffXml = read(token, "/baselines/" + baseline("Signed off").getId() + "/xml");
		moveToAnotherServer();
		ok(importArchive(token, name, false, archive));
		long signedOff = baseline("Signed off").getId();

		assertThat(read(token, "/baselines/" + signedOff + "/xml")).isEqualTo(signedOffXml);
		JsonNode diff = objectMapper.readTree(read(token, "/baselines/diff?from=" + signedOff
				+ "&to=" + baseline("Two goals").getId()));
		assertThat(diff.get("entities")).hasSize(1);
		assertThat(diff.get("entities").get(0).get("name").asString()).isEqualTo("Second goal");
		assertThat(diff.get("entities").get(0).get("change").asString()).isEqualTo("ADDED");

		JsonNode restored = ok(command(token, "RestoreBaseline", Map.of("projectName", name,
				"baselineId", signedOff)));
		assertThat(goals(restored.get("name").asString())).containsExactly("First goal");
		ok(command(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				signedOff)));
		assertThat(goals(name)).containsExactly("First goal");
	}

	/**
	 * A creator who isn't a stakeholder is only an id in the XML, and on another server that id is
	 * someone else. Restoring a baseline taken here finds them; an imported one doesn't look.
	 */
	@Test
	void restoringAnImportedBaselineDoesNotTakeAnotherServersUserIdsForItsOwn() throws Exception {
		String former = "former-" + ts;
		createUser(former);
		goal("First goal");
		jdbc.update("UPDATE goals SET created_by_id = (SELECT id FROM users WHERE username = ?)"
				+ " WHERE projectordomain_id = ?", former, projectId());
		take(BaselineTrigger.MANUAL, "v1", admin);
		byte[] archive = export(token);

		ok(command(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				baseline("v1").getId())));
		assertThat(creatorOfTheGoal()).isEqualTo(former);

		moveToAnotherServer();
		ok(importArchive(token, name, false, archive));
		ok(command(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				baseline("v1").getId())));
		assertThat(creatorOfTheGoal()).isEqualTo("admin");
	}

	/**
	 * Somebody who may only edit the project can import a baseline they wrote. An administrator who
	 * restores it must not create an account whose password they know, as an import of the file would.
	 */
	@Test
	void restoringABaselineNeverSetsAPassword() throws Exception {
		String planted = "planted-" + ts;
		String xml = new String(baselineService.export(getProjectRepository().findProjectByName(name)),
				StandardCharsets.UTF_8);
		String user = "<user-stakeholder id=\"STK_999991\" createdBy=\"USR_1\" revision=\"1\">"
				+ "<user id=\"USR_999991\"><username>" + planted + "</username><password>"
				// unsalted MD5, as Requel 1.x wrote it, of "known"
				+ java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("MD5")
						.digest("known".getBytes(StandardCharsets.UTF_8)))
				+ "</password><name>P</name><emailAddress>p@example.com</emailAddress><organization"
				+ " name=\"HistoryOrg\"/><editable>true</editable></user></user-stakeholder>";
		byte[] forged = xml.replace("</stakeholders>", user + "</stakeholders>")
				.getBytes(StandardCharsets.UTF_8);
		// What an administrator's import of the same file does, by design: old accounts keep working.
		ok(mockMvc.perform(multipart("/api/commands/ImportProject")
				.file(new MockMultipartFile("input", "", "application/json", "{}".getBytes()))
				.file(new MockMultipartFile("file", "p.xml", "application/xml", new String(forged,
						StandardCharsets.UTF_8).replace(planted, "control-" + ts)
						.getBytes(StandardCharsets.UTF_8)))
				.header("Authorization", "Bearer " + token)).andReturn());
		assertThat(signIn("control-" + ts, "known")).isEqualTo(200);
		take(BaselineTrigger.MANUAL, "Signed off", admin);
		Map<String, byte[]> files = unzip(export(token));
		ObjectNode manifest = (ObjectNode) objectMapper.readTree(files.get("manifest.json"));
		files.put(entry(manifest, "Signed off").get("file").asString(), BaselineService.gzip(forged));
		entry(manifest, "Signed off").put("exportSha256", BaselineService.sha256(forged))
				.put("name", "Forged");
		files.put("manifest.json", objectMapper.writeValueAsBytes(manifest));
		assertThat(ok(importArchive(token, name, false, zip(files))).get("imported").asInt()).isEqualTo(1);

		ok(command(token, "RestoreBaseline", Map.of("projectName", name, "baselineId",
				baseline("Forged").getId())));

		assertThat(getUserRepository().findUserByUsername(planted)).isNotNull();
		assertThat(signIn(planted, "known")).isEqualTo(401);
	}

	private int signIn(String username, String password) throws Exception {
		return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("username", username, "password",
						password)))).andReturn().getResponse().getStatus();
	}

	/** Two at once are one after the other: the second finds what the first stored. */
	@Test
	void twoImportsOfTheSameArchiveAtOnceStoreItOnce() throws Exception {
		aHistory();
		byte[] archive = export(token);
		moveToAnotherServer();
		var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
		try {
			var together = new java.util.concurrent.CyclicBarrier(2);
			List<java.util.concurrent.Future<JsonNode>> imports = new ArrayList<>();
			for (int i = 0; i < 2; i++) {
				imports.add(pool.submit(() -> {
					together.await();
					return ok(importArchive(token, name, false, archive));
				}));
			}
			int imported = 0;
			int alreadyThere = 0;
			for (var each : imports) {
				imported += each.get().get("imported").asInt();
				alreadyThere += each.get().get("alreadyThere").asInt();
			}
			assertThat(imported).isEqualTo(5);
			assertThat(alreadyThere).isEqualTo(5);
		} finally {
			pool.shutdown();
		}
		assertThat(baselineStore.list(projectId())).hasSize(5);
	}

	/** What a restore is undone with must survive its own pruning, whatever dates were imported. */
	@Test
	void theBaselineJustTakenIsNeverPruned() throws Exception {
		take(BaselineTrigger.DAILY, null, null);
		byte[] archive = edit(export(token), m -> {
			ArrayNode baselines = (ArrayNode) m.get("baselines");
			((ObjectNode) baselines.get(0)).put("createdAt", Instant.now().plusSeconds(200).toString());
		});
		ok(importArchive(token, name, false, archive));
		BaselineService target = AopTestUtils.getTargetObject(baselineService);
		int keep = target.getAutoKeep();
		target.setAutoKeep(1);
		try {
			take(BaselineTrigger.PRE_RESTORE, null, admin);
			assertThat(baselineStore.list(projectId())).extracting(Baseline::getTrigger)
					.contains(BaselineTrigger.PRE_RESTORE);
		} finally {
			target.setAutoKeep(keep);
		}
	}

	/** Its AI definitions are instructions nobody here has read, so they start switched off. */
	@Test
	void anImportedBaselinesAiDefinitionsStartSwitchedOffAndNeedTheApp() throws Exception {
		ok(command(token, "CreateAssistantDefinition", Map.of("projectName", name, "kind", "POLICY",
				"key", "tone", "displayName", "tone", "scope", List.of(), "contextProviders",
				List.of("entity"), "instructions", "Be brief.\n\n{{vocabulary}}", "vocabulary",
				List.of(Map.of("type", "TONE", "description", "the tone is wrong")), "localOnly", false)));
		take(BaselineTrigger.MANUAL, "v1", admin);
		long local = baseline("v1").getId();
		byte[] archive = edit(export(token), m -> entry(m, "v1").put("name", "imported")
				.put("createdAt", "2026-01-02T03:04:05Z"));
		ok(importArchive(token, name, false, archive));

		restoreDefinitions(local);
		assertThat(assistantSettingsStore.disabledAssistants(projectId())).doesNotContain("tone");
		restoreDefinitions(baseline("imported").getId());
		assertThat(assistantSettingsStore.disabledAssistants(projectId())).contains("tone");

		MvcResult gateway = mockMvc.perform(post("/api/gateway/commands/RestoreBaselineOverProject")
				.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("projectName", name, "baselineId", local,
						"restore", List.of("AI_DEFINITIONS"))))).andReturn();
		assertThat(gateway.getResponse().getStatus()).isEqualTo(403);
		assertThat(gateway.getResponse().getContentAsString()).contains("NOT_ALLOWED");
		// nor as a new project, whose definitions the client could then switch on
		assertThat(restoreAsNewOverTheGateway(baseline("imported").getId())).isEqualTo(403);
		assertThat(restoreAsNewOverTheGateway(local)).isEqualTo(200);
	}

	private int restoreAsNewOverTheGateway(long baselineId) throws Exception {
		return mockMvc.perform(post("/api/gateway/commands/RestoreBaseline")
				.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("projectName", name, "baselineId",
						baselineId)))).andReturn().getResponse().getStatus();
	}

	private void restoreDefinitions(long baselineId) throws Exception {
		ok(command(token, "RestoreBaselineOverProject", Map.of("projectName", name, "baselineId",
				baselineId, "restore", List.of("AI_DEFINITIONS"))));
	}

	/** Who took it stays as text when they have no account here, and nobody gets one. */
	@Test
	void aTakerWithNoAccountHereIsKeptAsText() throws Exception {
		String member = "member-" + ts;
		createUser(member);
		take(BaselineTrigger.MANUAL, "By a member", getUserRepository().findUserByUsername(member));
		take(BaselineTrigger.MANUAL, "By a stranger", admin);
		take(BaselineTrigger.DAILY, null, null);
		byte[] archive = edit(export(token), manifest -> entry(manifest, "By a stranger")
				.put("createdBy", "nobody-" + ts));
		moveToAnotherServer();
		ok(importArchive(token, name, false, archive));

		JsonNode list = objectMapper.readTree(read(token, "/baselines"));
		Map<String, JsonNode> byName = new HashMap<>();
		list.forEach(b -> byName.put(b.get("name").asString("null"), b));
		assertThat(byName.get("By a member").get("createdBy").asString()).contains(member);
		assertThat(byName.get("By a member").get("createdByName").asString()).isEqualTo(member);
		assertThat(byName.get("By a stranger").get("createdBy").isNull()).isTrue();
		assertThat(byName.get("By a stranger").get("createdByName").asString()).isEqualTo("nobody-" + ts);
		assertThat(byName.get("null").get("createdByName").isNull()).isTrue();
		assertThat(byName.get("null").get("importedAt").isNull()).isFalse();
		take(BaselineTrigger.MANUAL, "Taken here", admin);
		assertThat(objectMapper.readTree(read(token, "/baselines")).get(0).get("importedAt").isNull())
				.isTrue();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE username = ?",
				Integer.class, "nobody-" + ts)).isZero();

		// and it goes on to the next server as it is
		assertThat(manifestOf(export(token)).toString()).contains("nobody-" + ts);
	}

	/** Imported automatic baselines are pruned like local ones, oldest first; named ones stay. */
	@Test
	void importedAutomaticBaselinesArePrunedLikeLocalOnes() throws Exception {
		take(BaselineTrigger.MANUAL, "Oldest, and named", admin);
		for (int i = 0; i < 4; i++) {
			take(BaselineTrigger.DAILY, null, null);
		}
		byte[] archive = export(token);
		moveToAnotherServer();
		BaselineService target = AopTestUtils.getTargetObject(baselineService);
		int keep = target.getAutoKeep();
		target.setAutoKeep(3);
		try {
			JsonNode result = ok(importArchive(token, name, false, archive));
			assertThat(result.get("imported").asInt()).isEqualTo(5);
			assertThat(result.get("toBePruned").asInt()).isEqualTo(2);
			assertThat(result.get("automaticKept").asInt()).isEqualTo(3);
			List<Baseline> automatic = baselineStore.list(projectId()).stream()
					.filter(Baseline::isAutomatic).toList();
			assertThat(automatic).hasSize(4);

			take(BaselineTrigger.DAILY, null, null);
			// The new one and the two newest before it: the oldest two went, as it said.
			assertThat(baselineStore.list(projectId())).filteredOn(Baseline::isAutomatic).hasSize(3)
					.extracting(Baseline::getId).contains(automatic.get(0).getId(),
							automatic.get(1).getId())
					.doesNotContain(automatic.get(2).getId(), automatic.get(3).getId());
			assertThat(baseline("Oldest, and named")).isNotNull();
		} finally {
			target.setAutoKeep(keep);
		}
	}

	@Test
	void aProjectWithNoBaselinesHasAnEmptyArchive() throws Exception {
		byte[] archive = export(token);
		assertThat(manifestOf(archive).get("baselines")).isEmpty();
		assertThat(ok(importArchive(token, name, false, archive)).get("imported").asInt()).isZero();
	}

	// ---- refusals -----------------------------------------------------------------------------

	/** AC: an archive from another project is refused unless the user confirms it. */
	@Test
	void anotherProjectsArchiveNeedsConfirming() throws Exception {
		aHistory();
		byte[] archive = export(token);
		String other = "other " + ts;
		newProject(other);

		MvcResult refused = importArchive(token, other, false, archive);
		assertThat(refused.getResponse().getStatus()).isEqualTo(409);
		JsonNode error = objectMapper.readTree(refused.getResponse().getContentAsString());
		assertThat(error.get("error").asString()).isEqualTo("OTHER_PROJECT");
		assertThat(error.get("message").asString()).contains(name).contains(other);
		assertThat(baselineStore.list(getProjectRepository().findProjectByName(other).getId())).isEmpty();

		JsonNode result = ok(importArchive(token, other, true, archive));
		assertThat(result.get("imported").asInt()).isEqualTo(5);
		assertThat(result.get("archiveProjectName").asString()).isEqualTo(name);
	}

	/** One bad entry is refused with its reason, and the rest are imported. */
	@Test
	void anEntryThatCannotBeTrustedIsRefusedAndTheRestAreImported() throws Exception {
		for (String baseline : List.of("tampered", "missing", "not a project", "new reason", "future",
				"no date", "long ago", "no hash", "not gzip", "fine")) {
			take(BaselineTrigger.MANUAL, baseline, admin);
		}
		Map<String, byte[]> files = unzip(export(token));
		ObjectNode manifest = (ObjectNode) objectMapper.readTree(files.get("manifest.json"));
		files.put(entry(manifest, "tampered").get("file").asString(), BaselineService.gzip(
				"<project xmlns=\"http://www.rreganjr.com/requel\"/>".getBytes(StandardCharsets.UTF_8)));
		files.remove(entry(manifest, "missing").get("file").asString());
		byte[] page = "<html><project/></html>".getBytes(StandardCharsets.UTF_8);
		files.put(entry(manifest, "not a project").get("file").asString(), BaselineService.gzip(page));
		entry(manifest, "not a project").put("exportSha256", BaselineService.sha256(page));
		entry(manifest, "new reason").put("trigger", "BEFORE_LUNCH");
		entry(manifest, "future").put("createdAt", Instant.now().plus(1, ChronoUnit.HOURS).toString());
		entry(manifest, "long ago").put("createdAt", "-999999999-01-01T00:00:00Z");
		entry(manifest, "no date").put("createdAt", "yesterday");
		entry(manifest, "no hash").putNull("exportSha256");
		files.put(entry(manifest, "not gzip").get("file").asString(), new byte[] { 1, 2, 3 });
		((ArrayNode) manifest.get("baselines")).addNull();
		files.put("manifest.json", objectMapper.writeValueAsBytes(manifest));
		files.put("../../etc/passwd", new byte[] { 1 }); // not in the manifest, so not looked at
		moveToAnotherServer();

		JsonNode result = ok(importArchive(token, name, false, zip(files)));

		assertThat(result.get("imported").asInt()).isEqualTo(1);
		assertThat(baselineStore.list(projectId())).extracting(Baseline::getName)
				.containsExactly("fine");
		Map<String, String> reasons = new HashMap<>();
		result.get("refused").forEach(r -> reasons.put(r.get("baseline").asString(),
				r.get("reason").asString()));
		assertThat(reasons).hasSize(10);
		assertThat(reasons.get("tampered")).contains("doesn't match its hash");
		assertThat(reasons.get("missing")).contains("missing");
		assertThat(reasons.get("not a project")).contains("isn't a project export");
		assertThat(reasons.get("not gzip")).contains("isn't a project export");
		assertThat(reasons.get("new reason")).contains("BEFORE_LUNCH");
		assertThat(reasons.get("future")).contains("in the future");
		assertThat(reasons.get("long ago")).contains("too long ago");
		assertThat(reasons.get("no date")).contains("date can't be read");
		assertThat(reasons.get("no hash")).contains("hash can't be read");
	}

	@Test
	void aFileThatIsNotAnArchiveThisRequelReadsIsRefused() throws Exception {
		take(BaselineTrigger.MANUAL, "v1", admin);
		byte[] archive = export(token);
		assertRefused(400, "no manifest.json", "not a zip".getBytes(StandardCharsets.UTF_8));
		assertRefused(400, "no manifest.json", zip(Map.of("readme.txt", new byte[] { 1 })));
		assertRefused(400, "can't be read", zip(Map.of("manifest.json", new byte[] { '{' })));
		assertRefused(400, "something else", zip(Map.of("manifest.json",
				"{\"name\":\"an npm package\"}".getBytes(StandardCharsets.UTF_8))));
		assertRefused(400, "format version 2", edit(archive, m -> m.put("formatVersion", 2)));
		assertRefused(400, "the limit is 10000", edit(archive, m -> {
			ArrayNode baselines = (ArrayNode) m.get("baselines");
			while (baselines.size() <= 10_000) {
				baselines.addNull();
			}
		}));
		assertRefused(400, "manifest.json is over", edit(archive,
				m -> m.put("filler", "x".repeat(5 * 1024 * 1024))));
		// what a dropped download leaves: no manifest, which is written last
		assertRefused(400, "", java.util.Arrays.copyOf(archive, archive.length / 2));
	}

	@Test
	void anArchiveOverTheLimitIsRefused() throws Exception {
		take(BaselineTrigger.MANUAL, "v1", admin);
		byte[] archive = export(token);
		Map<String, byte[]> files = unzip(archive);
		files.put("filler", new byte[archive.length]); // a few bytes zipped, too many unzipped
		byte[] bomb = zip(files);
		BaselineHistoryService target = AopTestUtils.getTargetObject(historyService);
		long max = target.getMaxBytes();
		try {
			target.setMaxBytes(archive.length - 1);
			assertRefused(400, "the limit is " + (archive.length - 1), archive);
			target.setMaxBytes(bomb.length + 100);
			assertRefused(400, "unpacks to more than", bomb);

			// exports that are small packed, and together unpack to more than any real history
			String padding = "<project xmlns=\"http://www.rreganjr.com/requel\">" + " ".repeat(4_000_000)
					+ "</project>";
			files = unzip(archive);
			ObjectNode manifest = (ObjectNode) objectMapper.readTree(files.get("manifest.json"));
			for (int i = 0; i < 3; i++) {
				ObjectNode entry = entry(manifest, "v1").deepCopy().put("file", "big" + i)
						.put("exportSha256", BaselineService.sha256(padding.getBytes(StandardCharsets.UTF_8)));
				((ArrayNode) manifest.get("baselines")).add(entry);
				files.put("big" + i, BaselineService.gzip(padding.getBytes(StandardCharsets.UTF_8)));
			}
			files.put("manifest.json", objectMapper.writeValueAsBytes(manifest));
			byte[] padded = zip(files);
			target.setMaxBytes(500_000);
			assertRefused(400, "unpack to more than 10000000 bytes", padded);
		} finally {
			target.setMaxBytes(max);
		}
	}

	/** AC: import needs Project[Edit]; export needs read access. */
	@Test
	void permissions() throws Exception {
		take(BaselineTrigger.MANUAL, "v1", admin);
		String reader = "reader-" + ts;
		String outsider = "outsider-" + ts;
		createUser(reader);
		createUser(outsider);
		EditUserStakeholderCommand stakeholder = getProjectCommandFactory().newEditUserStakeholderCommand();
		stakeholder.setEditedBy(admin);
		stakeholder.setProjectOrDomain(getProjectRepository().findProjectByName(name));
		stakeholder.setUsername(reader);
		stakeholder.setStakeholderPermissions(java.util.Set.of(StakeholderPermissionImpl
				.generatePermissionKey(Goal.class, StakeholderPermissionType.Edit)));
		getCommandHandler().execute(stakeholder);

		byte[] archive = export(login(reader, PASSWORD));
		assertThat(importArchive(login(reader, PASSWORD), name, false, archive).getResponse()
				.getStatus()).isEqualTo(403);
		String stranger = login(outsider, PASSWORD);
		assertThat(importArchive(stranger, name, false, archive).getResponse().getStatus()).isEqualTo(403);
		assertThat(status(stranger, "/api/projects/" + name + "/baselines/archive")).isEqualTo(403);
		assertThat(status(stranger, "/api/gateway/query/projects/" + name + "/baselines/archive"))
				.isEqualTo(403);
		assertThat(status(token, "/api/projects/no such project/baselines/archive")).isEqualTo(404);
		assertThat(mockMvc.perform(multipart("/api/gateway/commands/ImportBaselineHistory")
				.file(input(name, false)).file(archiveFile(archive))
				.header("Authorization", "Bearer " + stranger)).andReturn().getResponse().getStatus())
				.isEqualTo(403);
		MvcResult unknown = mockMvc.perform(get("/api/gateway/query/projects/{name}/baselines/archive",
				"no such project").header("Authorization", "Bearer " + token)).andReturn();
		assertThat(unknown.getResponse().getStatus()).isEqualTo(404);
		// The server writes the reason as JSON, and answers 500 if the response is already a zip.
		assertThat(unknown.getResponse().getContentType()).isNull();
		assertThat(baselineStore.list(projectId())).hasSize(1);
	}

	/** A project file still has its own limit, though an upload may be larger now. */
	@Test
	void aProjectFileKeepsItsOwnLimit() throws Exception {
		MvcResult result = mockMvc.perform(multipart("/api/commands/ImportProject")
				.file(new MockMultipartFile("input", "", "application/json", "{}".getBytes()))
				.file(new MockMultipartFile("file", "big.xml", "application/xml",
						new byte[10 * 1024 * 1024 + 1]))
				.header("Authorization", "Bearer " + token)).andReturn();
		assertThat(result.getResponse().getStatus()).isEqualTo(400);
		assertThat(result.getResponse().getContentAsString()).contains("the limit is 10485760");
	}

	/** #708: an import keeps the file's bytes, so the upload is closed, for a file it refuses too. */
	@Test
	void theStreamOfAnUploadedProjectFileIsClosed() throws Exception {
		byte[] exported = baselineService.export(getProjectRepository().findProjectByName(name));
		assertThat(importClosingItsStream(exported)).isEqualTo(200);
		assertThat(importClosingItsStream("not a project file".getBytes(StandardCharsets.UTF_8)))
				.isEqualTo(400);
	}

	/** @return the status of the answer */
	private int importClosingItsStream(byte[] content) throws Exception {
		List<InputStream> opened = new ArrayList<>();
		List<InputStream> closed = new ArrayList<>();
		MockMultipartFile upload = new MockMultipartFile("file", "project.xml", "application/xml", content) {
			@Override
			public InputStream getInputStream() throws IOException {
				InputStream stream = new FilterInputStream(super.getInputStream()) {
					@Override
					public void close() throws IOException {
						closed.add(this);
						super.close();
					}
				};
				opened.add(stream);
				return stream;
			}
		};
		MvcResult result = mockMvc.perform(multipart("/api/commands/ImportProject")
				.file(new MockMultipartFile("input", "", "application/json", "{}".getBytes()))
				.file(upload).header("Authorization", "Bearer " + token)).andReturn();
		assertThat(opened).isNotEmpty();
		assertThat(closed).containsAll(opened);
		return result.getResponse().getStatus();
	}

	// ---- the gateway --------------------------------------------------------------------------

	/** What the CLI uses: the archive over the gateway's reads, and back as an upload. */
	@Test
	void theGatewayExportsAndImports() throws Exception {
		aHistory();
		MvcResult download = mockMvc.perform(get("/api/gateway/query/projects/{name}/baselines/archive",
				name).header("Authorization", "Bearer " + token)).andReturn();
		assertThat(download.getResponse().getStatus()).isEqualTo(200);
		byte[] archive = download.getResponse().getContentAsByteArray();
		assertThat(manifestOf(archive).get("baselines")).hasSize(5);
		String other = "other " + ts;
		newProject(other);

		MvcResult refused = mockMvc.perform(gatewayImport(other, false, archive)).andReturn();
		assertThat(refused.getResponse().getStatus()).isEqualTo(409);
		assertThat(refused.getResponse().getContentAsString()).contains("CONFLICT").contains(name);
		MvcResult imported = mockMvc.perform(gatewayImport(other, true, archive)).andReturn();
		assertThat(imported.getResponse().getStatus())
				.as(imported.getResponse().getContentAsString()).isEqualTo(200);
		assertThat(objectMapper.readTree(imported.getResponse().getContentAsString())
				.get("imported").asInt()).isEqualTo(5);

		MvcResult notAnArchive = mockMvc.perform(gatewayImport(other, true, new byte[] { 1 })).andReturn();
		assertThat(notAnArchive.getResponse().getStatus()).isEqualTo(400);
		MvcResult takesNoFile = mockMvc.perform(multipart("/api/gateway/commands/EditGoal")
				.file(new MockMultipartFile("file", "x", null, archive))
				.header("Authorization", "Bearer " + token)).andReturn();
		assertThat(takesNoFile.getResponse().getStatus()).isEqualTo(400);
		assertThat(takesNoFile.getResponse().getContentAsString()).contains("take a file");
	}

	/** An MCP client can only send JSON. The audit log keeps the command and not the archive. */
	@Test
	void theArchiveCanBeBase64AndIsLeftOutOfTheAuditLog() throws Exception {
		aHistory();
		byte[] archive = export(token);
		String other = "other " + ts;
		newProject(other);
		String base64 = Base64.getEncoder().encodeToString(archive);
		MvcResult imported = mockMvc.perform(post("/api/gateway/commands/ImportBaselineHistory")
				.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("projectName", other,
						"confirmOtherProject", true, "contentBase64", base64)))).andReturn();
		assertThat(imported.getResponse().getStatus())
				.as(imported.getResponse().getContentAsString()).isEqualTo(200);
		assertThat(objectMapper.readTree(imported.getResponse().getContentAsString())
				.get("imported").asInt()).isEqualTo(5);
		assertThat(jdbc.queryForList("SELECT * FROM command_audit_log WHERE command_type ="
				+ " 'ImportBaselineHistory' AND project_id = "
				+ getProjectRepository().findProjectByName(other).getId()))
				.singleElement().satisfies(row -> assertThat(row.toString()).contains(other)
						.doesNotContain(base64.substring(0, 60)));

		assertThat(command(token, "ImportBaselineHistory", Map.of("projectName", name))
				.getResponse().getStatus()).isEqualTo(400);
		assertThat(command(token, "ImportBaselineHistory", Map.of("projectName", name,
				"contentBase64", "?")).getResponse().getStatus()).isEqualTo(400);
	}

	// ---- helpers ------------------------------------------------------------------------------

	/** Five: a daily one, one named with the same content, and one of each other reason. */
	private void aHistory() throws Exception {
		goal("First goal");
		take(BaselineTrigger.DAILY, null, null);
		take(BaselineTrigger.MANUAL, "Signed off", admin);
		goal("Second goal");
		take(BaselineTrigger.PRE_IMPORT, null, admin);
		take(BaselineTrigger.PRE_RESTORE, null, admin);
		take(BaselineTrigger.MANUAL, "Two goals", admin);
	}

	private void take(BaselineTrigger trigger, String baselineName, User by) {
		Project project = getProjectRepository().findProjectByName(name);
		baselineRecorder.take(project, trigger, baselineName, by);
	}

	/** Each of the project's baselines, newest first, without what another server changes: the ids. */
	private List<String> history() {
		return baselineStore.list(projectId()).stream().map(b -> b.getName() + " | " + b.getTrigger()
				+ " | " + b.getDateCreated().getTime() + " | " + b.getCreatedByName() + " | "
				+ b.getExportSha256() + " | " + b.getContentFingerprint() + " | " + b.getSizeBytes())
				.toList();
	}

	private Baseline baseline(String baselineName) {
		return baselineStore.list(projectId()).stream()
				.filter(b -> baselineName.equals(b.getName())).findFirst().orElse(null);
	}

	private Long projectId() {
		return getProjectRepository().findProjectByName(name).getId();
	}

	/** The project's items on a server that has never seen it: exported, deleted and imported. */
	private void moveToAnotherServer() throws Exception {
		byte[] xml = baselineService.export(getProjectRepository().findProjectByName(name));
		ok(command(token, "DeleteProject", Map.of("projectName", name)));
		MvcResult result = mockMvc.perform(multipart("/api/commands/ImportProject")
				.file(new MockMultipartFile("input", "", "application/json",
						objectMapper.writeValueAsBytes(Map.of("name", name))))
				.file(new MockMultipartFile("file", "project.xml", "application/xml", xml))
				.header("Authorization", "Bearer " + token)).andReturn();
		assertThat(ok(result).get("name").asString()).isEqualTo(name);
	}

	private byte[] export(String as) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/projects/{name}/baselines/archive", name)
				.header("Authorization", "Bearer " + as)).andReturn();
		assertThat(result.getResponse().getStatus()).isEqualTo(200);
		assertThat(result.getResponse().getContentType()).isEqualTo("application/zip");
		assertThat(result.getResponse().getHeader("Content-Disposition"))
				.contains("history_" + ts + "-baselines.zip");
		return result.getResponse().getContentAsByteArray();
	}

	private MvcResult importArchive(String as, String into, boolean confirm, byte[] archive)
			throws Exception {
		return mockMvc.perform(multipart("/api/commands/ImportBaselineHistory")
				.file(input(into, confirm)).file(archiveFile(archive))
				.header("Authorization", "Bearer " + as)).andReturn();
	}

	private org.springframework.test.web.servlet.RequestBuilder gatewayImport(String into,
			boolean confirm, byte[] archive) throws Exception {
		return multipart("/api/gateway/commands/ImportBaselineHistory").file(input(into, confirm))
				.file(archiveFile(archive)).header("Authorization", "Bearer " + token);
	}

	private MockMultipartFile input(String into, boolean confirm) throws Exception {
		return new MockMultipartFile("input", "", "application/json", objectMapper.writeValueAsBytes(
				Map.of("projectName", into, "confirmOtherProject", confirm)));
	}

	private static MockMultipartFile archiveFile(byte[] archive) {
		return new MockMultipartFile("file", "history.zip", "application/zip", archive);
	}

	private void assertRefused(int status, String message, byte[] archive) throws Exception {
		int before = baselineStore.list(projectId()).size();
		MvcResult result = importArchive(token, name, false, archive);
		assertThat(result.getResponse().getStatus()).as(message).isEqualTo(status);
		assertThat(objectMapper.readTree(result.getResponse().getContentAsString()).get("message")
				.asString()).contains(message);
		assertThat(baselineStore.list(projectId())).hasSize(before);
	}

	private JsonNode manifestOf(byte[] archive) throws Exception {
		return objectMapper.readTree(unzip(archive).get("manifest.json"));
	}

	private byte[] edit(byte[] archive, Consumer<ObjectNode> change) throws Exception {
		Map<String, byte[]> files = unzip(archive);
		ObjectNode manifest = (ObjectNode) objectMapper.readTree(files.get("manifest.json"));
		change.accept(manifest);
		files.put("manifest.json", objectMapper.writeValueAsBytes(manifest));
		return zip(files);
	}

	private static ObjectNode entry(JsonNode manifest, String baselineName) {
		for (JsonNode entry : manifest.get("baselines")) {
			if (baselineName.equals(entry.path("name").asString(null))) {
				return (ObjectNode) entry;
			}
		}
		throw new AssertionError(baselineName);
	}

	private static Map<String, byte[]> unzip(byte[] archive) throws Exception {
		Map<String, byte[]> files = new LinkedHashMap<>();
		try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(archive))) {
			for (ZipEntry entry; (entry = zip.getNextEntry()) != null;) {
				files.put(entry.getName(), zip.readAllBytes());
			}
		}
		return files;
	}

	private static byte[] zip(Map<String, byte[]> files) throws Exception {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		try (ZipOutputStream zip = new ZipOutputStream(out)) {
			for (Map.Entry<String, byte[]> file : new ArrayList<>(files.entrySet())) {
				zip.putNextEntry(new ZipEntry(file.getKey()));
				zip.write(file.getValue());
				zip.closeEntry();
			}
		}
		return out.toByteArray();
	}

	private List<String> goals(String projectName) {
		return getProjectRepository().findProjectByName(projectName).getGoals().stream()
				.map(Goal::getName).toList();
	}

	private String creatorOfTheGoal() {
		return jdbc.queryForObject("SELECT u.username FROM goals g JOIN users u ON u.id ="
				+ " g.created_by_id WHERE g.projectordomain_id = ?", String.class, projectId());
	}

	private void goal(String goalName) throws Exception {
		ok(command(token, "EditGoal", Map.of("projectName", name, "name", goalName, "text", "")));
	}

	private void newProject(String projectName) throws Exception {
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName(projectName);
		cmd.setText("");
		cmd.setOrganizationName("HistoryOrg");
		getCommandHandler().execute(cmd);
	}

	private void createUser(String username) throws Exception {
		EditUserCommand cmd = getUserCommandFactory().newEditUserCommand();
		cmd.setEditedBy(admin);
		cmd.setUsername(username);
		cmd.setPassword(PASSWORD);
		cmd.setRepassword(PASSWORD);
		cmd.setName(username);
		cmd.setEmailAddress(username + "@example.com");
		cmd.setPhoneNumber("");
		cmd.setOrganizationName("HistoryOrg");
		cmd.addUserRoleName("ProjectUserRole");
		getCommandHandler().execute(cmd);
	}

	private byte[] read(String as, String path) throws Exception {
		MvcResult result = mockMvc.perform(get(java.net.URI.create(("/api/projects/" + name + path)
				.replace(" ", "%20"))).header("Authorization", "Bearer " + as)).andReturn();
		assertThat(result.getResponse().getStatus()).isEqualTo(200);
		return result.getResponse().getContentAsByteArray();
	}

	private int status(String as, String path) throws Exception {
		return mockMvc.perform(get(java.net.URI.create(path.replace(" ", "%20")))
				.header("Authorization", "Bearer " + as)).andReturn().getResponse().getStatus();
	}

	private String login(String username, String password) throws Exception {
		return objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(
						Map.of("username", username, "password", password))))
				.andReturn().getResponse().getContentAsString()).get("token").asString();
	}

	private MvcResult command(String as, String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type).header("Authorization", "Bearer " + as)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(input))).andReturn();
	}

	private JsonNode ok(MvcResult result) throws Exception {
		String body = result.getResponse().getContentAsString();
		assertThat(result.getResponse().getStatus()).as(body).isEqualTo(200);
		return objectMapper.readTree(body).get("entity");
	}
}
