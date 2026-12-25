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
package com.rreganjr.requel.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.gateway.QueryGateway;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.command.ImportProjectCommand;
import com.rreganjr.requel.service.api.dto.DiagramDto;
import com.rreganjr.requel.service.query.diagram.C4Workspace;
import com.rreganjr.requel.user.User;
import com.structurizr.Workspace;
import com.structurizr.dsl.StructurizrDslParser;
import com.structurizr.model.Element;
import com.structurizr.model.Relationship;
import com.structurizr.view.ModelView;

/**
 * #585: the C4 views of the Requel sample project are the #383 spike's two views, the Structurizr
 * DSL report parses with Structurizr's own parser and holds what the app's views are drawn from,
 * and the reads answer over REST and the gateway.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class C4ViewsIT extends AbstractIntegrationTestCase {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private QueryGateway queryGateway;

	@Autowired
	private PlatformTransactionManager transactionManager;

	private String token;

	@BeforeEach
	void setUp() throws Exception {
		initializeBaselineData();
		token = objectMapper.readTree(mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\":\"admin\",\"password\":\"admin\"}"))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
				.get("token").asText();
	}

	/** AC: the sample project with the spike's systems and containers gives the spike's two views. */
	@Test
	void theSampleProjectGivesTheSpikesTwoViews() throws Exception {
		String projectName = importSample();
		JsonNode views = ok(rest(projectName, "/diagrams/c4/views"));
		assertThat(views).hasSize(2);
		assertThat(views.get(0).get("title").asText()).isEqualTo("System context: Requel");
		assertThat(views.get(1).get("title").asText()).isEqualTo("Containers: Requel");

		Map<String, Set<String>> drawn = inTransaction(projectName, project -> {
			C4Workspace c4 = C4Workspace.of(project);
			Workspace ws = c4.workspace();
			ModelView context = (ModelView) ws.getViews().getViewWithKey(c4.views().get(0).key());
			ModelView containers = (ModelView) ws.getViews().getViewWithKey(c4.views().get(1).key());
			return Map.of("contextElements", names(context), "contextArrows", arrows(context),
					"containerElements", names(containers), "containerArrows", arrows(containers));
		});
		// The spike's system context view (doc/work/2.2/383-modeling-languages-research.md).
		assertThat(drawn.get("contextElements")).containsExactlyInAnyOrder(
				"Project User", "System Admin", "Requel", "Email");
		assertThat(drawn.get("contextArrows")).containsExactlyInAnyOrder(
				"Project User -> Requel", "System Admin -> Requel", "Requel -> Email", "Email -> Project User");
		// The spike's container view. Its two Project User arrows are one relationship citing both
		// use cases here (one per direction, #583).
		assertThat(drawn.get("containerElements")).containsExactlyInAnyOrder("Project User", "System Admin",
				"Web application", "API", "Automated Assistant", "Database", "Email");
		assertThat(drawn.get("containerArrows")).containsExactlyInAnyOrder(
				"Project User -> Web application", "System Admin -> Web application", "Web application -> API",
				"API -> Database", "API -> Automated Assistant", "Automated Assistant -> Database",
				"API -> Email", "Email -> Project User");
	}

	/**
	 * An import keeps every relationship's ends. It used to lose the ones at elements: the
	 * relationship was inserted before its elements had ids, and its end columns were not
	 * updatable, so the key Hibernate filled in afterwards was never written.
	 */
	@Test
	void importingTheSampleKeepsEveryRelationshipEnd() throws Exception {
		String projectName = importSample();
		List<String> ends = inTransaction(projectName, p -> p.getModelRelationships().stream()
				.map(r -> (r.getFrom() == null ? "null" : r.getFrom().getName()) + " -> "
						+ (r.getTo() == null ? "null" : r.getTo().getName()))
				.sorted().toList());
		assertThat(ends).containsExactly("API -> Automated Assistant", "API -> Database", "API -> Email",
				"Automated Assistant -> Database", "Email -> Project User", "Project User -> Web application",
				"System Admin -> Web application", "Web application -> API");
	}

	/** AC: the DSL export validates with Structurizr's parser and matches the in-process workspace. */
	@Test
	void theDslReportParsesAndHoldsWhatTheViewsAreDrawnFrom() throws Exception {
		String projectName = importSample();
		// Fold-ins and edge cases on top of the sample: a component with a module that has a
		// relationship, an actor named like a system, a quote and a backslash in a name.
		long api = id(projectName, "API");
		long orders = ok(command("EditSolutionElement", Map.of("projectName", projectName, "name",
				"Orders \"core\"", "kind", "COMPONENT", "parentId", api, "technology", "Java\\Spring")))
				.get("id").asLong();
		long pricing = ok(command("EditSolutionElement", Map.of("projectName", projectName, "name",
				"Pricing", "kind", "MODULE", "parentId", orders))).get("id").asLong();
		long emailActor = ok(command("EditActor", Map.of("projectName", projectName, "name", "Email",
				"description", ""))).get("id").asLong();
		ok(command("EditModelRelationship", Map.of("projectName", projectName, "fromType", "SolutionElement",
				"fromId", pricing, "toType", "SolutionElement", "toId", id(projectName, "Database"),
				"description", "Reads prices")));
		ok(command("EditModelRelationship", Map.of("projectName", projectName, "fromType", "Actor",
				"fromId", emailActor, "toType", "SolutionElement", "toId", id(projectName, "API"))));

		String dsl = asAdmin(() -> queryGateway.runReport(projectName, "structurizr-dsl", Map.of())).content();
		StructurizrDslParser parser = new StructurizrDslParser();
		parser.parse(dsl);
		Workspace parsed = parser.getWorkspace();

		List<String> fromDsl = C4Workspace.outline(parsed);
		List<String> inProcess = inTransaction(projectName, p -> C4Workspace.outline(C4Workspace.of(p).workspace()));
		assertThat(fromDsl).as(dsl).isEqualTo(inProcess);
		assertThat(fromDsl).anyMatch(l -> l.startsWith("Person:Email (actor) AC-"))
				.anyMatch(l -> l.startsWith("Component:Requel.API.Orders \"core\" SE-"))
				.anyMatch(l -> l.startsWith("Requel.API.Orders \"core\" -> Requel.Database: Reads prices"))
				.noneMatch(l -> l.contains("Pricing"));
		assertThat(parsed.getViews().getViews()).hasSize(2);
		assertThat(parsed.getModel().getSoftwareSystemWithName("Email").hasTag(C4Workspace.EXTERNAL)).isTrue();
		assertThat(parsed.getModel().getSoftwareSystemWithName("Requel").getContainerWithName("Database")
				.hasTag(C4Workspace.DATABASE)).isTrue();
	}

	/**
	 * #588: design.md draws the elements and arrows the app's views draw, a module's relationship
	 * at its container, and tasks.md tasks what the sample's relationships cite.
	 */
	@Test
	void theDesignReportDrawsWhatTheViewsDrawAndTheTasksFollowTheCitations() throws Exception {
		String projectName = importSample();
		long api = id(projectName, "API");
		long orders = ok(command("EditSolutionElement", Map.of("projectName", projectName, "name",
				"Orders", "kind", "COMPONENT", "parentId", api))).get("id").asLong();
		long pricing = ok(command("EditSolutionElement", Map.of("projectName", projectName, "name",
				"Pricing", "kind", "MODULE", "parentId", orders))).get("id").asLong();
		ok(command("EditModelRelationship", Map.of("projectName", projectName, "fromType", "SolutionElement",
				"fromId", pricing, "toType", "SolutionElement", "toId", id(projectName, "Database"),
				"description", "Reads prices")));

		var design = asAdmin(() -> queryGateway.runReport(projectName, "design-md", Map.of()));
		assertThat(design.mediaType()).isEqualTo("text/markdown");
		assertThat(design.fileExtension()).isEqualTo(".md");
		String[] blocks = design.content().split("```mermaid\n");
		assertThat(blocks).hasSize(3);
		Map<String, Set<String>> drawn = inTransaction(projectName, project -> {
			C4Workspace c4 = C4Workspace.of(project);
			Workspace ws = c4.workspace();
			ModelView context = (ModelView) ws.getViews().getViewWithKey(c4.views().get(0).key());
			ModelView containers = (ModelView) ws.getViews().getViewWithKey(c4.views().get(1).key());
			return Map.of("contextElements", names(context), "contextArrows", arrows(context),
					"containerElements", names(containers), "containerArrows", arrows(containers));
		});
		assertThat(mermaidNames(blocks[1])).isEqualTo(drawn.get("contextElements"));
		assertThat(mermaidArrows(blocks[1])).isEqualTo(drawn.get("contextArrows"));
		assertThat(mermaidNames(blocks[2])).isEqualTo(drawn.get("containerElements"));
		assertThat(mermaidArrows(blocks[2])).isEqualTo(drawn.get("containerArrows"));
		assertThat(design.content()).containsPattern("#### SE-\\w{6} Web application\n\nTechnology: Angular\\.\n")
				.containsPattern("- UC-\\w{6} A user logs in to the system\n")
				.contains("- SE-", " Pricing: Reads prices\n");

		String tasks = asAdmin(() -> queryGateway.runReport(projectName, "tasks-md", Map.of())).content();
		assertThat(tasks.lines().filter(l -> l.startsWith("- [ ] ")).toList()).hasSize(2)
				.allMatch(l -> l.matches("- \\[ \\] T00[12] Implement UC-\\w{6} A user .+ in SE-\\w{6} Web application"));
		assertThat(tasks).doesNotContain("Not in the model yet");
	}

	/**
	 * #611 (AC): a System actor is an external software system in the DSL, which still parses, and in
	 * design.md, as the app draws it. Choosing Person changes nothing in the DSL.
	 */
	@Test
	void aSystemActorIsAnExternalSystemInTheReports() throws Exception {
		String projectName = importSample();
		long api = id(projectName, "API");
		long payments = ok(command("EditActor", Map.of("projectName", projectName, "name",
				"Payment Provider", "description", "Takes the payments."))).get("id").asLong();
		ok(command("EditModelRelationship", Map.of("projectName", projectName, "fromType", "SolutionElement",
				"fromId", api, "toType", "Actor", "toId", payments, "description", "Charges cards")));
		String unset = asAdmin(() -> queryGateway.runReport(projectName, "structurizr-dsl", Map.of())).content();
		assertThat(ok(command("EditActor", Map.of("projectName", projectName, "actorId", payments, "kind",
				"PERSON"))).get("kind").asText()).isEqualTo("PERSON");
		assertThat(asAdmin(() -> queryGateway.runReport(projectName, "structurizr-dsl", Map.of())).content())
				.isEqualTo(unset);
		assertThat(ok(command("EditActor", Map.of("projectName", projectName, "actorId", payments, "kind",
				"system"))).get("kind").asText()).isEqualTo("SYSTEM");
		assertStatus(command("EditActor", Map.of("projectName", projectName, "actorId", payments, "kind",
				"ROBOT")), 400);

		String dsl = asAdmin(() -> queryGateway.runReport(projectName, "structurizr-dsl", Map.of())).content();
		assertThat(dsl).containsPattern("act_\\d+ = softwareSystem \"Payment Provider\" \"Takes the payments\\.\""
				+ " \\{\n            tags \"External\"\n");
		StructurizrDslParser parser = new StructurizrDslParser();
		parser.parse(dsl);
		assertThat(C4Workspace.outline(parser.getWorkspace())).as(dsl).isEqualTo(
				inTransaction(projectName, p -> C4Workspace.outline(C4Workspace.of(p).workspace())));
		assertThat(parser.getWorkspace().getModel().getSoftwareSystemWithName("Payment Provider")
				.hasTag(C4Workspace.EXTERNAL)).isTrue();

		String design = asAdmin(() -> queryGateway.runReport(projectName, "design-md", Map.of())).content();
		String node = "act_" + payments + "[\"<b>Payment Provider</b><br/>[Software System]<br/>Takes the"
				+ " payments.\"]:::external";
		String[] blocks = design.split("```mermaid\n");
		assertThat(blocks[1]).contains(node);
		assertThat(blocks[2]).contains(node);
		assertThat(design.substring(design.indexOf("## External systems")))
				.containsPattern("- AC-\\w{6} Payment Provider: Takes the payments\\.\n");
		String agents = asAdmin(() -> queryGateway.runReport(projectName, "agents-md", Map.of())).content();
		assertThat(agents).containsPattern("- AC-\\w{6} Payment Provider \\(system\\): Takes the payments")
				.containsPattern("- AC-\\w{6} Project User: ");
		assertThat(asAdmin(() -> queryGateway.getProjectModel(projectName, "actors")).actors())
				.filteredOn(a -> a.kind() != null).singleElement()
				.satisfies(a -> assertThat(a.name()).isEqualTo("Payment Provider"));
	}

	/** The names of a Mermaid block's nodes and subgraphs' members, from their bold labels. */
	private static Set<String> mermaidNames(String block) {
		Set<String> names = new TreeSet<>();
		java.util.regex.Matcher m = java.util.regex.Pattern.compile("<b>(.*?)</b>").matcher(block);
		while (m.find()) {
			names.add(m.group(1).replace("#quot;", "\""));
		}
		return names;
	}

	/** A Mermaid block's arrows as "From -> To", by the names of their ends. */
	private static Set<String> mermaidArrows(String block) {
		Map<String, String> byId = new java.util.HashMap<>();
		java.util.regex.Matcher node = java.util.regex.Pattern.compile("(?m)^\\s+(\\w+)[\\[(]+\"<b>(.*?)</b>")
				.matcher(block);
		while (node.find()) {
			byId.put(node.group(1), node.group(2));
		}
		Set<String> arrows = new TreeSet<>();
		java.util.regex.Matcher edge = java.util.regex.Pattern.compile("(?m)^\\s+(\\w+) -\\.(?:.*\\.)?-> (\\w+)$")
				.matcher(block);
		while (edge.find()) {
			arrows.add(byId.get(edge.group(1)) + " -> " + byId.get(edge.group(2)));
		}
		return arrows;
	}

	@Test
	void aProjectWithNoModelGivesADslThatStillParses() throws Exception {
		String projectName = newProject();
		String dsl = asAdmin(() -> queryGateway.runReport(projectName, "structurizr-dsl", Map.of())).content();
		assertThat(dsl).contains("No solution model yet");
		StructurizrDslParser parser = new StructurizrDslParser();
		parser.parse(dsl);
		assertThat(parser.getWorkspace().getModel().getElements()).isEmpty();
		assertThat(ok(rest(projectName, "/diagrams/c4/views"))).isEmpty();
		assertThat(ok(rest(projectName, "/diagrams/c4/findings"))).isEmpty();
	}

	@Test
	void restAndTheGatewayGiveTheSameViews() throws Exception {
		String projectName = importSample();
		long requel = id(projectName, "Requel");
		String key = inTransaction(projectName, p -> p.getSolutionElements().stream()
				.filter(e -> e.getName().equals("Requel")).findFirst().orElseThrow().getEntityKey());
		for (String format : List.of("mermaid", "plantuml", "c4plantuml")) {
			for (String view : List.of("context", "container")) {
				String byRest = ok(rest(projectName, "/diagrams/c4?system=" + requel + "&view=" + view
						+ "&format=" + format)).get("text").asText();
				String byKey = asAdmin(() -> queryGateway.getDiagram(projectName, view, null, null, null, null,
						key, format)).text();
				assertThat(byKey).isEqualTo(byRest);
			}
		}
		assertThat(ok(rest(projectName, "/diagrams/c4?system=" + requel)).get("text").asText())
				.startsWith("graph LR");
		assertThat(ok(rest(projectName, "/diagrams/c4?system=" + key + "&view=container&format=c4plantuml"))
				.get("text").asText()).contains("Container(", "MySQL");
	}

	/**
	 * #621: the interactive read adds the drawing and its nodes to what the view read has, each node
	 * naming its item by type, id and key; the views say what each shows. The plain read, and so the
	 * gateway, the CLI and MCP, has neither.
	 */
	@Test
	void theInteractiveReadAddsTheDrawingAndItsNodes() throws Exception {
		String projectName = importSample();
		long requel = id(projectName, "Requel");
		JsonNode plain = ok(rest(projectName, "/diagrams/c4?system=" + requel + "&view=container"));
		assertThat(plain.fieldNames()).toIterable().containsExactlyInAnyOrder("type", "format", "title", "text");
		JsonNode drawn = ok(rest(projectName, "/diagrams/c4?system=" + requel + "&view=container&interactive=true"));
		assertThat(drawn.fieldNames()).toIterable()
				.containsExactlyInAnyOrder("type", "format", "title", "text", "drawing", "nodes");
		for (String field : List.of("type", "format", "title", "text")) {
			assertThat(drawn.get(field)).isEqualTo(plain.get(field));
		}
		Set<String> shapes = new TreeSet<>();
		Set<String> keys = new TreeSet<>();
		for (JsonNode node : drawn.get("nodes")) {
			shapes.add(node.get("shape").asText());
			keys.add(node.get("item").get("entityKey").asText());
			assertThat(drawn.get("drawing").asText()).contains(node.get("marker").asText());
			assertThat(node.get("item").get("id").asLong()).isPositive();
			assertThat(node.get("item").get("entityType").asText())
					.isIn("Actor", "SolutionElement", "ModelRelationship");
		}
		assertThat(shapes).containsExactly("boundary", "line", "node");
		Set<String> shown = new TreeSet<>();
		ok(rest(projectName, "/diagrams/c4/views")).get(1).get("items")
				.forEach(item -> shown.add(item.get("entityKey").asText()));
		assertThat(shown).isEqualTo(keys);

		assertStatus(rest(projectName, "/diagrams/c4?system=" + requel + "&format=plantuml&interactive=true"), 400);
		assertStatus(rest(projectName, "/diagrams/c4?system=" + id(projectName, "Email") + "&interactive=true"), 404);
	}

	@Test
	void refusesWhatThereIsNoViewOf() throws Exception {
		String projectName = importSample();
		long requel = id(projectName, "Requel");
		long email = id(projectName, "Email");
		long api = id(projectName, "API");
		assertStatus(rest(projectName, "/diagrams/c4?system=" + requel + "&view=component"), 400);
		assertStatus(rest(projectName, "/diagrams/c4?system=" + requel + "&format=svg"), 400);
		assertStatus(rest(projectName, "/diagrams/c4?system=" + email), 404);
		assertStatus(rest(projectName, "/diagrams/c4?system=" + api), 404);
		assertStatus(rest(projectName, "/diagrams/c4?system=999999999"), 404);
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "context", null, null, null,
				null, null, null))).isInstanceOf(ResponseStatusException.class).hasMessageContaining("needs a system");
		// #614: an unknown system, or an element that isn't one, says what system takes
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "context", null, null, null,
				null, "Shop", null))).isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason())
						.isEqualTo("No system \"Shop\" in project \"" + projectName
								+ "\": system takes the id or key (SE-...) of one of its systems."));
		assertThatThrownBy(() -> asAdmin(() -> queryGateway.getDiagram(projectName, "context", null, null, null,
				null, Long.toString(api), null))).isInstanceOf(ResponseStatusException.class)
				.satisfies(e -> assertThat(((ResponseStatusException) e).getReason())
						.isEqualTo("API is a container, not a system: system takes the id or key (SE-...) of one"
								+ " of its systems."));
	}

	@Test
	void findingsNameTheirSubjectAndLeaveOutWhatRequelCannotFix() throws Exception {
		String projectName = importSample();
		JsonNode findings = ok(rest(projectName, "/diagrams/c4/findings"));
		Set<String> lines = new TreeSet<>();
		for (JsonNode f : findings) {
			lines.add(f.get("type").asText() + " " + f.get("subject").get("name").asText());
			assertThat(f.get("subject").get("entityKey").asText()).matches("(AC|SE|RL)-.*");
		}
		// The spike's inspect found these two technologies missing; nothing about documentation,
		// decisions or the workspace scope.
		assertThat(lines).contains("model.relationship.technology API → Automated Assistant",
				"model.relationship.technology Email → Project User");
		assertThat(lines).noneMatch(l -> l.contains("documentation") || l.contains("decisions")
				|| l.startsWith("workspace"));
	}

	// ── helpers ──────────────────────────────────────────────────────────────────────────────

	private static Set<String> names(ModelView view) {
		Set<String> names = new TreeSet<>();
		view.getElements().forEach(ev -> names.add(ev.getElement().getName()));
		return names;
	}

	private static Set<String> arrows(ModelView view) {
		Set<String> arrows = new TreeSet<>();
		view.getRelationships().forEach(rv -> {
			Relationship r = rv.getRelationship();
			Element from = r.getSource();
			Element to = r.getDestination();
			arrows.add(from.getName() + " -> " + to.getName());
		});
		return arrows;
	}

	private String importSample() throws Exception {
		User admin = getUserRepository().findUserByUsername("admin");
		String projectName = "c4-sample-" + System.nanoTime();
		byte[] sampleXml;
		try (java.io.InputStream sample = getClass().getClassLoader().getResourceAsStream("doc/samples/Requel.xml")) {
			sampleXml = java.util.Objects.requireNonNull(sample, "doc/samples/Requel.xml not on the test classpath")
					.readAllBytes();
		}
		ImportProjectCommand importCommand = applicationContext.getBean("importProjectCommand",
				ImportProjectCommand.class);
		importCommand.setAnalysisEnabled(false);
		importCommand.setEditedBy(admin);
		importCommand.setName(projectName);
		importCommand.setInputStream(new java.io.ByteArrayInputStream(sampleXml));
		getCommandHandler().execute(importCommand);
		return projectName;
	}

	private String newProject() throws Exception {
		String name = "c4-empty-" + System.nanoTime();
		User admin = getUserRepository().findUserByUsername("admin");
		var command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(name);
		command.setText("No model");
		command.setOrganizationName("C4Org-" + name);
		getCommandHandler().execute(command);
		return name;
	}

	private long id(String projectName, String elementName) {
		return inTransaction(projectName, p -> p.getSolutionElements().stream()
				.filter(e -> e.getName().equals(elementName)).findFirst().orElseThrow().getId());
	}

	private <T> T inTransaction(String projectName, java.util.function.Function<Project, T> read) {
		TransactionTemplate tx = new TransactionTemplate(transactionManager);
		tx.setReadOnly(true);
		return tx.execute(s -> read.apply(getProjectRepository().findProjectByName(projectName)));
	}

	private ResultActions rest(String projectName, String path) throws Exception {
		return mockMvc.perform(get("/api/projects/" + projectName + path).header("Authorization", "Bearer " + token));
	}

	private ResultActions command(String type, Map<String, Object> input) throws Exception {
		return mockMvc.perform(post("/api/commands/" + type).header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(input)));
	}

	private JsonNode ok(ResultActions result) throws Exception {
		String body = result.andReturn().getResponse().getContentAsString();
		assertStatus(result, 200);
		JsonNode json = objectMapper.readTree(body);
		return json.has("entity") && json.has("success") ? json.get("entity") : json;
	}

	private static void assertStatus(ResultActions result, int expected) throws Exception {
		assertThat(result.andReturn().getResponse().getStatus())
				.as(result.andReturn().getResponse().getContentAsString()).isEqualTo(expected);
	}

	private interface Call<T> {
		T call() throws Exception;
	}

	private static <T> T asAdmin(Call<T> call) throws Exception {
		SecurityContextHolder.getContext().setAuthentication(
				new UsernamePasswordAuthenticationToken("admin", "x", List.of()));
		try {
			return call.call();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}
}
