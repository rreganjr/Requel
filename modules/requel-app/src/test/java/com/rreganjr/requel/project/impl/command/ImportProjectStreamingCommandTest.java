/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project.impl.command;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.user.User;
import com.rreganjr.requel.annotation.Annotation;
import com.rreganjr.requel.annotation.impl.LexicalIssue;
import com.rreganjr.requel.annotation.Position;
import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.Story;
import com.rreganjr.requel.project.UserStakeholder;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.project.command.ExportProjectCommand;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.user.impl.SystemAdminUserRole;
import com.rreganjr.requel.user.impl.UserImpl;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import com.rreganjr.requel.project.impl.ProjectImpl;
import com.rreganjr.requel.imports.ImportException;
import com.rreganjr.requel.utils.jaxb.imports.SecureXml;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Optional;
import java.util.Set;

import com.rreganjr.requel.user.impl.repository.init.ProjectUserInitializer;
import com.rreganjr.requel.user.command.UserCommandFactory;
import com.rreganjr.requel.user.command.EditUserCommand;
import com.rreganjr.requel.project.ProjectUserRole;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Integration test that exercises the StAX-based streaming import using the
 * large example project stored under doc/samples/Requel.xml.
 */
public class ImportProjectStreamingCommandTest extends AbstractIntegrationTestCase {

    @Autowired
    private ProjectUserInitializer projectUserInitializer;
    @Autowired
    private UserCommandFactory userCommandFactory;

