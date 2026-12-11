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
package com.rreganjr.requel.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.impl.ActorImpl;
import com.rreganjr.requel.project.impl.ModelRelationshipImpl;
import com.rreganjr.requel.project.impl.ProjectImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;

/** Issue #583: the end rules of relationships, the duplicate check and the derived name. */
class ModelRelationshipEndsTest {

	private final Project project = mock(ProjectImpl.class);
	private final User user = mock(User.class);
	private long nextId = 1;

	private SolutionElementImpl element(String name, SolutionElementKind kind, SolutionElementImpl parent) {
		SolutionElementImpl element = new SolutionElementImpl(project, user, name, "", kind, parent) {
			private final Long id = nextId++;

			@Override
			public Long getId() {
				return id;
			}
		};
		if (parent != null) {
			parent.getChildren().add(element);
		}
		return element;
	}

	private ActorImpl actor(String name) {
		ActorImpl actor = new ActorImpl(project, user, name, "") {
			private final Long id = nextId++;

			@Override
			public Long getId() {
				return id;
			}
		};
		return actor;
	}

	private ModelRelationshipImpl relationship(ProjectOrDomainEntity from, ProjectOrDomainEntity to) {
		return new ModelRelationshipImpl(project, user, from, to, "") {
			private final Long id = nextId++;

			@Override
			public Long getId() {
				return id;
			}

			@Override
			public String getEntityKey() {
				return "RL-7Q2K9M";
			}
		};
	}

	@Test
	void actorsAndElementsJoinExceptTwoActorsAnElementAndItselfOrItsOwnLine() {
		ActorImpl customer = actor("Customer");
		ActorImpl clerk = actor("Clerk");
		SolutionElementImpl shop = element("Shop", SolutionElementKind.SYSTEM, null);
		SolutionElementImpl web = element("Web App", SolutionElementKind.CONTAINER, shop);
		SolutionElementImpl cart = element("Cart", SolutionElementKind.COMPONENT, web);
		SolutionElementImpl billing = element("Billing", SolutionElementKind.SYSTEM, null);

		assertThat(ModelRelationshipEnds.endsProblem(customer, web)).isNull();
		assertThat(ModelRelationshipEnds.endsProblem(web, customer)).isNull();
		assertThat(ModelRelationshipEnds.endsProblem(cart, billing)).isNull();
		assertThat(ModelRelationshipEnds.endsProblem(customer, clerk))
				.isEqualTo("A relationship can't join two actors; Customer and Clerk are both actors.");
		assertThat(ModelRelationshipEnds.endsProblem(web, web))
				.isEqualTo("A relationship can't join Web App to itself.");
		assertThat(ModelRelationshipEnds.endsProblem(shop, cart))
				.isEqualTo("Cart is inside Shop, so they can't be related.");
		assertThat(ModelRelationshipEnds.endsProblem(cart, shop))
				.isEqualTo("Cart is inside Shop, so they can't be related.");
		GlossaryTerm term = mock(GlossaryTerm.class);
		org.mockito.Mockito.when(term.getName()).thenReturn("Basket");
		assertThat(ModelRelationshipEnds.endsProblem(web, term))
				.isEqualTo("A relationship joins actors and solution elements; Basket is neither.");
		assertThat(ModelRelationshipEnds.typeOf(term)).isNull();
		assertThat(ModelRelationshipEnds.isAncestor(shop, cart)).isTrue();
		assertThat(ModelRelationshipEnds.isAncestor(cart, shop)).isFalse();
	}

	@Test
	void oneRelationshipPerDirection() {
		ActorImpl customer = actor("Customer");
		SolutionElementImpl shop = element("Shop", SolutionElementKind.SYSTEM, null);
		ModelRelationshipImpl uses = relationship(customer, shop);

		assertThat(uses.getName()).isEqualTo("Customer → Shop");
		assertThat(uses.getDescription()).isEqualTo("Relationship: Customer → Shop");
		assertThat(uses.getFromType()).isEqualTo("Actor");
		assertThat(uses.getToType()).isEqualTo("SolutionElement");
		assertThat(uses.getXmlFrom()).startsWith("ACT_");
		assertThat(uses.getXmlTo()).startsWith("SEL_");
		assertThat(ModelRelationshipEnds.duplicateProblem(customer, shop, List.of(uses), null))
				.isEqualTo("Customer → Shop already exists (RL-7Q2K9M); add the use case to it.");
		assertThat(ModelRelationshipEnds.duplicateProblem(customer, shop, List.of(uses), uses)).isNull();
		assertThat(ModelRelationshipEnds.duplicateProblem(shop, customer, List.of(uses), null)).isNull();
	}

	@Test
	void relationshipsSortByTheirEnds() {
		ActorImpl customer = actor("customer");
		SolutionElementImpl api = element("API", SolutionElementKind.SYSTEM, null);
		SolutionElementImpl web = element("Web", SolutionElementKind.SYSTEM, null);
		ModelRelationshipImpl customerToWeb = relationship(customer, web);
		ModelRelationshipImpl customerToApi = relationship(customer, api);
		ModelRelationshipImpl apiToWeb = relationship(api, web);
		assertThat(java.util.stream.Stream.of(customerToWeb, apiToWeb, customerToApi).sorted().toList())
				.containsExactly(apiToWeb, customerToApi, customerToWeb);
		assertThat(customerToWeb.getExportUseCases()).isEmpty();
	}
}
