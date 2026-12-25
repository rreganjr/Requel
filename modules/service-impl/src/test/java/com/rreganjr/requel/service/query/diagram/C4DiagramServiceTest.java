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
package com.rreganjr.requel.service.query.diagram;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorKind;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.project.UseCase;
import com.rreganjr.requel.service.api.dto.C4DrawingDto;
import com.rreganjr.requel.service.api.dto.C4FindingDto;
import com.rreganjr.requel.service.api.dto.C4NodeDto;
import com.rreganjr.requel.service.api.dto.C4ViewDto;
import com.rreganjr.requel.service.api.dto.DiagramDto;

/** #585: the solution model as a Structurizr workspace, its views and its findings. */
class C4DiagramServiceTest {

	private final C4DiagramService service = new C4DiagramService();
	private long ids = 100;
	private Project project;
	private final Set<SolutionElement> elements = new LinkedHashSet<>();
	private final Set<ModelRelationship> relationships = new LinkedHashSet<>();
	private final Set<Actor> actors = new LinkedHashSet<>();

	// Shop builds Web App (Angular) and API (Spring Boot); API holds Orders (component) which holds
	// Pricing (module). Mail is external. Customer uses the web app; Clerk has no relationship.
	private SolutionElement shop, web, api, db, orders, pricing, mail;
	private Actor customer, clerk;
	private UseCase placeOrder;

	@BeforeEach
	void setUp() {
		project = mock(Project.class);
		when(project.getName()).thenReturn("Web Shop");
		when(project.getText()).thenReturn("Sells things.");
		when(project.getSolutionElements()).thenReturn(elements);
		when(project.getModelRelationships()).thenReturn(relationships);
		when(project.getActors()).thenReturn(actors);
		shop = element("Shop", SolutionElementKind.SYSTEM, null, null, "The shop.", false);
		web = element("Web App", SolutionElementKind.CONTAINER, shop, "Angular", "Screens.", false);
		api = element("API", SolutionElementKind.CONTAINER, shop, "Spring Boot", null, false);
		db = element("Database", SolutionElementKind.CONTAINER, shop, "MySQL 8", "Orders.", false);
		orders = element("Orders", SolutionElementKind.COMPONENT, api, "Java", "Takes orders.", false);
		pricing = element("Pricing", SolutionElementKind.MODULE, orders, null, "Prices.", false);
		mail = element("Mail", SolutionElementKind.SYSTEM, null, null, "Sends mail.", true);
		customer = actor("Customer", "Buys things.");
		clerk = actor("Clerk", "Packs orders.");
		placeOrder = mock(UseCase.class);
		when(placeOrder.getName()).thenReturn("Place an order");
		relationship(customer, web, null, "HTTPS", placeOrder);
		relationship(web, api, "Calls", "JSON/HTTPS");
		relationship(api, db, "Reads and writes", "JDBC");
		relationship(pricing, mail, "Sends receipts", null);
	}

	private SolutionElement element(String name, SolutionElementKind kind, SolutionElement parent,
			String technology, String text, boolean external) {
		SolutionElement e = mock(SolutionElement.class);
		long id = ids++;
		when(e.getId()).thenReturn(id);
		when(e.getName()).thenReturn(name);
		when(e.getKind()).thenReturn(kind);
		when(e.getParent()).thenReturn(parent);
		when(e.getTechnology()).thenReturn(technology);
		when(e.getText()).thenReturn(text);
		when(e.isExternal()).thenReturn(external);
		when(e.getEntityKey()).thenReturn("SE-" + id);
		when(e.getChildren()).thenReturn(new LinkedHashSet<>());
		if (parent != null) {
			parent.getChildren().add(e);
		}
		elements.add(e);
		return e;
	}

	private Actor actor(String name, String text) {
		Actor a = mock(Actor.class);
		long id = ids++;
		when(a.getId()).thenReturn(id);
		when(a.getName()).thenReturn(name);
		when(a.getText()).thenReturn(text);
		when(a.getEntityKey()).thenReturn("AC-" + id);
		actors.add(a);
		return a;
	}

	private ModelRelationship relationship(ProjectOrDomainEntity from, ProjectOrDomainEntity to, String text,
			String technology, UseCase... useCases) {
		String name = from.getName() + " → " + to.getName();
		ModelRelationship r = mock(ModelRelationship.class);
		long id = ids++;
		when(r.getId()).thenReturn(id);
		when(r.getFrom()).thenReturn(from);
		when(r.getTo()).thenReturn(to);
		when(r.getName()).thenReturn(name);
		when(r.getText()).thenReturn(text);
		when(r.getTechnology()).thenReturn(technology);
		when(r.getEntityKey()).thenReturn("RL-" + id);
		when(r.getUseCases()).thenReturn(new LinkedHashSet<>(List.of(useCases)));
		relationships.add(r);
		return r;
	}