    @Test
    public void streamingImportLoadsDocSample() throws Exception {
        ImportProjectCommand command = (ImportProjectCommand) applicationContext.getBean(
                "importProjectCommand");
        projectUserInitializer.initialize();
        ensureDictionaryLoaded();
        User creator = getUserRepository().findUserByUsername("project");
        ensureAssistantHasProjectRole();
        String projectName = "Streaming Sample " + System.currentTimeMillis();

        command.setEditedBy(creator);
        command.setAnalysisEnabled(false);
        command.setName(projectName);

        Path sampleXml = resolveSampleXml();
        try (InputStream inputStream = Files.newInputStream(sampleXml)) {
            command.setInputStream(inputStream);
            command = getCommandHandler().execute(command);
        }

        Project imported = command.getProject();
        assertNotNull(imported, "import produced a project");
        assertEquals(projectName, imported.getName());

        assertEquals(4, imported.getActors().size(), "expected actor count");
        assertActorAnnotations(imported, "Automated Assistant", 14);
        assertActorAnnotations(imported, "Interactive User", 6);

        assertEquals(10, imported.getGoals().size(), "expected goal count");
        assertTrue(imported.getGoals().stream()
                .map(Goal::getName)
                .anyMatch("Collaborative Elicitation of Requirements"::equals));

        assertEquals(6, imported.getStories().size(), "expected story count");
        assertTrue(imported.getStories().stream()
                .map(Story::getName)
                .anyMatch("Rich creates a new project"::equals));

        assertEquals(2, imported.getUseCases().size(), "expected use case count");
        UseCase createProject = imported.getUseCases().stream()
                .filter(uc -> "A user creates a new project".equals(uc.getName()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("use case UC_1 not imported"));
        assertEquals("System Admin", createProject.getPrimaryActor().getName(),
                "primary actor wired");
        Scenario referencedScenario = createProject.getScenario();
        assertNotNull(referencedScenario, "scenario resolved for use case");
        assertEquals("Create a new project", referencedScenario.getName());
        assertFalse(createProject.getStories().isEmpty(), "stories linked to use case");

        assertEquals(4, imported.getStakeholders().size(), "stakeholder count");

        Set<Annotation> annotations = ((ProjectImpl) imported).getAllProjectEntityAnnotations();
        assertEquals(258, annotations.size(), "annotation count");
        long lexicalIssueCount = annotations.stream().filter(a -> a instanceof LexicalIssue).count();
        assertEquals(143, lexicalIssueCount, "lexical issue count");

        LexicalIssue members = annotations.stream()
                .filter(a -> a instanceof LexicalIssue)
                .map(a -> (LexicalIssue) a)
                .filter(l -> "The phrase \"the members\" is a potential glossary term, actor, or domain object/property"
                        .equals(l.getText()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("missing lexical issue ANN_395"));
        assertEquals(3, members.getPositions().size(), "lexical issue retains position refs");

        Position glossaryPosition = getAnnotationRepository()
                .findPosition(imported, "Add \"the project elements\" to the project glossary.");
        assertNotNull(glossaryPosition);
        assertEquals("Add \"the project elements\" to the project glossary.",
                glossaryPosition.getText(), "position text retained");
        assertTrue(glossaryPosition.getArguments().isEmpty(), "position has no arguments");
    }

    /**
     * Ensure the importing user is granted stakeholder membership with permissions on the imported project.
     */
    @Test
    public void importingUserGetsStakeholderPermissions() throws Exception {
        ImportProjectCommand command = (ImportProjectCommand) applicationContext.getBean("importProjectCommand");
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        User creator = getUserRepository().findUserByUsername("project");

        command.setEditedBy(creator);
        command.setAnalysisEnabled(false);
        command.setName("Import Stakeholder Test " + System.currentTimeMillis());
        try (InputStream inputStream = Files.newInputStream(resolveSampleXml())) {
            command.setInputStream(inputStream);
            command = getCommandHandler().execute(command);
        }

        Project imported = command.getProject();
        Optional<UserStakeholder> maybeStakeholder = imported.getStakeholders().stream()
                .filter(s -> s instanceof UserStakeholder us && us.matchesUser(creator))
                .map(s -> (UserStakeholder) s)
                .findFirst();
        assertTrue(maybeStakeholder.isPresent(), "importing user added as stakeholder");

        UserStakeholder stakeholder = maybeStakeholder.get();
        int granted = stakeholder.getStakeholderPermissions().size();
        int available = getProjectRepository().findAvailableStakeholderPermissions().size();
        assertTrue(available > 0, "available stakeholder permissions should be seeded");
        assertEquals(available, granted, "importing user receives full stakeholder permissions");
    }

    /**
     * Issue #398: an imported user stakeholder keeps the project permissions the file gives it.
     * The importer read only the stakeholder's user, so everyone but the importer and the
     * assistant came back with none. In the sample, admin holds 29.
     */
    @Test
    public void importedUserStakeholdersKeepTheirPermissions() throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        String sample = Files.readString(resolveSampleXml());
        java.util.regex.Matcher adminBlock = java.util.regex.Pattern
                .compile("<user-stakeholder [^>]*>(?:(?!</user-stakeholder>).)*<username>admin</username>",
                        java.util.regex.Pattern.DOTALL)
                .matcher(sample);
        assertTrue(adminBlock.find(), "the sample has admin as a stakeholder");
        java.util.Set<String> expected = new java.util.TreeSet<>();
        java.util.regex.Matcher permission = java.util.regex.Pattern
                .compile("<projectPermission entityType=\"([^\"]+)\" permissionType=\"([^\"]+)\"/>")
                .matcher(adminBlock.group());
        while (permission.find()) {
            expected.add(permission.group(1) + "[" + permission.group(2) + "]");
        }
        assertFalse(expected.isEmpty(), "admin holds permissions in the sample");

        Project imported = importXml(sample, "Import Kept Permissions " + System.currentTimeMillis());
        User admin = getUserRepository().findUserByUsername("admin");
        UserStakeholder stakeholder = imported.getStakeholders().stream()
                .filter(s -> s instanceof UserStakeholder us && us.matchesUser(admin))
                .map(s -> (UserStakeholder) s)
                .findFirst()
                .orElseThrow(() -> new AssertionError("admin imported as a stakeholder"));
        java.util.Set<String> granted = new java.util.TreeSet<>();
        stakeholder.getStakeholderPermissions().forEach(p -> granted.add(p.getPermissionKey()));
        assertEquals(expected, granted, "admin keeps exactly the permissions in the file");
    }

    /**
     * The import path used to route the assistant through the same grant loop as the creator,
     * so an imported project gave it every permission while a UI-created one gave it none
     * (issue #302). It now holds its own set, whichever way the project arrived.
     */
    @Test
    public void importedAssistantGetsOnlyTheAssistantPermissionSet() throws Exception {
        ImportProjectCommand command = (ImportProjectCommand) applicationContext.getBean("importProjectCommand");
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        User creator = getUserRepository().findUserByUsername("project");
        User assistant = getUserRepository().findUserByUsername("assistant");

        command.setEditedBy(creator);
        command.setAnalysisEnabled(false);
        command.setName("Import Assistant Perms Test " + System.currentTimeMillis());
        try (InputStream inputStream = Files.newInputStream(resolveSampleXml())) {
            command.setInputStream(inputStream);
            command = getCommandHandler().execute(command);
        }

        Project imported = command.getProject();
        Optional<UserStakeholder> maybeAssistant = imported.getStakeholders().stream()
                .filter(s -> s instanceof UserStakeholder us && us.matchesUser(assistant))
                .map(s -> (UserStakeholder) s)
                .findFirst();
        assertTrue(maybeAssistant.isPresent(), "assistant added as stakeholder on import");

        assertEquals(getProjectRepository().findAssistantStakeholderPermissions(),
                maybeAssistant.get().getStakeholderPermissions(),
                "an imported assistant holds exactly the assistant set, not the full matrix");
    }

    /**
     * Issue #379: with no rename, the project takes the file's {@code <name>}; a taken name gets
     * " (1)"; a rename wins over the file; a file without a name falls back to "Imported Project".
     * The name in the sample comes after {@code <actors>}, as in the 1.0.x exports.
     */
    @Test
    public void importTakesTheProjectNameFromTheFile() throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        String sample = Files.readString(resolveSampleXml());
        String fileName = "Named In File " + System.currentTimeMillis();
        String named = sample.replaceFirst("\n    <name>Requel</name>", "\n    <name>" + fileName + "</name>");
        assertNotEquals(sample, named, "the sample's project-level <name> was found");

        assertEquals(fileName, importXml(named, null).getName());
        assertEquals(fileName + " (1)", importXml(named, null).getName(), "a taken name gets a suffix");
        String rename = "Renamed " + System.currentTimeMillis();
        assertEquals(rename, importXml(named, rename).getName(), "the rename wins");
        assertEquals(fileName + " (2)", importXml(named, "  ").getName(), "a blank rename is no rename");

        String unnamed = sample.replaceFirst("\n    <name>Requel</name>", "");
        assertTrue(importXml(unnamed, null).getName().startsWith("Imported Project"),
                "no name in the file falls back to Imported Project");
    }

