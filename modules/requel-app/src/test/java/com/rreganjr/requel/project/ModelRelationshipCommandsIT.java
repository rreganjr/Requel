/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2008, 2009, 2025 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.project;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.annotation.command.EditNoteCommand;
import com.rreganjr.requel.project.command.AddUseCaseToRelationshipCommand;
import com.rreganjr.requel.project.command.DeleteActorCommand;
import com.rreganjr.requel.project.command.DeleteModelRelationshipCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteSolutionElementCommand;
import com.rreganjr.requel.project.command.DeleteUseCaseCommand;
import com.rreganjr.requel.project.command.EditActorCommand;
import com.rreganjr.requel.project.command.EditModelRelationshipCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditScenarioStepCommand;
import com.rreganjr.requel.project.command.EditSolutionElementCommand;
import com.rreganjr.requel.project.command.EditUseCaseCommand;
import com.rreganjr.requel.project.command.MoveSolutionElementCommand;
import com.rreganjr.requel.project.command.RemoveUseCaseFromRelationshipCommand;
import com.rreganjr.requel.user.User;

/**
 * Issue #583: relationships between actors and solution elements. The commands keep the end
 * rules and one relationship per direction, refusing each break with the rule; a use case delete
 * drops the citation and keeps the relationship; deleting an end deletes its relationships.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class ModelRelationshipCommandsIT extends AbstractIntegrationTestCase {

	@Autowired
	private JdbcTemplate jdbcTemplate;

	private User admin;

	@BeforeAll
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
	}

	@Test
	void anActorToContainerRelationshipCitesUseCases() throws Exception {
		Project project = createProject("rel-create");
		Actor customer = actor(project, "Customer");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement web = element(project, "Web App", SolutionElementKind.CONTAINER, shop);
		UseCase browse = useCase(project, "Browse catalog", "Customer");
		UseCase buy = useCase(project, "Buy item", "Customer");

		ModelRelationship uses = relate(project, customer, web, "Shops using", "HTTPS",
				List.of(browse, buy));

		assertTrue(uses.getEntityKey().matches("RL-[0-9A-HJKMNP-TV-Z]{6}"), uses.getEntityKey());
		assertEquals("Customer → Web App", uses.getName());
		Map<String, Object> row = jdbcTemplate.queryForMap("SELECT from_actor_id, from_element_id,"
				+ " to_actor_id, to_element_id, technology FROM model_relationships WHERE id = ?",
				uses.getId());
		assertEquals(customer.getId(), ((Number) row.get("from_actor_id")).longValue());
		assertNull(row.get("from_element_id"));
		assertNull(row.get("to_actor_id"));
		assertEquals(web.getId(), ((Number) row.get("to_element_id")).longValue());
		assertEquals("HTTPS", row.get("technology"));
		assertEquals(List.of(browse.getId(), buy.getId()), citedUseCases(uses));

		// element to actor and element to element are fine too
		SolutionElement api = element(project, "API", SolutionElementKind.CONTAINER, shop);
		relate(project, web, api, "Calls", "JSON/HTTPS", null);
		relate(project, api, customer, "Emails", null, null);
	}

	@Test
	void eachBrokenEndRuleIsRefusedSayingWhich() throws Exception {
		Project project = createProject("rel-rules");
		Actor customer = actor(project, "Customer");
		Actor clerk = actor(project, "Clerk");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement web = element(project, "Web App", SolutionElementKind.CONTAINER, shop);
		SolutionElement cart = element(project, "Cart", SolutionElementKind.COMPONENT, web);

		assertRefused("A relationship can't join two actors; Customer and Clerk are both actors.",
				() -> relate(project, customer, clerk, null, null, null));
		assertRefused("A relationship can't join Web App to itself.",
				() -> relate(project, web, web, null, null, null));
		assertRefused("Web App is inside Shop, so they can't be related.",
				() -> relate(project, shop, web, null, null, null));
		assertRefused("Cart is inside Shop, so they can't be related.",
				() -> relate(project, cart, shop, null, null, null));

		ModelRelationship first = relate(project, customer, web, null, null, null);
		assertRefused("Customer → Web App already exists (" + first.getEntityKey()
				+ "); add the use case to it.", () -> relate(project, customer, web, null, null, null));
		relate(project, web, customer, "Replies", null, null); // the other direction is its own
	}

	@Test
	void anEditChangesTheDescriptionTechnologyUseCasesAndEnds() throws Exception {
		Project project = createProject("rel-edit");
		Actor customer = actor(project, "Customer");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement other = element(project, "Other", SolutionElementKind.SYSTEM, null);
		UseCase browse = useCase(project, "Browse catalog", "Customer");
		UseCase buy = useCase(project, "Buy item", "Customer");
		ModelRelationship uses = relate(project, customer, shop, "Uses", "HTTPS", List.of(browse));

		EditModelRelationshipCommand edit = editCommand(uses);
		edit.setText("Shops on");
		edit.setTechnology(" ");
		edit.setUseCases(List.of(buy));
		ModelRelationship edited = getCommandHandler().execute(edit).getModelRelationship();
		assertEquals("Shops on", edited.getText());
		assertNull(edited.getTechnology());
		assertEquals(List.of(buy.getId()), citedUseCases(edited));

		AddUseCaseToRelationshipCommand add = getProjectCommandFactory().newAddUseCaseToRelationshipCommand();
		add.setEditedBy(admin);
		add.setModelRelationship(edited);
		add.setUseCase(browse);
		getCommandHandler().execute(add);
		getCommandHandler().execute(addAgain(edited, browse)); // citing twice changes nothing
		assertEquals(List.of(browse.getId(), buy.getId()), citedUseCases(edited));

		RemoveUseCaseFromRelationshipCommand remove = getProjectCommandFactory()
				.newRemoveUseCaseFromRelationshipCommand();
		remove.setEditedBy(admin);
		remove.setModelRelationship(edited);
		remove.setUseCase(buy);
		getCommandHandler().execute(remove);
		assertEquals(List.of(browse.getId()), citedUseCases(edited));

		// #609: an end can change, keeping the key, description, technology and use cases
		String key = edited.getEntityKey();
		EditModelRelationshipCommand moveEnd = editCommand(edited);
		moveEnd.setTo(other);
		getCommandHandler().execute(moveEnd);
		ModelRelationship moved = moveEnd.getModelRelationship();
		assertEquals("Customer → Other", moved.getName());
		assertEquals(key, moved.getEntityKey());
		assertEquals(List.of(browse.getId()), citedUseCases(moved));

		// a swap, and the rules: no end inside the other, no second relationship the same way
		EditModelRelationshipCommand swap = editCommand(moved);
		swap.setFrom(other);
		swap.setTo(customer);
		getCommandHandler().execute(swap);
		assertEquals("Other → Customer", swap.getModelRelationship().getName());
		ModelRelationship back = relate(project, customer, other, null, null, null);
		EditModelRelationshipCommand clash = editCommand(back);
		clash.setFrom(other);
		clash.setTo(customer);
		assertRefused("Other → Customer already exists (" + key + ").",
				() -> getCommandHandler().execute(clash));
	}

	@Test
	void deletingAUseCaseDropsTheCitationAndKeepsTheRelationship() throws Exception {
		Project project = createProject("rel-uc-delete");
		Actor customer = actor(project, "Customer");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		UseCase browse = useCase(project, "Browse catalog", "Customer");
		UseCase buy = useCase(project, "Buy item", "Customer");
		ModelRelationship uses = relate(project, customer, shop, "Uses", null, List.of(browse, buy));

		DeleteUseCaseCommand delete = getProjectCommandFactory().newDeleteUseCaseCommand();
		delete.setEditedBy(admin);
		delete.setUseCase(browse);
		getCommandHandler().execute(delete);

		assertEquals(1, count("SELECT COUNT(*) FROM model_relationships WHERE id = ?", uses.getId()));
		assertEquals(List.of(buy.getId()), citedUseCases(uses));
	}

	@Test
	void deletingAnEndDeletesItsRelationships() throws Exception {
		Project project = createProject("rel-end-delete");
		Actor customer = actor(project, "Customer");
		Actor clerk = actor(project, "Clerk");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement web = element(project, "Web App", SolutionElementKind.CONTAINER, shop);
		SolutionElement billing = element(project, "Billing", SolutionElementKind.SYSTEM, null);
		ModelRelationship customerToWeb = relate(project, customer, web, null, null, null);
		ModelRelationship webToBilling = relate(project, web, billing, null, null, null);
		ModelRelationship clerkToBilling = relate(project, clerk, billing, null, null, null);
		note(project, webToBilling, "Settles nightly.");

		DeleteActorCommand deleteActor = getProjectCommandFactory().newDeleteActorCommand();
		deleteActor.setEditedBy(admin);
		deleteActor.setActor(customer);
		getCommandHandler().execute(deleteActor);
		assertEquals(0, count("SELECT COUNT(*) FROM model_relationships WHERE id = ?", customerToWeb.getId()));

		// the subtree delete takes the relationships of every element in it
		DeleteSolutionElementCommand deleteShop = getProjectCommandFactory().newDeleteSolutionElementCommand();
		deleteShop.setEditedBy(admin);
		deleteShop.setSolutionElement(shop);
		getCommandHandler().execute(deleteShop);
		assertEquals(0, count("SELECT COUNT(*) FROM model_relationships WHERE id = ?", webToBilling.getId()));
		assertEquals(0, count("SELECT COUNT(*) FROM model_relationships_annotations"
				+ " WHERE model_relationship_impl_id = ?", webToBilling.getId()));
		assertEquals(1, count("SELECT COUNT(*) FROM model_relationships WHERE id = ?", clerkToBilling.getId()));

		DeleteModelRelationshipCommand delete = getProjectCommandFactory().newDeleteModelRelationshipCommand();
		delete.setEditedBy(admin);
		delete.setModelRelationship(clerkToBilling);
		getCommandHandler().execute(delete);
		assertEquals(0, count("SELECT COUNT(*) FROM model_relationships WHERE projectordomain_id = ?",
				project.getId()));
		assertEquals(1, count("SELECT COUNT(*) FROM solution_elements WHERE id = ?", billing.getId()));
	}

	@Test
	void aMoveThatPutsOneEndInsideTheOtherIsRefused() throws Exception {
		Project project = createProject("rel-move");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement web = element(project, "Web App", SolutionElementKind.CONTAINER, shop);
		SolutionElement api = element(project, "API", SolutionElementKind.CONTAINER, shop);
		SolutionElement cart = element(project, "Cart", SolutionElementKind.COMPONENT, web);
		SolutionElement rules = element(project, "Rules", SolutionElementKind.MODULE, cart);
		SolutionElement pricing = element(project, "Pricing", SolutionElementKind.COMPONENT, api);
		ModelRelationship rulesToPricing = relate(project, rules, pricing, null, null, null);

		MoveSolutionElementCommand move = getProjectCommandFactory().newMoveSolutionElementCommand();
		move.setEditedBy(admin);
		move.setSolutionElement(rules);
		move.setParent(pricing);
		assertRefused("Moving Rules there would put Rules → Pricing (" + rulesToPricing.getEntityKey()
				+ ") inside one of its own ends; delete that relationship first.",
				() -> getCommandHandler().execute(move));

		// a move that keeps the ends apart is fine
		MoveSolutionElementCommand fine = getProjectCommandFactory().newMoveSolutionElementCommand();
		fine.setEditedBy(admin);
		fine.setSolutionElement(cart);
		fine.setParent(api);
		getCommandHandler().execute(fine);
	}

	@Test
	void deletingTheProjectDeletesItsRelationships() throws Exception {
		Project project = createProject("rel-project-delete");
		Actor customer = actor(project, "Customer");
		SolutionElement shop = element(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement web = element(project, "Web App", SolutionElementKind.CONTAINER, shop);
		UseCase browse = useCase(project, "Browse catalog", "Customer");
		ModelRelationship uses = relate(project, customer, web, null, null, List.of(browse));
		note(project, uses, "A note.");

		Project current = getProjectRepository().findProjectByName(project.getName());
		DeleteProjectCommand delete = getProjectCommandFactory().newDeleteProjectCommand();
		delete.setEditedBy(admin);
		delete.setProject(current);
		delete.setExpectedVersion(current.getVersion());
		getCommandHandler().execute(delete);

		assertEquals(0, count("SELECT COUNT(*) FROM model_relationships WHERE projectordomain_id = ?",
				project.getId()));
		assertEquals(0, count("SELECT COUNT(*) FROM model_relationship_use_cases WHERE relationship_id = ?",
				uses.getId()));
	}

	// ---- helpers ----------------------------------------------------------------------------

	private ModelRelationship relate(Project project, ProjectOrDomainEntity from,
			ProjectOrDomainEntity to, String text, String technology, List<UseCase> useCases)
			throws Exception {
		EditModelRelationshipCommand command = getProjectCommandFactory().newEditModelRelationshipCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setFrom(from);
		command.setTo(to);
		command.setText(text);
		command.setTechnology(technology);
		if (useCases != null) {
			command.setUseCases(useCases);
		}
		return getCommandHandler().execute(command).getModelRelationship();
	}

	private EditModelRelationshipCommand editCommand(ModelRelationship relationship) {
		EditModelRelationshipCommand command = getProjectCommandFactory().newEditModelRelationshipCommand();
		command.setEditedBy(admin);
		command.setModelRelationship(relationship);
		return command;
	}

	private AddUseCaseToRelationshipCommand addAgain(ModelRelationship relationship, UseCase useCase) {
		AddUseCaseToRelationshipCommand add = getProjectCommandFactory().newAddUseCaseToRelationshipCommand();
		add.setEditedBy(admin);
		add.setModelRelationship(relationship);
		add.setUseCase(useCase);
		return add;
	}

	private Actor actor(Project project, String name) throws Exception {
		EditActorCommand command = getProjectCommandFactory().newEditActorCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText("The " + name + ".");
		return getCommandHandler().execute(command).getActor();
	}

	private SolutionElement element(Project project, String name, SolutionElementKind kind,
			SolutionElement parent) throws Exception {
		EditSolutionElementCommand command = getProjectCommandFactory().newEditSolutionElementCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText("The " + name + ".");
		command.setKind(kind);
		command.setParent(parent);
		return getCommandHandler().execute(command).getSolutionElement();
	}

	private UseCase useCase(Project project, String name, String actorName) throws Exception {
		Project current = getProjectRepository().findProjectByName(project.getName());
		EditScenarioStepCommand step = getProjectCommandFactory().newEditScenarioStepCommand();
		step.setEditedBy(admin);
		step.setProjectOrDomain(current);
		step.setName("step for " + name);
		step.setText("step");
		step.setScenarioTypeName(ScenarioType.Primary.name());
		EditUseCaseCommand command = getProjectCommandFactory().newEditUseCaseCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(current);
		command.setName(name);
		command.setText("use case");
		command.setPrimaryActorName(actorName);
		command.setStepCommands(List.of(step));
		return getCommandHandler().execute(command).getUseCase();
	}

	private void note(Project project, ModelRelationship relationship, String text) throws Exception {
		EditNoteCommand command = getAnnotationCommandFactory().newEditNoteCommand();
		command.setEditedBy(admin);
		command.setGroupingObject(getProjectRepository().findProjectByName(project.getName()));
		command.setAnnotatable(getProjectRepository().get(relationship));
		command.setText(text);
		getCommandHandler().execute(command);
	}

	private List<Long> citedUseCases(ModelRelationship relationship) {
		return jdbcTemplate.queryForList("SELECT use_case_id FROM model_relationship_use_cases"
				+ " WHERE relationship_id = ? ORDER BY use_case_id", Long.class, relationship.getId());
	}

	private int count(String sql, Object... args) {
		return jdbcTemplate.queryForObject(sql, Integer.class, args);
	}

	private static void assertRefused(String expected, org.junit.jupiter.api.function.Executable action) {
		Exception refused = assertThrows(Exception.class, action);
		StringBuilder messages = new StringBuilder();
		for (Throwable t = refused; t != null; t = t.getCause()) {
			messages.append(t.getMessage()).append(" | ");
		}
		assertTrue(messages.toString().contains(expected), "expected \"" + expected + "\" in: " + messages);
	}

	private Project createProject(String label) throws Exception {
		long ts = System.nanoTime();
		EditProjectCommand command = getProjectCommandFactory().newEditProjectCommand();
		command.setEditedBy(admin);
		command.setName(label + "-" + ts);
		command.setText("test project for " + label);
		command.setOrganizationName("RelationshipsOrg-" + ts);
		return getCommandHandler().execute(command).getProject();
	}
}