	@Test
	void mapsKindsToC4LevelsWithKeysAndFoldsModulesIntoTheirComponent() {
		List<String> outline = C4Workspace.outline(C4Workspace.of(project).workspace());
		assertThat(outline).contains(
				"Person:Customer AC-" + customer.getId(),
				"SoftwareSystem:Shop SE-" + shop.getId(),
				"SoftwareSystem:Mail SE-" + mail.getId(),
				"Container:Shop.Web App SE-" + web.getId(),
				"Component:Shop.API.Orders SE-" + orders.getId(),
				// The customer's relationship has no description, so its use cases name it.
				"Customer -> Shop.Web App: Place an order [HTTPS]",
				// A module's relationship is drawn at its component.
				"Shop.API.Orders -> Mail: Sends receipts []");
		assertThat(outline).noneMatch(l -> l.contains("Pricing"));
		// An actor with no relationship is not a person in the model.
		assertThat(outline).noneMatch(l -> l.contains("Clerk"));
	}

	@Test
	void tagsExternalSystemsAndDatabases() {
		var model = C4Workspace.of(project).workspace().getModel();
		assertThat(model.getSoftwareSystemWithName("Mail").hasTag(C4Workspace.EXTERNAL)).isTrue();
		assertThat(model.getSoftwareSystemWithName("Shop").hasTag(C4Workspace.EXTERNAL)).isFalse();
		var shopSystem = model.getSoftwareSystemWithName("Shop");
		assertThat(shopSystem.getContainerWithName("Database").hasTag(C4Workspace.DATABASE)).isTrue();
		assertThat(shopSystem.getContainerWithName("API").hasTag(C4Workspace.DATABASE)).isFalse();
	}

	@Test
	void anActorNamedLikeASystemIsKeptApart() {
		Actor mailActor = actor("Mail", null);
		relationship(mail, mailActor, "Delivers", "SMTP");
		var model = C4Workspace.of(project).workspace().getModel();
		assertThat(model.getPersonWithName("Mail (actor)")).isNotNull();
	}

	/** #611: a System actor is an external software system, in both directions and both views. */
	@Test
	void anActorThatIsASystemIsAnExternalSoftwareSystem() {
		Actor payments = actor("Payment Provider", "Takes the payments.");
		when(payments.getKind()).thenReturn(ActorKind.SYSTEM);
		relationship(api, payments, "Charges cards", "HTTPS");
		relationship(payments, web, "Returns the shopper", null);
		C4Workspace c4 = C4Workspace.of(project);
		var model = c4.workspace().getModel();
		var system = model.getSoftwareSystemWithName("Payment Provider");
		assertThat(system.hasTag(C4Workspace.EXTERNAL)).isTrue();
		assertThat(system.getDescription()).isEqualTo("Takes the payments.");
		assertThat(model.getPersonWithName("Payment Provider")).isNull();
		assertThat(model.getPersonWithName("Customer")).isNotNull();
		// The mapping back is to the actor, and it has no views of its own.
		assertThat(c4.requelEntity(system)).isSameAs(payments);
		assertThat(c4.views()).extracting(C4Workspace.View::title)
				.containsExactly("System context: Shop", "Containers: Shop");
		assertThat(C4Workspace.outline(c4.workspace())).contains(
				"SoftwareSystem:Payment Provider AC-" + payments.getId(),
				"Shop.API -> Payment Provider: Charges cards [HTTPS]",
				"Payment Provider -> Shop.Web App: Returns the shopper []");
		for (String view : List.of(DiagramDto.CONTEXT, DiagramDto.CONTAINER)) {
			assertThat(service.view(project, shop, view, null).text()).contains("Payment Provider");
			assertThat(service.view(project, shop, view, "c4plantuml").text())
					.containsPattern("System_Ext\\(|System\\(PaymentProvider");
		}
	}

	@Test
	void aSystemActorNamedLikeASystemIsKeptApart() {
		Actor mailActor = actor("Mail", null);
		when(mailActor.getKind()).thenReturn(ActorKind.SYSTEM);
		relationship(mailActor, web, "Opens", null);
		var model = C4Workspace.of(project).workspace().getModel();
		assertThat(model.getSoftwareSystemWithName("Mail (actor)").hasTag(C4Workspace.EXTERNAL)).isTrue();
		assertThat(model.getSoftwareSystemWithName("Mail")).isNotNull();
	}