    /**
     * #443: a project file with a DOCTYPE is refused before anything is read from it, so an entity
     * pointing at a local file never reaches the imported project, and no project is created.
     */
    @Test
    public void importRejectsADoctypeAndCreatesNothing(@TempDir Path tmp) throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        String markerText = "REQUEL-443-MARKER";
        Path marker = Files.writeString(tmp.resolve("marker.txt"), markerText);
        String sample = Files.readString(resolveSampleXml());
        String name = "Doctype Import " + System.currentTimeMillis();
        String hostile = sample
                .replaceFirst("\\?>", java.util.regex.Matcher.quoteReplacement(
                        "?><!DOCTYPE project [<!ENTITY xxe SYSTEM \"" + marker.toUri() + "\">]>"))
                .replaceFirst("\n    <name>Requel</name>", "\n    <name>" + name + " &xxe;</name>");
        assertTrue(hostile.contains("<!DOCTYPE") && hostile.contains(name + " &xxe;"),
                "the DOCTYPE and the entity reference were inserted");
        int projectsBefore = getProjectRepository().findAllProjects().size();

        Exception thrown = assertThrows(Exception.class, () -> importXml(hostile, null));

        boolean refusedForTheDoctype = false;
        for (Throwable cause = thrown; cause != null; cause = cause.getCause()) {
            assertFalse(String.valueOf(cause.getMessage()).contains(markerText),
                    "the marker file's text must not appear in any error");
            refusedForTheDoctype |= cause instanceof ImportException
                    && SecureXml.DOCTYPE_NOT_ALLOWED.equals(cause.getMessage());
        }
        assertTrue(refusedForTheDoctype, "refused for the DOCTYPE: " + thrown);
        assertEquals(projectsBefore, getProjectRepository().findAllProjects().size(),
                "no project is created");
    }

    // -------------------------------------------------------------------------
    // #444: credentials and global roles in project XML
    // -------------------------------------------------------------------------

    /**
     * The sample as Requel 1.x exported it: each user carries an unsalted MD5 hash of a password equal
     * to its username, {@code project} carries {@code createProjects}, and {@code admin} carries
     * {@code systemAdminUserRole}. #701 took {@code project}'s hash out of the sample; this puts one
     * back.
     */
    private String sampleFrom1x(String projectPasswordHash) throws Exception {
        String sample = Files.readString(resolveSampleXml());
        assertFalse(sample.contains(MD5_OF_PROJECT), "the sample doesn't bring the old login back");
        String xml = sample.replace("<username>project</username>", "<username>project</username>"
                + "<password>" + projectPasswordHash + "</password>");
        assertNotEquals(sample, xml, "the project user got a hash");
        return xml;
    }

    private static final String MD5_OF_PROJECT = "46f86faa6bbf9ac94a7e459509a20ed0";

    /** Renaming {@code project} and {@code admin} in the file makes the import create both users. */
    private String sampleWithNewUsers(String newProjectUser, String newAdminUser) throws Exception {
        String xml = sampleFrom1x(MD5_OF_PROJECT)
                .replace("<username>project</username>", "<username>" + newProjectUser + "</username>")
                .replace("<username>admin</username>", "<username>" + newAdminUser + "</username>");
        assertTrue(xml.contains(newProjectUser) && xml.contains(newAdminUser), "both users were renamed");
        return xml;
    }

    @Test
    public void aNonAdminImportCreatesUsersWhoCannotSignInAndHaveNoGlobalRoles() throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        long ts = System.currentTimeMillis();
        String newProjectUser = "imp-proj-" + ts;
        String newAdminUser = "imp-admin-" + ts;

        importXmlAs("project", sampleWithNewUsers(newProjectUser, newAdminUser), "NonAdmin Import " + ts);

        UserImpl projectUser = (UserImpl) getUserRepository().findUserByUsername(newProjectUser);
        UserImpl adminUser = (UserImpl) getUserRepository().findUserByUsername(newAdminUser);
        assertFalse(projectUser.isPassword("project"), "the file's hash is not restored");
        assertFalse(projectUser.isPassword("imported"), "no shared fallback password");
        assertFalse(adminUser.isPassword("admin"), "the file's hash is not restored");
        assertFalse(adminUser.hasRole(SystemAdminUserRole.class), "no global admin role from the file");
        assertTrue(projectUser.hasRole(ProjectUserRole.class), "the default role");
        assertFalse(projectUser.getRoleForType(ProjectUserRole.class)
                        .hasUserRolePermission(ProjectUserRole.createProjects),
                "no role permissions from the file");
    }

    @Test
    public void anAdminImportRestoresTheFilesLoginsButNoRoles() throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        long ts = System.currentTimeMillis();
        String newProjectUser = "imp-proj-a-" + ts;
        String newAdminUser = "imp-admin-a-" + ts;

        importXmlAs("admin", sampleWithNewUsers(newProjectUser, newAdminUser), "Admin Import " + ts);

        UserImpl projectUser = (UserImpl) getUserRepository().findUserByUsername(newProjectUser);
        UserImpl adminUser = (UserImpl) getUserRepository().findUserByUsername(newAdminUser);
        assertTrue(projectUser.isPassword("project"), "a 1.x unsalted MD5 hash signs in");
        assertFalse(adminUser.hasRole(SystemAdminUserRole.class), "no import grants the system admin role");
        assertFalse(projectUser.getRoleForType(ProjectUserRole.class)
                        .hasUserRolePermission(ProjectUserRole.createProjects),
                "no import applies role permissions from the file");
    }

    @Test
    public void anImportLeavesAnExistingUsersLoginAlone() throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        // md5("changed"): the file claims a different password for the existing "project" user
        String xml = sampleFrom1x("8977dfac2f8e04cb96e66882235f5aba");

        importXmlAs("admin", xml, "Existing User Import " + System.currentTimeMillis());

        UserImpl project = (UserImpl) getUserRepository().findUserByUsername("project");
        assertTrue(project.isPassword("project"), "the existing password still works");
        assertFalse(project.isPassword("changed"), "the file's hash is not applied to an existing user");
    }

    @Test
    public void anExportCarriesNoCredentials() throws Exception {
        projectUserInitializer.initialize();
        ensureAssistantHasProjectRole();
        Project imported = importXml(Files.readString(resolveSampleXml()),
                "Export Credentials " + System.currentTimeMillis());
        assertFalse(imported.getStakeholders().isEmpty(), "the project has user stakeholders to export");

        ExportProjectCommand export = getProjectCommandFactory().newExportProjectCommand();
        export.setProject(imported);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        export.setOutputStream(out);
        getCommandHandler().execute(export);
        String xml = out.toString(StandardCharsets.UTF_8);

        assertTrue(xml.contains("<username>project</username>")
                        || xml.contains(":username>project</"), "users are still exported");
        for (String element : new String[] { "password>", "passwordSalt>",
                "passwordEncryptingAlgorithm>", "passwordEncryptingIterations>" }) {
            assertFalse(xml.contains(element), "export must not contain " + element);
        }
    }

    private Project importXml(String xml, String rename) throws Exception {
        return importXmlAs("project", xml, rename);
    }

    private Project importXmlAs(String username, String xml, String rename) throws Exception {
        ImportProjectCommand command = (ImportProjectCommand) applicationContext.getBean("importProjectCommand");
        command.setEditedBy(getUserRepository().findUserByUsername(username));
        command.setAnalysisEnabled(false);
        command.setName(rename);
        command.setInputStream(new java.io.ByteArrayInputStream(xml.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        return getCommandHandler().execute(command).getProject();
    }

    private void ensureAssistantHasProjectRole() throws Exception {
        User assistant = getUserRepository().findUserByUsername("assistant");
        boolean hasRole = assistant.getUserRoles().stream()
                .anyMatch(role -> role instanceof ProjectUserRole);
        if (!hasRole) {
            EditUserCommand cmd = userCommandFactory.newEditUserCommand();
            cmd.setEditedBy(assistant);
            cmd.setUser(assistant);
            cmd.addUserRoleName(ProjectUserRole.getRoleName(ProjectUserRole.class));
            getCommandHandler().execute(cmd);
        }
    }

    private void assertActorAnnotations(Project project, String actorName, int expectedAnnotationCount) {
        Optional<Actor> actor = project.getActors().stream()
                .filter(a -> actorName.equals(a.getName()))
                .findFirst();
        assertTrue(actor.isPresent(), "Actor " + actorName + " imported");
        assertEquals(expectedAnnotationCount, actor.get().getAnnotations().size(),
                "annotation count for " + actorName);
    }

    private Path resolveSampleXml() {
        Path dir = Paths.get("").toAbsolutePath();
        for (int depth = 0; depth < 5 && dir != null; depth++, dir = dir.getParent()) {
            Path candidate = dir.resolve("doc/samples/Requel.xml");
            if (Files.exists(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to locate doc/samples/Requel.xml from working directory " +
                Paths.get("").toAbsolutePath());
    }
}
