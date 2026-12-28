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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.requel.annotation.command.EditNoteCommand;
import com.rreganjr.requel.project.command.AddGlossaryTermRefererCommand;
import com.rreganjr.requel.project.command.DeleteGlossaryTermCommand;
import com.rreganjr.requel.project.command.DeleteProjectCommand;
import com.rreganjr.requel.project.command.DeleteSolutionElementCommand;
import com.rreganjr.requel.project.command.EditGlossaryTermCommand;
import com.rreganjr.requel.project.command.EditModelRelationshipCommand;
import com.rreganjr.requel.project.command.EditProjectCommand;
import com.rreganjr.requel.project.command.EditSolutionElementCommand;
import com.rreganjr.requel.project.command.MoveSolutionElementCommand;
import com.rreganjr.requel.project.command.ReplaceTermTextCommand;
import com.rreganjr.requel.user.User;

/**
 * Issue #582: solution elements, the systems, containers, components and modules a project
 * builds. The commands keep the level rules, a fixed kind and names unique among siblings, and
 * refuse each break with the rule; a delete takes the whole subtree, deepest first.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class SolutionElementCommandsIT extends AbstractIntegrationTestCase {

	@Autowired
	private JdbcTemplate jdbcTemplate;

	@Autowired
	private PlatformTransactionManager transactionManager;

	private User admin;

	@BeforeAll
	void setUp() throws Exception {
		initializeBaselineData();
		admin = getUserRepository().findUserByUsername("admin");
	}

	@Test
	void aTreeIsBuiltLevelByLevelAndReadInTreeOrder() throws Exception {
		Project project = createProject("se-tree");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement payments = create(project, "Payments", SolutionElementKind.SYSTEM, null,
				"Stripe", true);
		SolutionElement web = create(project, "Web App", SolutionElementKind.CONTAINER, shop,
				"Angular", false);
		SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER, shop);
		SolutionElement cart = create(project, "Cart", SolutionElementKind.COMPONENT, api);
		SolutionElement pricing = create(project, "Pricing", SolutionElementKind.MODULE, cart);
		SolutionElement rules = create(project, "Rules", SolutionElementKind.MODULE, pricing);

		assertTrue(shop.getEntityKey().matches("SE-[0-9A-HJKMNP-TV-Z]{6}"), shop.getEntityKey());
		Map<String, Object> row = jdbcTemplate.queryForMap("SELECT kind, technology, is_external,"
				+ " parent_id FROM solution_elements WHERE id = ?", payments.getId());
		assertEquals("SYSTEM", row.get("kind"));
		assertEquals("Stripe", row.get("technology"));
		assertEquals(Boolean.TRUE, row.get("is_external"));
		assertNull(row.get("parent_id"));
		assertEquals(pricing.getId(), parentId(rules));
		assertEquals("Angular", jdbcTemplate.queryForObject(
				"SELECT technology FROM solution_elements WHERE id = ?", String.class, web.getId()));

		List<String> names = inTransaction(() -> SolutionElements
				.inTreeOrder(reload(project).getSolutionElements()).stream()
				.map(e -> SolutionElements.depthOf(e) + ":" + e.getName()).toList());
		assertEquals(List.of("0:Payments", "0:Shop", "1:API", "2:Cart", "3:Pricing", "4:Rules",
				"1:Web App"), names);
	}

	@Test
	void eachBrokenRuleIsRefusedSayingWhich() throws Exception {
		Project project = createProject("se-rules");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER, shop);

		assertRefused("A CONTAINER must sit in a SYSTEM; Orphan has no parent.",
				() -> create(project, "Orphan", SolutionElementKind.CONTAINER, null));
		assertRefused("Only a SYSTEM can be external; Web is a CONTAINER.",
				() -> create(project, "Web", SolutionElementKind.CONTAINER, shop, null, true));
		assertRefused("A MODULE must sit in a COMPONENT or a MODULE; API is a CONTAINER.",
				() -> create(project, "Utils", SolutionElementKind.MODULE, api));
		assertRefused("A SYSTEM has no parent; Billing can't sit in Shop.",
				() -> create(project, "Billing", SolutionElementKind.SYSTEM, shop));
		assertRefused("There is already a CONTAINER named API in Shop.",
				() -> create(project, "api", SolutionElementKind.CONTAINER, shop));
		assertRefused("A kind is required",
				() -> create(project, "Kindless", null, null));

		// the same name under another parent is fine
		SolutionElement other = create(project, "Back Office", SolutionElementKind.SYSTEM, null);
		create(project, "API", SolutionElementKind.CONTAINER, other);
	}

	@Test
	void anEditKeepsTheKindAndChecksTheRules() throws Exception {
		Project project = createProject("se-edit");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER, shop);
		create(project, "Web", SolutionElementKind.CONTAINER, shop);

		EditSolutionElementCommand edit = editCommand(api);
		edit.setName("Public API");
		edit.setText("Serves the apps.");
		edit.setTechnology("Spring Boot");
		SolutionElement edited = getCommandHandler().execute(edit).getSolutionElement();
		assertEquals("Public API", edited.getName());
		assertEquals("Spring Boot", edited.getTechnology());
		assertEquals(SolutionElementKind.CONTAINER, edited.getKind());

		EditSolutionElementCommand clearTechnology = editCommand(edited);
		clearTechnology.setTechnology(" ");
		assertNull(getCommandHandler().execute(clearTechnology).getSolutionElement().getTechnology());

		EditSolutionElementCommand changeKind = editCommand(edited);
		changeKind.setKind(SolutionElementKind.COMPONENT);
		assertRefused("The kind of Public API is CONTAINER and can't change",
				() -> getCommandHandler().execute(changeKind));

		EditSolutionElementCommand external = editCommand(edited);
		external.setExternal(true);
		assertRefused("Only a SYSTEM can be external; Public API is a CONTAINER.",
				() -> getCommandHandler().execute(external));

		EditSolutionElementCommand clash = editCommand(edited);
		clash.setName("WEB");
		assertRefused("There is already a CONTAINER named Web in Shop.",
				() -> getCommandHandler().execute(clash));

		EditSolutionElementCommand externalSystem = editCommand(shop);
		externalSystem.setExternal(true);
		assertTrue(getCommandHandler().execute(externalSystem).getSolutionElement().isExternal());
	}

	@Test
	void aMoveKeepsTheRulesAndRefusesItsOwnSubtree() throws Exception {
		Project project = createProject("se-move");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER, shop);
		SolutionElement worker = create(project, "Worker", SolutionElementKind.CONTAINER, shop);
		SolutionElement cart = create(project, "Cart", SolutionElementKind.COMPONENT, api);
		SolutionElement pricing = create(project, "Pricing", SolutionElementKind.MODULE, cart);
		SolutionElement rules = create(project, "Rules", SolutionElementKind.MODULE, pricing);
		create(project, "Cart", SolutionElementKind.COMPONENT, worker);

		assertRefused("There is already a COMPONENT named Cart in Worker.",
				() -> move(cart, worker));
		assertRefused("A COMPONENT must sit in a CONTAINER; Shop is a SYSTEM.",
				() -> move(cart, shop));
		assertRefused("Can't move Pricing into Rules, which is inside it.",
				() -> move(pricing, rules));
		assertRefused("Can't move Pricing into itself.", () -> move(pricing, pricing));

		move(rules, cart); // a module can sit in a component
		assertEquals(cart.getId(), parentId(rules));
		move(pricing, rules); // and now in a module that is no longer under it
		assertEquals(rules.getId(), parentId(pricing));
		assertEquals("COMPONENT", jdbcTemplate.queryForObject(
				"SELECT kind FROM solution_elements WHERE id = ?", String.class, cart.getId()));
	}

	@Test
	void deletingASystemTakesEveryDescendantAndTheirAnnotations() throws Exception {
		Project project = createProject("se-delete");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement kept = create(project, "Kept", SolutionElementKind.SYSTEM, null);
		SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER, shop);
		SolutionElement cart = create(project, "Cart", SolutionElementKind.COMPONENT, api);
		SolutionElement pricing = create(project, "Pricing", SolutionElementKind.MODULE, cart);
		note(project, cart, "Cart needs a cap.");
		note(project, pricing, "Pricing is shared.");
		assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM solution_elements_annotations"
				+ " WHERE solution_element_impl_id IN (?, ?)", Integer.class, cart.getId(), pricing.getId()));

		DeleteSolutionElementCommand delete = getProjectCommandFactory().newDeleteSolutionElementCommand();
		delete.setEditedBy(admin);
		delete.setSolutionElement(shop);
		getCommandHandler().execute(delete);

		assertEquals(List.of(kept.getId()), jdbcTemplate.queryForList(
				"SELECT id FROM solution_elements WHERE projectordomain_id = ?", Long.class,
				project.getId()));
		assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM solution_elements_annotations"
				+ " WHERE solution_element_impl_id IN (?, ?)", Integer.class, cart.getId(), pricing.getId()));
	}

	@Test
	void deletingTheProjectDeletesItsElements() throws Exception {
		Project project = createProject("se-delete-project");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER, shop);
		SolutionElement cart = create(project, "Cart", SolutionElementKind.COMPONENT, api);
		create(project, "Pricing", SolutionElementKind.MODULE, cart);
		note(project, api, "API note.");

		Project current = getProjectRepository().findProjectByName(project.getName());
		DeleteProjectCommand delete = getProjectCommandFactory().newDeleteProjectCommand();
		delete.setEditedBy(admin);
		delete.setProject(current);
		delete.setExpectedVersion(current.getVersion());
		getCommandHandler().execute(delete);

		assertEquals(0, jdbcTemplate.queryForObject(
				"SELECT COUNT(*) FROM solution_elements WHERE projectordomain_id = ?", Integer.class,
				project.getId()));
	}

	@Test
	void theElementIsADomainNeutralEntityOfItsProject() throws Exception {
		Project project = createProject("se-describe");
		SolutionElement shop = create(project, "Shop", SolutionElementKind.SYSTEM, null);
		assertEquals("System: Shop", shop.getDescription());
		assertEquals(SolutionElement.class, shop.getProjectOrDomainEntityInterface());
		assertFalse(shop.isExternal());
	}

	/**
	 * #653: a term kept one of two linked items that have the same type and name, so the other was
	 * missing from Used in, Replace skipped it, and deleting the term failed on the link it still had.
	 */
	@Test
	void aTermKeepsItemsOfOneNameInDifferentPlaces() throws Exception {
		Project project = createProject("se-same-name");
		SolutionElement backup = create(project, "Backup", SolutionElementKind.SYSTEM, null);
		List<ProjectOrDomainEntity> linked = new ArrayList<>();
		for (String name : List.of("Shop", "Back Office")) {
			SolutionElement api = create(project, "API", SolutionElementKind.CONTAINER,
					create(project, name, SolutionElementKind.SYSTEM, null));
			EditModelRelationshipCommand relate = getProjectCommandFactory().newEditModelRelationshipCommand();
			relate.setEditedBy(admin);
			relate.setProjectOrDomain(reload(project));
			relate.setFrom(api);
			relate.setTo(backup);
			relate.setText("Copies its data to.");
			linked.add(api);
			linked.add(getCommandHandler().execute(relate).getModelRelationship());
		}
		GlossaryTerm term = term(project, null, "Web service");
		GlossaryTerm synonym = term(project, term, "API");
		for (ProjectOrDomainEntity item : linked) {
			link(synonym, item);
		}
		List<Long> ids = linked.stream().map(ProjectOrDomainEntity::getId).sorted().toList();
		assertEquals(4, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM terms_referers WHERE term_id = ?",
				Integer.class, synonym.getId()));
		assertEquals(ids, inTransaction(() -> getProjectRepository()
				.findById(GlossaryTerm.class, synonym.getId()).getReferers().stream()
				.map(ProjectOrDomainEntity::getId).sorted().toList()));

		ReplaceTermTextCommand replace = getProjectCommandFactory().newReplaceTermTextCommand();
		replace.setEditedBy(admin);
		replace.setProject(reload(project));
		replace.setGlossaryTerm(term);
		replace.setSynonym(synonym);
		replace.setTargets(linked.stream().map(item -> new ReplaceTermTextCommand.Target(
				item instanceof SolutionElement ? "SolutionElement" : "ModelRelationship", item.getId())).toList());
		assertEquals(linked.stream().filter(SolutionElement.class::isInstance).map(ProjectOrDomainEntity::getId)
				.sorted().toList(), getCommandHandler().execute(replace).getApplied().stream()
						.map(ReplaceTermTextCommand.Outcome::entityId).sorted().toList(),
				"both elements; a relationship is named by its ends and isn't replaced (#633)");
		assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM solution_elements WHERE"
				+ " projectordomain_id = ? AND name = 'Web service'", Integer.class, project.getId()));

		DeleteGlossaryTermCommand delete = getProjectCommandFactory().newDeleteGlossaryTermCommand();
		delete.setEditedBy(admin);
		delete.setGlossaryTerm(getProjectRepository().findById(GlossaryTerm.class, synonym.getId()));
		getCommandHandler().execute(delete);
		assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM solution_elements_glossary_terms"
				+ " WHERE glossary_terms_id = ?", Integer.class, synonym.getId()));
	}

	/**
	 * #653: linking a term to a part of a system failed when the system and a relationship with it were
	 * linked already. The system is then loaded as a proxy, and the merge that followed replaced its row
	 * with a new one, which Hibernate can't do in this set (#386).
	 */
	@Test
	void aTermLinkedToASystemCanAlsoBeLinkedToItsParts() throws Exception {
		Project project = createProject("se-system-and-part");
		SolutionElement shop = create(project, "Fare Shop", SolutionElementKind.SYSTEM, null);
		EditModelRelationshipCommand relate = getProjectCommandFactory().newEditModelRelationshipCommand();
		relate.setEditedBy(admin);
		relate.setProjectOrDomain(reload(project));
		relate.setFrom(create(project, "Bank", SolutionElementKind.SYSTEM, null));
		relate.setTo(shop);
		relate.setText("Checks the fare with.");
		GlossaryTerm term = term(project, null, "fare");
		// the relationship first: loading it is what makes its end a proxy
		List<ProjectOrDomainEntity> items = List.of(
				getCommandHandler().execute(relate).getModelRelationship(), shop,
				create(project, "Fare Site", SolutionElementKind.CONTAINER, shop));
		for (ProjectOrDomainEntity item : items) {
			link(term, item);
		}
		assertEquals(items.stream().map(ProjectOrDomainEntity::getId).sorted().toList(),
				inTransaction(() -> getProjectRepository().findById(GlossaryTerm.class, term.getId())
						.getReferers().stream().map(ProjectOrDomainEntity::getId).sorted().toList()));
	}

	// ---- helpers ----------------------------------------------------------------------------

	private void link(GlossaryTerm term, ProjectOrDomainEntity item) throws Exception {
		AddGlossaryTermRefererCommand command = getProjectCommandFactory().newAddGlossaryTermRefererCommand();
		command.setEditedBy(admin);
		command.setGlossaryTerm(getProjectRepository().findById(GlossaryTerm.class, term.getId()));
		command.setReferer(getProjectRepository().get(item));
		getCommandHandler().execute(command);
	}

	private GlossaryTerm term(Project project, GlossaryTerm canonical, String name) throws Exception {
		EditGlossaryTermCommand command = getProjectCommandFactory().newEditGlossaryTermCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(reload(project));
		command.setName(name);
		command.setText(name + ".");
		command.setCanonicalTerm(canonical);
		return getCommandHandler().execute(command).getGlossaryTerm();
	}

	private SolutionElement create(Project project, String name, SolutionElementKind kind,
			SolutionElement parent) throws Exception {
		return create(project, name, kind, parent, null, null);
	}

	private SolutionElement create(Project project, String name, SolutionElementKind kind,
			SolutionElement parent, String technology, Boolean external) throws Exception {
		EditSolutionElementCommand command = getProjectCommandFactory().newEditSolutionElementCommand();
		command.setEditedBy(admin);
		command.setProjectOrDomain(project);
		command.setName(name);
		command.setText("The " + name + ".");
		command.setKind(kind);
		command.setParent(parent);
		command.setTechnology(technology);
		command.setExternal(external);
		return getCommandHandler().execute(command).getSolutionElement();
	}

	private EditSolutionElementCommand editCommand(SolutionElement element) {
		EditSolutionElementCommand command = getProjectCommandFactory().newEditSolutionElementCommand();
		command.setEditedBy(admin);
		command.setSolutionElement(element);
		return command;
	}

	private void move(SolutionElement element, SolutionElement parent) throws Exception {
		MoveSolutionElementCommand command = getProjectCommandFactory().newMoveSolutionElementCommand();
		command.setEditedBy(admin);
		command.setSolutionElement(element);
		command.setParent(parent);
		getCommandHandler().execute(command);
	}

	private void note(Project project, SolutionElement element, String text) throws Exception {
		EditNoteCommand command = getAnnotationCommandFactory().newEditNoteCommand();
		command.setEditedBy(admin);
		command.setGroupingObject(getProjectRepository().findProjectByName(project.getName()));
		command.setAnnotatable(getProjectRepository().get(element));
		command.setText(text);
		getCommandHandler().execute(command);
	}

	private Long parentId(SolutionElement element) {
		return jdbcTemplate.queryForObject("SELECT parent_id FROM solution_elements WHERE id = ?",
				Long.class, element.getId());
	}

	private Project reload(Project project) {
		return getProjectRepository().findProjectByName(project.getName());
	}

	private <T> T inTransaction(java.util.function.Supplier<T> work) {
		return new TransactionTemplate(transactionManager).execute(status -> work.get());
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
		command.setOrganizationName("SolutionElementsOrg-" + ts);
		return getCommandHandler().execute(command).getProject();
	}
}