	@Test
	void hasAContextAndAContainerViewForEachSystemItBuilds() {
		List<C4ViewDto> views = service.views(project);
		assertThat(views).extracting(C4ViewDto::type, C4ViewDto::title).containsExactly(
				org.assertj.core.groups.Tuple.tuple(DiagramDto.CONTEXT, "System context: Shop"),
				org.assertj.core.groups.Tuple.tuple(DiagramDto.CONTAINER, "Containers: Shop"));
		assertThat(views.get(0).system().entityKey()).isEqualTo("SE-" + shop.getId());
	}

	@Test
	void theContextViewShowsTheSystemItsPeopleAndTheSystemsItUses() {
		DiagramDto mermaid = service.view(project, shop, DiagramDto.CONTEXT, null);
		assertThat(mermaid.format()).isEqualTo(DiagramDto.MERMAID);
		assertThat(mermaid.text()).startsWith("graph LR").contains("Customer", "Shop", "Mail")
				.doesNotContain("Web App");
		DiagramDto containers = service.view(project, shop, DiagramDto.CONTAINER, "mermaid");
		assertThat(containers.text()).contains("Web App", "API", "Database", "JSON/HTTPS");
	}

	/** #609: explicit C4 colours, and no white panel or white boundary for a dark page. */
	@Test
	void theViewsReadOnALightAndADarkPage() {
		String context = service.view(project, shop, DiagramDto.CONTEXT, null).text();
		String containers = service.view(project, shop, DiagramDto.CONTAINER, null).text();
		assertThat(context).contains("fill:#08427b,stroke:#052e56,color:#ffffff")
				.contains("fill:#1168bd,stroke:#0b4884,color:#ffffff")
				.contains("fill:#999999,stroke:#6b6b6b,color:#ffffff")
				.contains("style diagram fill:none,stroke:none");
		assertThat(containers).contains("fill:#438dd5,stroke:#2e6295,color:#ffffff")
				.containsPattern("style \\d+ fill:none,stroke:#888888,color:#888888");
		for (String text : List.of(context, containers)) {
			assertThat(text).doesNotContain("fill:#ffffff").doesNotContain("color:#444444");
		}
		// The PlantUML export carries the palette; C4-PlantUML's own stdlib colours are the same palette.
		assertThat(service.view(project, shop, DiagramDto.CONTAINER, DiagramDto.PLANTUML).text())
				.containsIgnoringCase("#438dd5");
	}

	@Test
	void exportsPlantUmlAndC4PlantUml() {
		assertThat(service.view(project, shop, DiagramDto.CONTEXT, "plantuml").text()).startsWith("@startuml");
		assertThat(service.view(project, shop, DiagramDto.CONTAINER, "c4plantuml").text())
				.startsWith("@startuml").contains("!include <C4/C4_Container>", "Container(");
	}

	@Test
	void refusesUnknownFormatsViewsAndViewsASystemDoesNotHave() {
		assertThatThrownBy(() -> service.view(project, shop, DiagramDto.CONTEXT, "svg"))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Unknown format");
		assertThatThrownBy(() -> service.view(project, shop, "component", null))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Unknown view");
		assertThatThrownBy(() -> service.view(project, mail, DiagramDto.CONTEXT, null))
				.isInstanceOf(C4DiagramService.NoSuchViewException.class).hasMessageContaining("builds");
		SolutionElement empty = element("Empty", SolutionElementKind.SYSTEM, null, null, "Nothing yet.", false);
		assertThatThrownBy(() -> service.view(project, empty, DiagramDto.CONTAINER, null))
				.isInstanceOf(C4DiagramService.NoSuchViewException.class).hasMessageContaining("no containers");
	}

	@Test
	void findsOnlyWhatRequelCanFixAndNamesTheSubject() {
		List<C4FindingDto> findings = service.findings(project);
		List<String> lines = new ArrayList<>();
		for (C4FindingDto f : findings) {
			lines.add(f.type() + " " + f.subject().entityKey());
		}
		assertThat(lines).contains(
				// API has no description; the module's relationship has no technology.
				"model.container.description SE-" + api.getId(),
				"model.relationship.technology RL-" + relationships.stream()
						.filter(r -> r.getFrom() == pricing).findFirst().orElseThrow().getId());
		// Nothing about documentation, decisions, scope or tooling; components are never in a view.
		assertThat(findings).noneMatch(f -> f.type().contains("documentation") || f.type().contains("decisions")
				|| f.type().startsWith("workspace") || f.type().startsWith("views"));
		assertThat(findings).noneMatch(f -> f.type().equals("model.element.notinview")
				&& f.subject().entityKey().equals("SE-" + orders.getId()));
		assertThat(findings).allMatch(f -> f.severity() != null && f.message() != null && f.subject() != null);
	}

