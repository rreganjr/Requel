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
package com.rreganjr.requel.service.docimport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.project.Actor;
import com.rreganjr.requel.project.ActorRole;
import com.rreganjr.requel.project.GlossaryTerm;
import com.rreganjr.requel.project.Goal;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.Project;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.SolutionElementKind;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.UseCase;

/** #587: the requirements a model proposal reads, each with the key a candidate cites. */
class RequirementsDigestTest {

	@Test
	void listsEachRequirementWithItsKeyAndTheModelSoFar() {
		Project project = project("Shop", "Sells tools.");
		Actor clerk = actor("Clerk", "AC-CLERK1", "Rings up\n  sales.");
		Actor buyer = actor("Buyer", "AC-BUYER1", null);
		Actor manager = actor("Manager", null, "");
		Goal fast = goal(1L, "Fast checkout", "GO-FAST01", "Under a minute.");
		Goal secure = goal(2L, "Card data stays in the EU", "GO-EU0001", "GDPR.");
		UseCase checkOut = mock(UseCase.class);
		when(checkOut.getName()).thenReturn("Check out");
		when(checkOut.getEntityKey()).thenReturn("UC-CHECK1");
		when(checkOut.getPrimaryActor()).thenReturn(clerk);
		doReturn(Set.of(clerk, buyer)).when(checkOut).getActors();
		doReturn(Set.of(fast)).when(checkOut).getGoals();
		when(checkOut.getText()).thenReturn("A clerk rings up a sale.");
		Scenario scenario = mock(Scenario.class);
		doReturn(List.of(step("scans the tools", ActorRole.PRIMARY_ACTOR),
				step("totals the sale", ActorRole.SYSTEM), step("pays", null))).when(scenario).getSteps();
		when(checkOut.getScenario()).thenReturn(scenario);
		UseCase refund = mock(UseCase.class);
		when(refund.getName()).thenReturn("Refund");
		doReturn(Set.of()).when(refund).getActors();
		doReturn(Set.of()).when(refund).getGoals();
		GlossaryTerm till = term("Till", "GT-TILL01", "The cash register.", null);
		GlossaryTerm register = term("Register", null, null, till);
		SolutionElement system = element("Shop", "SE-SHOP01", SolutionElementKind.SYSTEM, null, false,
				"What we build.");
		SolutionElement web = element("Web app", "SE-WEB001", SolutionElementKind.CONTAINER, "Angular",
				false, null);
		when(web.getParent()).thenReturn(system);
		doReturn(Set.of(web)).when(system).getChildren();
		SolutionElement bank = element("Bank", null, SolutionElementKind.SYSTEM, null, true, null);
		ModelRelationship uses = mock(ModelRelationship.class);
		when(uses.getName()).thenReturn("Clerk → Web app");
		when(uses.getEntityKey()).thenReturn("MR-USES01");
		when(uses.getText()).thenReturn("Rings up");
		when(uses.getTechnology()).thenReturn("HTTPS");
		ModelRelationship pays = mock(ModelRelationship.class);
		when(pays.getName()).thenReturn("Web app → Bank");
		doReturn(Set.of(clerk, buyer, manager)).when(project).getActors();
		doReturn(Set.of(checkOut, refund)).when(project).getUseCases();
		doReturn(Set.of(fast, secure)).when(project).getGoals();
		doReturn(new TreeSet<>(java.util.Comparator.comparing(GlossaryTerm::getName)) {{
			add(till);
			add(register);
		}}).when(project).getGlossaryTerms();
		doReturn(Set.of(system, web, bank)).when(project).getSolutionElements();
		doReturn(Set.of(uses, pays)).when(project).getModelRelationships();

		String digest = RequirementsDigest.render(project, Set.of(2L));

		assertThat(digest).isEqualTo("""
				# Requirements of Shop

				Sells tools.

				## Actors

				- [AC-BUYER1] Buyer
				- [AC-CLERK1] Clerk: Rings up sales.
				- Manager

				## Use cases

				### [UC-CHECK1] Check out

				Primary actor: Clerk
				Other actors: Buyer
				Goals: [GO-FAST01] Fast checkout

				A clerk rings up a sale.

				Steps:
				1. Clerk scans the tools
				2. The system totals the sale
				3. pays

				### Refund

				Primary actor: none

				## Constraints

				- [GO-EU0001] Card data stays in the EU: GDPR.

				## Glossary

				- [GT-TILL01] Till: The cash register.

				## Solution model so far

				- SYSTEM Bank (external)
				- [SE-SHOP01] SYSTEM Shop: What we build.
				  - [SE-WEB001] CONTAINER Web app [Angular]
				- [MR-USES01] Clerk → Web app: Rings up [HTTPS]
				- Web app → Bank
				""");
	}

