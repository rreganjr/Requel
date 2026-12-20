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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.impl.ProjectImpl;
import com.rreganjr.requel.project.impl.SolutionElementImpl;

/** Issue #582: the level rules of solution elements and reading them as a tree. */
class SolutionElementRulesTest {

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

	@Test
	void eachKindSitsOnlyWhereItsLevelAllows() {
		SolutionElementImpl shop = element("Shop", SolutionElementKind.SYSTEM, null);
		SolutionElementImpl api = element("API", SolutionElementKind.CONTAINER, shop);
		SolutionElementImpl cart = element("Cart", SolutionElementKind.COMPONENT, api);
		SolutionElementImpl pricing = element("Pricing", SolutionElementKind.MODULE, cart);

		assertThat(SolutionElementKind.SYSTEM.placementProblem("Billing", null)).isNull();
		assertThat(SolutionElementKind.SYSTEM.placementProblem("Billing", shop))
				.isEqualTo("A SYSTEM has no parent; Billing can't sit in Shop.");
		assertThat(SolutionElementKind.CONTAINER.placementProblem("Web", shop)).isNull();
		assertThat(SolutionElementKind.CONTAINER.placementProblem("Web", null))
				.isEqualTo("A CONTAINER must sit in a SYSTEM; Web has no parent.");
		assertThat(SolutionElementKind.COMPONENT.placementProblem("Basket", api)).isNull();
		assertThat(SolutionElementKind.COMPONENT.placementProblem("Basket", shop))
				.isEqualTo("A COMPONENT must sit in a CONTAINER; Shop is a SYSTEM.");
		assertThat(SolutionElementKind.MODULE.placementProblem("Rules", cart)).isNull();
		assertThat(SolutionElementKind.MODULE.placementProblem("Rules", pricing)).isNull();
		assertThat(SolutionElementKind.MODULE.placementProblem("Rules", api))
				.isEqualTo("A MODULE must sit in a COMPONENT or a MODULE; API is a CONTAINER.");
		assertThat(SolutionElementKind.MODULE.placementProblem("Rules", null))
				.isEqualTo("A MODULE must sit in a COMPONENT or a MODULE; Rules has no parent.");
	}

	@Test
	void onlyASystemCanBeExternal() {
		assertThat(SolutionElementKind.SYSTEM.externalProblem("Stripe", true)).isNull();
		assertThat(SolutionElementKind.CONTAINER.externalProblem("Web", false)).isNull();
		assertThat(SolutionElementKind.CONTAINER.externalProblem("Web", true))
				.isEqualTo("Only a SYSTEM can be external; Web is a CONTAINER.");
	}

	@Test
	void aKindIsReadInAnyCaseAndAnUnknownOneIsRefused() {
		assertThat(SolutionElementKind.parse(" container ")).isEqualTo(SolutionElementKind.CONTAINER);
		assertThatThrownBy(() -> SolutionElementKind.parse("widget"))
				.isInstanceOf(IllegalArgumentException.class).hasMessageContaining("widget");
		assertThatThrownBy(() -> SolutionElementKind.parse(" "))
				.hasMessageContaining("a kind is required");
	}

	@Test
	void theTreeIsReadSystemsFirstThenEachSubtreeDepthFirstByName() {
		SolutionElementImpl shop = element("shop", SolutionElementKind.SYSTEM, null);
		SolutionElementImpl billing = element("Billing", SolutionElementKind.SYSTEM, null);
		SolutionElementImpl web = element("Web", SolutionElementKind.CONTAINER, shop);
		SolutionElementImpl api = element("API", SolutionElementKind.CONTAINER, shop);
		SolutionElementImpl cart = element("Cart", SolutionElementKind.COMPONENT, api);
		SolutionElementImpl rules = element("Rules", SolutionElementKind.MODULE, cart);

		List<SolutionElement> ordered = SolutionElements.inTreeOrder(
				List.of(rules, web, cart, shop, api, billing));
		assertThat(ordered).extracting(SolutionElement::getName)
				.containsExactly("Billing", "shop", "API", "Cart", "Rules", "Web");
		assertThat(ordered).extracting(SolutionElements::depthOf)
				.containsExactly(0, 0, 1, 2, 3, 1);

		// an element whose parent isn't among them starts its own subtree
		assertThat(SolutionElements.inTreeOrder(List.of(rules, cart)))
				.extracting(SolutionElement::getName).containsExactly("Cart", "Rules");
		assertThat(cart.getDescription()).isEqualTo("Component: Cart");
		assertThat(cart.compareTo(api)).isGreaterThan(0);
	}
}