	@Test
	void anEmptyModelHasNoViewsAndNoFindings() {
		elements.clear();
		relationships.clear();
		assertThat(service.views(project)).isEmpty();
		assertThat(service.findings(project)).isEmpty();
	}

	// ── #621: the drawing the Model page selects in ──────────────────────────────────────────

	/** The nodes of a view as "shape KEY", with the marker each has checked against the drawing. */
	private List<String> marked(C4DrawingDto drawing) {
		for (C4NodeDto node : drawing.nodes()) {
			if (C4NodeDto.LINE.equals(node.shape())) {
				assertThat(drawing.drawing()).containsOnlyOnce(" " + node.marker() + "@-->");
			} else {
				assertThat(drawing.drawing() + "\n").containsOnlyOnce(" " + node.marker() + "\n");
			}
		}
		assertThat(drawing.nodes()).extracting(C4NodeDto::marker).doesNotHaveDuplicates();
		return drawing.nodes().stream().map(n -> n.shape() + " " + n.item().entityKey()).toList();
	}

	private ModelRelationship between(ProjectOrDomainEntity from, ProjectOrDomainEntity to) {
		return relationships.stream().filter(r -> r.getFrom() == from && r.getTo() == to).findFirst().orElseThrow();
	}

	@Test
	void theContainerDrawingMarksTheBoundaryTheNodesAndTheLines() {
		C4DrawingDto drawing = service.drawing(project, shop, DiagramDto.CONTAINER);
		assertThat(marked(drawing)).containsExactlyInAnyOrder(
				"boundary SE-" + shop.getId(),
				"node AC-" + customer.getId(), "node SE-" + web.getId(), "node SE-" + api.getId(),
				"node SE-" + db.getId(), "node SE-" + mail.getId(),
				"line RL-" + between(customer, web).getId(), "line RL-" + between(web, api).getId(),
				"line RL-" + between(api, db).getId(),
				// Implied from the module's relationship, the only one from API to Mail.
				"line RL-" + between(pricing, mail).getId());
		assertThat(drawing.nodes()).filteredOn(n -> n.item().entityKey().startsWith("AC-"))
				.allMatch(n -> n.item().entityType().equals("Actor"));
		assertThat(drawing.drawing()).startsWith("graph LR").contains("[External system]", "[Container: MySQL 8]",
				"[(\"<div class='rq-c4-name'>Database</div>", "rq-c4-person", "rq-c4-external", "rq-c4-database");
	}

	/** The compact drawing leaves out descriptions and colours; the source beside it is today's. */
	@Test
	void theDrawingGoesBesideTheSourceItDoesNotReplace() {
		for (String type : List.of(DiagramDto.CONTEXT, DiagramDto.CONTAINER)) {
			C4DrawingDto drawing = service.drawing(project, shop, type);
			DiagramDto source = service.view(project, shop, type, null);
			assertThat(new DiagramDto(drawing.type(), drawing.format(), drawing.title(), drawing.text()))
					.isEqualTo(source);
			assertThat(source.text()).contains("Buys things.").doesNotContain("rq-n").doesNotContain("rq-c4");
			assertThat(drawing.drawing()).doesNotContain("Buys things.").doesNotContain("fill:").doesNotContain("style ");
		}
	}

	/** In the context view a system is a node; in its own container view it is the boundary. */
	@Test
	void theSystemIsANodeInOneViewAndTheBoundaryInTheOther() {
		assertThat(marked(service.drawing(project, shop, DiagramDto.CONTEXT)))
				.contains("node SE-" + shop.getId()).noneMatch(n -> n.startsWith("boundary"));
		assertThat(marked(service.drawing(project, shop, DiagramDto.CONTAINER)))
				.contains("boundary SE-" + shop.getId()).doesNotContain("node SE-" + shop.getId());
	}

	/** Two items with one name keep their own markers, and the label is the name without a suffix. */
	@Test
	void itemsWithTheSameNameAreToldApart() {
		Actor mailActor = actor("Mail", null);
		when(mailActor.getKind()).thenReturn(ActorKind.SYSTEM);
		relationship(mailActor, web, "Opens", null);
		C4DrawingDto drawing = service.drawing(project, shop, DiagramDto.CONTAINER);
		assertThat(marked(drawing)).contains("node AC-" + mailActor.getId(), "node SE-" + mail.getId());
		assertThat(drawing.drawing().split(">Mail<", -1)).hasSize(3);
		assertThat(drawing.drawing()).doesNotContain("(actor)");
	}