	/** #611: marked, so a proposal relates to the actor instead of proposing the system again. */
	@Test
	void marksAnActorThatIsASystem() {
		Project project = mock(Project.class);
		Actor payments = actor("Payment Provider", "AC-PAYPR1", "Takes the payments.");
		when(payments.getKind()).thenReturn(com.rreganjr.requel.project.ActorKind.SYSTEM);
		doReturn(Set.of(payments)).when(project).getActors();
		assertThat(RequirementsDigest.render(project, Set.of()))
				.contains("Payment Provider (system): Takes the payments.");
	}

	@Test
	void saysNoneWhereThereIsNothing() {
		Project project = project("Empty", null);
		doReturn(Set.of()).when(project).getActors();
		doReturn(Set.of()).when(project).getUseCases();
		doReturn(Set.of()).when(project).getGoals();
		doReturn(new TreeSet<GlossaryTerm>()).when(project).getGlossaryTerms();
		doReturn(Set.of()).when(project).getSolutionElements();
		doReturn(Set.of()).when(project).getModelRelationships();

		assertThat(RequirementsDigest.render(project, Set.of())).isEqualTo("""
				# Requirements of Empty

				## Actors

				None.

				## Use cases

				## Constraints

				None.

				## Glossary

				None.

				## Solution model so far

				None yet.
				""");
		assertThat(RequirementsDigest.key("not keyed")).isEmpty();
	}

	private static Project project(String name, String text) {
		Project project = mock(Project.class);
		when(project.getName()).thenReturn(name);
		when(project.getText()).thenReturn(text);
		return project;
	}

	private static Actor actor(String name, String key, String text) {
		Actor actor = mock(Actor.class);
		when(actor.getName()).thenReturn(name);
		when(actor.getEntityKey()).thenReturn(key);
		when(actor.getText()).thenReturn(text);
		return actor;
	}

	private static Goal goal(Long id, String name, String key, String text) {
		Goal goal = mock(Goal.class);
		when(goal.getId()).thenReturn(id);
		when(goal.getName()).thenReturn(name);
		when(goal.getEntityKey()).thenReturn(key);
		when(goal.getText()).thenReturn(text);
		return goal;
	}

	private static Step step(String name, ActorRole role) {
		Step step = mock(Step.class);
		when(step.getName()).thenReturn(name);
		when(step.getActorRole()).thenReturn(role);
		return step;
	}

	private static GlossaryTerm term(String name, String key, String text, GlossaryTerm canonical) {
		GlossaryTerm term = mock(GlossaryTerm.class);
		when(term.getName()).thenReturn(name);
		when(term.getEntityKey()).thenReturn(key);
		when(term.getText()).thenReturn(text);
		when(term.getCanonicalTerm()).thenReturn(canonical);
		return term;
	}

	private static SolutionElement element(String name, String key, SolutionElementKind kind,
			String technology, boolean external, String text) {
		SolutionElement element = mock(SolutionElement.class);
		when(element.getName()).thenReturn(name);
		when(element.getEntityKey()).thenReturn(key);
		when(element.getKind()).thenReturn(kind);
		when(element.getTechnology()).thenReturn(technology);
		when(element.isExternal()).thenReturn(external);
		when(element.getText()).thenReturn(text);
		doReturn(Set.of()).when(element).getChildren();
		return element;
	}
}
