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
package com.rreganjr.requel.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.user.User;

import io.modelcontextprotocol.server.McpServerFeatures;
import io.modelcontextprotocol.server.McpSyncServer;
import io.modelcontextprotocol.spec.McpSchema;

/**
 * Issue #508: the MCP server offers the prompts and resources, each call goes through the same
 * access check as the tools, and each is audited.
 */
public class McpPromptsResourcesIT extends AbstractIntegrationTestCase {

	@Autowired
	private McpSyncServer mcpServer;
	// By bean name: Spring AI's annotation scanner defines its own (empty) spec lists too.
	@Autowired
	@org.springframework.beans.factory.annotation.Qualifier("requelPromptSpecifications")
	private List<McpServerFeatures.SyncPromptSpecification> prompts;
	@Autowired
	@org.springframework.beans.factory.annotation.Qualifier("requelResourceTemplateSpecifications")
	private List<McpServerFeatures.SyncResourceTemplateSpecification> templates;
	@Autowired
	@org.springframework.beans.factory.annotation.Qualifier("requelResourceSpecifications")
	private List<McpServerFeatures.SyncResourceSpecification> resources;
	@Autowired
	private McpCallAuditRepository audits;
	@Autowired
	private org.springframework.transaction.PlatformTransactionManager transactionManager;

	private Project project;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		authenticateAs("admin");
		User admin = getUserRepository().findUserByUsername("admin");
		EditProjectCommand cmd = getProjectCommandFactory().newEditProjectCommand();
		cmd.setEditedBy(admin);
		cmd.setName("mcp 508 " + System.nanoTime());
		cmd.setText("MCP prompts and resources");
		cmd.setOrganizationName("Mcp508Org-" + System.nanoTime());
		project = getCommandHandler().execute(cmd).getProject();
	}

	@AfterEach
	void clearSecurityContext() {
		SecurityContextHolder.clearContext();
	}

	@Test
	void theServerOffersThePromptsAndResources() {
		assertThat(mcpServer.getServerCapabilities().prompts()).isNotNull();
		assertThat(mcpServer.getServerCapabilities().resources()).isNotNull();
		assertThat(mcpServer.listPrompts()).extracting(McpSchema.Prompt::name)
				.contains("review-project", "emit-ticket");
		assertThat(mcpServer.listResourceTemplates()).extracting(McpSchema.ResourceTemplate::uriTemplate)
				.containsExactlyInAnyOrder("requel://projects/{projectName}/content",
						"requel://projects/{projectName}/glossary",
						"requel://projects/{projectName}/open-issues",
						"requel://projects/{projectName}/reports/{generator}");
		assertThat(mcpServer.listResources()).extracting(McpSchema.Resource::uri)
				.containsExactly("requel://projects");
	}

	@Test
	void reverseEngineerFeatureIsOfferedAndNamesTheProject() {
		McpSchema.GetPromptResult result = prompt("reverse-engineer-feature").promptHandler()
				.apply(null, new McpSchema.GetPromptRequest("reverse-engineer-feature",
						Map.of("projectName", project.getName(), "featureTag", "feature: mcp",
								"codePath", "modules/mcp-server")));
		String text = ((McpSchema.TextContent) result.messages().get(0).content()).text();
		assertThat(text).contains("\"" + project.getName() + "\"").contains("UpsertFromSource")
				.contains("through github");
		assertThat(latest("prompts/get", "reverse-engineer-feature").getStatus()).isEqualTo("OK");
	}

	@Test
	void aPromptNamesTheProjectAndIsAudited() {
		McpSchema.GetPromptResult result = prompt("review-project").promptHandler().apply(null,
				new McpSchema.GetPromptRequest("review-project", Map.of("projectName", project.getName())));
		String text = ((McpSchema.TextContent) result.messages().get(0).content()).text();
		assertThat(text).contains("\"" + project.getName() + "\"").contains("getProjectContent");
		assertThat(latest("prompts/get", "review-project").getStatus()).isEqualTo("OK");
	}

	@Test
	void eachResourceReadsTheProjectAndIsAudited() {
		String name = java.net.URLEncoder.encode(project.getName(), java.nio.charset.StandardCharsets.UTF_8)
				.replace("+", "%20");
		String content = read("requel://projects/" + name + "/content");
		assertThat(content).contains(project.getName());
		assertThat(read("requel://projects/" + name + "/glossary")).startsWith("[");
		assertThat(read("requel://projects/" + name + "/open-issues")).startsWith("[");
		assertThat(read("requel://projects/" + name + "/reports/reqif")).contains("<REQ-IF ");
		assertThat(read("requel://projects")).contains("requel://projects/" + name + "/content");
		assertThat(latest("resources/read", "requel://projects/" + name + "/reports/reqif").getStatus())
				.isEqualTo("OK");
	}

	@Test
	void aProjectTheCallerCannotReadIsRefusedAndAudited() {
		authenticateAs("project");
		String uri = "requel://projects/" + java.net.URLEncoder.encode(project.getName(),
				java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20") + "/content";
		// Outside a transaction, as the endpoint runs: a rolled-back one would take the audit row
		// with it.
		assertThatThrownBy(() -> readNow(uri)).isInstanceOf(RuntimeException.class)
				.hasMessageContaining("access");
		McpCallAudit audit = latest("resources/read", uri);
		assertThat(audit.getStatus()).isEqualTo("ERROR");
		assertThat(audit.getTriggeringUserId())
				.isEqualTo(getUserRepository().findUserByUsername("project").getId());
		assertThat(read("requel://projects")).doesNotContain(project.getName());
	}

	private McpServerFeatures.SyncPromptSpecification prompt(String name) {
		return prompts.stream().filter(p -> p.prompt().name().equals(name)).findFirst().orElseThrow();
	}

	/**
	 * Read a resource the way the MCP endpoint does. The endpoint runs inside the request's open
	 * session (open-in-view); here a read-only transaction stands in for it.
	 */
	private String read(String uri) {
		org.springframework.transaction.support.TransactionTemplate tx =
				new org.springframework.transaction.support.TransactionTemplate(transactionManager);
		tx.setReadOnly(true);
		return tx.execute(status -> readNow(uri));
	}

	private String readNow(String uri) {
		McpSchema.ReadResourceRequest request = new McpSchema.ReadResourceRequest(uri);
		McpSchema.ReadResourceResult result = "requel://projects".equals(uri)
				? resources.get(0).readHandler().apply(null, request)
				: templates.stream().filter(t -> matches(t.resourceTemplate().uriTemplate(), uri))
						.findFirst().orElseThrow().readHandler().apply(null, request);
		return ((McpSchema.TextResourceContents) result.contents().get(0)).text();
	}

	private static boolean matches(String template, String uri) {
		return uri.matches(template.replace("{projectName}", "[^/]+").replace("{generator}", "[^/]+"));
	}

	private McpCallAudit latest(String method, String name) {
		return audits.findAll().stream()
				.filter(a -> method.equals(a.getMethod()) && name.equals(a.getToolName()))
				.reduce((first, second) -> second)
				.orElseThrow(() -> new AssertionError("no " + method + " audit for " + name));
	}

	private static void authenticateAs(String username) {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken(username, null, List.of()));
	}
}