	/** A line Structurizr implied for one relationship is that relationship's; for several it is nobody's. */
	@Test
	void anImpliedLineIsMarkedOnlyWhenItStandsForOneRelationship() {
		String customerUsesWeb = "line RL-" + between(customer, web).getId();
		C4DrawingDto one = service.drawing(project, shop, DiagramDto.CONTEXT);
		assertThat(marked(one)).contains(customerUsesWeb);
		assertThat(one.drawing()).contains("|\"Place an order\"|").doesNotContain("more");

		ModelRelationship second = relationship(customer, api, "Checks the order", null);
		C4DrawingDto several = service.drawing(project, shop, DiagramDto.CONTEXT);
		assertThat(marked(several)).doesNotContain(customerUsesWeb)
				.noneMatch(n -> n.equals("line RL-" + second.getId()));
		assertThat(several.drawing()).contains("<br/>and 1 more\"|");
		// Each still has its own line where both ends are drawn.
		assertThat(marked(service.drawing(project, shop, DiagramDto.CONTAINER)))
				.contains(customerUsesWeb, "line RL-" + second.getId());
	}

	/**
	 * A relationship at the system itself is the line between the two: Structurizr implies no other, so
	 * the one inside the system isn't in this view.
	 */
	@Test
	void aRelationshipWithItsOwnLineIsThatLine() {
		ModelRelationship direct = relationship(customer, shop, "Is a member of", null);
		C4DrawingDto drawing = service.drawing(project, shop, DiagramDto.CONTEXT);
		assertThat(marked(drawing)).contains("line RL-" + direct.getId())
				.doesNotContain("line RL-" + between(customer, web).getId());
		assertThat(drawing.drawing()).contains("|\"Is a member of\"|");
	}

	/**
	 * Structurizr draws one line for two relationships with the same text when one is at the container and
	 * the other at something inside it. The line is the container's, whichever was added first.
	 */
	@Test
	void aLineImpliedFirstIsStillTheRelationshipBetweenItsOwnEnds() {
		SolutionElement cart = element("Cart", SolutionElementKind.COMPONENT, web, null, null, false);
		ModelRelationship inside = relationship(customer, cart, null, null, placeOrder);
		ModelRelationship atWeb = between(customer, web);
		// "Customer → Cart" sorts before "Customer → Web App", so its implied line is there first.
		C4Workspace c4 = C4Workspace.of(project);
		assertThat(c4.workspace().getModel().getRelationships()).noneMatch(r -> c4.requelRelationship(r) == atWeb);

		C4DrawingDto drawing = service.drawing(project, shop, DiagramDto.CONTAINER);
		assertThat(marked(drawing)).contains("line RL-" + atWeb.getId()).doesNotContain("line RL-" + inside.getId());
		assertThat(drawing.drawing()).contains("|\"Place an order\"|").doesNotContain("more");
	}

	@Test
	void labelsShowAsTypedAndLongLineTextIsCut() {
		when(web.getName()).thenReturn("Web \"App\" <b>; #1");
		when(between(web, api).getText()).thenReturn("Calls ".repeat(40));
		String drawing = service.drawing(project, shop, DiagramDto.CONTAINER).drawing();
		assertThat(drawing).contains("Web #quot;App#quot; #lt;b#gt;#59; #35;1");
		assertThat(drawing.lines().filter(l -> l.contains("Calls")).findFirst().orElseThrow())
				.contains("…\"|").hasSizeLessThan(110);
	}

	@Test
	void theViewsSayWhatEachShows() {
		List<C4ViewDto> views = service.views(project);
		assertThat(views.get(0).items()).extracting(i -> i.entityKey()).contains("SE-" + shop.getId(),
				"SE-" + mail.getId(), "AC-" + customer.getId()).doesNotContain("SE-" + web.getId());
		assertThat(views.get(1).items()).extracting(i -> i.entityKey()).contains("SE-" + shop.getId(),
				"SE-" + web.getId(), "SE-" + db.getId())
				// Components and modules are never drawn, and neither is an actor nothing relates to.
				.doesNotContain("SE-" + orders.getId(), "SE-" + pricing.getId(), "AC-" + clerk.getId())
				.doesNotHaveDuplicates();
	}

	@Test
	void theDrawingIsRefusedWhereTheViewIs() {
		assertThatThrownBy(() -> service.drawing(project, shop, "component"))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Unknown view");
		assertThatThrownBy(() -> service.drawing(project, mail, DiagramDto.CONTEXT))
				.isInstanceOf(C4DiagramService.NoSuchViewException.class).hasMessageContaining("builds");
	}
}
