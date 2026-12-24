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

import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

import com.rreganjr.requel.service.api.dto.BaselineDiffDto.EntityChangeDto;
import com.rreganjr.requel.service.api.dto.BaselineDiffDto.IssueChangeDto;

/** #500: comparing two exports, on small hand-written fixtures. */
class BaselineDiffTest {

	private static final String HEAD = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
			+ "<project xmlns=\"http://www.rreganjr.com/requel\" id=\"POD_1\"><name>P</name>";

	private static byte[] xml(String body) {
		return (HEAD + body + "</project>").getBytes(StandardCharsets.UTF_8);
	}

	private static BaselineDiff.Result compare(String before, String after) {
		return BaselineDiff.compare(xml(before), xml(after));
	}

	@Test
	void anUnchangedProjectHasNoChanges() {
		String body = "<goals><goal id=\"GOL_1\"><annotations><annotationRef>ANN_1</annotationRef>"
				+ "</annotations><text>Keep  it</text><name>G</name></goal></goals>"
				+ "<annotations><issue id=\"ANN_1\" mustBeResolved=\"true\" dateResolved=\"\">"
				+ "<text>Why?</text></issue></annotations>";
		BaselineDiff.Result result = compare(body, body.replace("Keep  it", "Keep it"));
		assertThat(result.entities()).isEmpty();
		assertThat(result.issues()).isEmpty();
	}

	@Test
	void addedRemovedAndChangedAreReportedByTypeThenId() {
		BaselineDiff.Result result = compare(
				"<goals><goal id=\"GOL_2\"><name>Two</name></goal>"
						+ "<goal id=\"GOL_3\"><name>Three</name></goal></goals>"
						+ "<actors><actor id=\"ACT_1\"><name>Clerk</name></actor></actors>",
				"<goals><goal id=\"GOL_3\" reviewStatus=\"Approved\"><name>Three</name></goal>"
						+ "<goal id=\"GOL_1\"><name>One</name></goal></goals>"
						+ "<actors><actor id=\"ACT_1\"><name>Senior Clerk</name></actor></actors>");
		assertThat(result.entities()).extracting(c -> c.change() + " " + c.type() + " " + c.id())
				.containsExactly("ADDED Goal 1", "REMOVED Goal 2", "CHANGED Goal 3",
						"CHANGED Actor 1");
		EntityChangeDto approved = result.entities().get(2);
		assertThat(approved.reviewStatusFrom()).isEqualTo("Draft");
		assertThat(approved.reviewStatusTo()).isEqualTo("Approved");
		assertThat(result.entities().get(3).nameDiff()).extracting(s -> s.op() + ":" + s.text())
				.containsExactly("ADDED:Senior", "EQUAL:Clerk");
	}

	/** #582: every level of the nested solution tree is an entity; a move changes its parent. */
	@Test
	void solutionElementsAreComparedAtEveryLevelAndAMoveIsAParentChange() {
		BaselineDiff.Result result = compare(
				"<solutionElements><solutionElement id=\"SEL_1\" kind=\"SYSTEM\"><name>Shop</name>"
						+ "<solutionElement id=\"SEL_2\" kind=\"CONTAINER\"><name>API</name>"
						+ "<solutionElement id=\"SEL_3\" kind=\"COMPONENT\"><name>Cart</name>"
						+ "</solutionElement></solutionElement>"
						+ "<solutionElement id=\"SEL_4\" kind=\"CONTAINER\"><name>Web</name>"
						+ "</solutionElement></solutionElement></solutionElements>",
				"<solutionElements><solutionElement id=\"SEL_1\" kind=\"SYSTEM\"><name>Shop</name>"
						+ "<solutionElement id=\"SEL_2\" kind=\"CONTAINER\"><name>API</name>"
						+ "</solutionElement>"
						+ "<solutionElement id=\"SEL_4\" kind=\"CONTAINER\"><name>Web</name>"
						+ "<solutionElement id=\"SEL_3\" kind=\"COMPONENT\"><name>Cart</name>"
						+ "</solutionElement></solutionElement>"
						+ "<solutionElement id=\"SEL_5\" kind=\"CONTAINER\"><name>Worker</name>"
						+ "</solutionElement></solutionElement></solutionElements>");
		assertThat(result.entities()).extracting(c -> c.change() + " " + c.type() + " " + c.id())
				.containsExactly("CHANGED SolutionElement 3", "ADDED SolutionElement 5");
		EntityChangeDto moved = result.entities().get(0);
		assertThat(moved.linksAdded()).extracting(r -> r.entityType() + " " + r.name())
				.containsExactly("SolutionElement Web");
		assertThat(moved.linksRemoved()).extracting(r -> r.entityType() + " " + r.name())
				.containsExactly("SolutionElement API");
	}

	/** #583: a relationship is named by its ends; its use cases are links. */
	@Test
	void relationshipsAreNamedByTheirEndsAndTheirUseCasesAreLinks() {
		String ends = "<actors><actor id=\"ACT_1\"><name>Customer</name></actor></actors>"
				+ "<usecases><usecase id=\"UC_5\"><name>Browse</name></usecase>"
				+ "<usecase id=\"UC_6\"><name>Buy</name></usecase></usecases>"
				+ "<solutionElements><solutionElement id=\"SEL_2\" kind=\"SYSTEM\"><name>Shop</name>"
				+ "</solutionElement></solutionElements>";
		BaselineDiff.Result result = compare(
				ends + "<relationships><relationship id=\"REL_3\" from=\"ACT_1\" to=\"SEL_2\">"
						+ "<useCases><useCaseRef>UC_5</useCaseRef></useCases></relationship></relationships>",
				ends + "<relationships><relationship id=\"REL_3\" from=\"ACT_1\" to=\"SEL_2\">"
						+ "<useCases><useCaseRef>UC_6</useCaseRef></useCases></relationship>"
						+ "<relationship id=\"REL_4\" from=\"SEL_2\" to=\"ACT_1\"/></relationships>");
		assertThat(result.entities()).extracting(c -> c.change() + " " + c.type() + " " + c.name())
				.containsExactly("CHANGED ModelRelationship Customer \u2192 Shop",
						"ADDED ModelRelationship Shop \u2192 Customer");
		EntityChangeDto changed = result.entities().get(0);
		assertThat(changed.linksAdded()).extracting(r -> r.name()).containsExactly("Buy");
		assertThat(changed.linksRemoved()).extracting(r -> r.name()).containsExactly("Browse");
	}

	@Test
	void linksAndGoalRelationsAddedAndRemoved() {
		BaselineDiff.Result result = compare(
				"<goals><goal id=\"GOL_1\"><name>A</name></goal><goal id=\"GOL_2\"><name>B</name>"
						+ "<goalRelations><goalRelation id=\"GR_1\" relationType=\"Supports\""
						+ " toGoal=\"GOL_1\"/></goalRelations></goal></goals>"
						+ "<usecases><usecase id=\"UC_1\"><name>U</name><primaryActorRef>ACT_1"
						+ "</primaryActorRef><goals><goalRef>GOL_1</goalRef></goals></usecase></usecases>"
						+ "<actors><actor id=\"ACT_1\"><name>Clerk</name></actor></actors>",
				"<goals><goal id=\"GOL_1\"><name>A</name></goal><goal id=\"GOL_2\"><name>B</name>"
						+ "</goal></goals>"
						+ "<usecases><usecase id=\"UC_1\"><name>U</name><primaryActorRef>ACT_1"
						+ "</primaryActorRef><goals><goalRef>GOL_2</goalRef></goals></usecase></usecases>"
						+ "<actors><actor id=\"ACT_1\"><name>Clerk</name></actor></actors>");
		EntityChangeDto goal = result.entities().get(0);
		assertThat(goal.id()).isEqualTo(2L);
		assertThat(goal.linksRemoved()).extracting(r -> r.entityType() + " " + r.id() + " " + r.name())
				.containsExactly("GoalRelation 1 Supports A");
		EntityChangeDto useCase = result.entities().get(1);
		assertThat(useCase.linksAdded()).extracting(r -> r.entityType() + " " + r.name())
				.containsExactly("Goal B");
		assertThat(useCase.linksRemoved()).extracting(r -> r.entityType() + " " + r.name())
				.containsExactly("Goal A");
	}

	@Test
	void issuesOpenedResolvedReopenedAndRemoved() {
		String entity = "<goals><goal id=\"GOL_1\"><annotations><annotationRef>ANN_1</annotationRef>"
				+ "<annotationRef>ANN_2</annotationRef><annotationRef>ANN_3</annotationRef>"
				+ "<annotationRef>ANN_4</annotationRef><annotationRef>ANN_5</annotationRef>"
				+ "</annotations><name>G</name></goal></goals>";
		BaselineDiff.Result result = compare(entity + "<annotations>"
				+ "<issue id=\"ANN_1\" mustBeResolved=\"true\" dateResolved=\"\"><text>a</text></issue>"
				+ "<issue id=\"ANN_2\" mustBeResolved=\"true\" dateResolved=\"2026-01-01T00:00:00\"><text>b</text></issue>"
				+ "<issue id=\"ANN_3\" mustBeResolved=\"false\" dateResolved=\"\"><text>c</text></issue>"
				+ "<note id=\"ANN_5\"><text>note</text></note>"
				+ "</annotations>",
				entity + "<annotations>"
						+ "<issue id=\"ANN_1\" mustBeResolved=\"true\" dateResolved=\"2026-02-01T00:00:00\"><text>a</text></issue>"
						+ "<issue id=\"ANN_2\" mustBeResolved=\"true\" dateResolved=\"\"><text>b</text></issue>"
						+ "<lexicalIssue id=\"ANN_4\" mustBeResolved=\"false\" dateResolved=\"\"><text>d</text></lexicalIssue>"
						+ "</annotations>");
		assertThat(result.issues()).extracting(i -> i.id() + " " + i.change())
				.containsExactly("1 RESOLVED", "2 REOPENED", "3 REMOVED", "4 OPENED");
		IssueChangeDto resolved = result.issues().get(0);
		assertThat(resolved.text()).isEqualTo("a");
		assertThat(resolved.on()).extracting(r -> r.entityType() + " " + r.id())
				.containsExactly("Goal 1");
		assertThat(result.entities()).isEmpty();
	}

	@Test
	void stepsAndStakeholdersHaveNoReviewStatus() {
		BaselineDiff.Result result = compare(
				"<scenarios><step id=\"SCN_2\"><name>Pay</name></step></scenarios>"
						+ "<stakeholders><user-stakeholder id=\"STK_1\"><user><username>ron</username>"
						+ "</user></user-stakeholder></stakeholders>",
				"<scenarios><step id=\"SCN_2\"><name>Pay by card</name></step></scenarios>"
						+ "<stakeholders><user-stakeholder id=\"STK_1\"><user><username>ron</username>"
						+ "</user><goals><goalRef>GOL_9</goalRef></goals></user-stakeholder></stakeholders>");
		assertThat(result.entities()).extracting(c -> c.type() + " " + c.name() + " " + c.reviewStatusTo())
				.containsExactly("Step Pay by card null", "Stakeholder ron null");
		assertThat(result.entities().get(1).linksAdded()).extracting(r -> r.entityType() + " " + r.id())
				.containsExactly("Goal 9");
	}

	/** #610: a restore over the project gives everything a new id; the keys stay. */
	@Test
	void entitiesAndTheirIssuesAreMatchedByKeyWhenTheirIdsChanged() {
		String before = "<goals><goal id=\"GOL_1\" key=\"GO-AAAAAA\"><annotations>"
				+ "<annotationRef>ANN_1</annotationRef><annotationRef>ANN_2</annotationRef></annotations>"
				+ "<goalRelations><goalRelation relationType=\"Supports\" toGoal=\"GOL_2\"/>"
				+ "</goalRelations><name>One</name></goal>"
				+ "<goal id=\"GOL_2\" key=\"GO-BBBBBB\"><name>Two</name></goal>"
				+ "<goal id=\"GOL_3\" key=\"GO-CCCCCC\"><name>Three</name></goal></goals>"
				+ "<annotations><issue id=\"ANN_1\" mustBeResolved=\"true\" dateResolved=\"\">"
				+ "<text>Why?</text></issue><issue id=\"ANN_2\" mustBeResolved=\"true\""
				+ " dateResolved=\"\"><text>When?</text></issue></annotations>";
		String same = before.replace("GOL_1", "GOL_11").replace("GOL_2", "GOL_12")
				.replace("GOL_3", "GOL_13").replace("ANN_1", "ANN_31").replace("ANN_2", "ANN_32");
		assertThat(compare(before, same).entities()).isEmpty();
		assertThat(compare(before, same).issues()).isEmpty();

		String changed = same.replace("<name>Two</name>", "<name>Second</name>")
				.replace("<goal id=\"GOL_13\" key=\"GO-CCCCCC\"><name>Three</name></goal>", "")
				.replace("id=\"ANN_32\" mustBeResolved=\"true\" dateResolved=\"\"",
						"id=\"ANN_32\" mustBeResolved=\"true\" dateResolved=\"today\"")
				.replace("toGoal=\"GOL_12\"", "toGoal=\"GOL_11\"");
		BaselineDiff.Result result = compare(before, changed);
		assertThat(result.entities()).extracting(c -> c.change() + " " + c.type() + " " + c.id())
				.containsExactly("REMOVED Goal 3", "CHANGED Goal 11", "CHANGED Goal 12");
		assertThat(result.entities().get(1).linksRemoved()).extracting(r -> r.name() + " " + r.id())
				.containsExactly("Supports Two 12");
		assertThat(result.issues()).extracting(i -> i.change() + " " + i.id() + " on "
				+ i.on().get(0).name()).containsExactly("RESOLVED 32 on One");
	}

	/** #610: issues have no key: the same words on the same items, else on one of them. */
	@Test
	void issuesWithNewIdsAreMatchedByTheirWordsAndWhatTheyAreOn() {
		String goals = "<goals><goal id=\"GOL_1\"><annotations>%s</annotations><name>One</name></goal>"
				+ "<goal id=\"GOL_2\"><annotations>%s</annotations><name>Two</name></goal></goals>"
				+ "<annotations>%s</annotations>";
		String ref = "<annotationRef>%s</annotationRef>";
		String issue = "<issue id=\"%s\" mustBeResolved=\"true\" dateResolved=\"\"><text>Why?</text></issue>";
		String before = goals.formatted(ref.formatted("ANN_1"), ref.formatted("ANN_2"),
				issue.formatted("ANN_1") + issue.formatted("ANN_2"));
		String after = goals.formatted(ref.formatted("ANN_8"), ref.formatted("ANN_9")
				+ ref.formatted("ANN_8"), issue.formatted("ANN_8") + issue.formatted("ANN_9"));
		assertThat(compare(before, after).issues()).isEmpty();
		String elsewhere = goals.formatted("", ref.formatted("ANN_9"), issue.formatted("ANN_9"));
		assertThat(compare(before, elsewhere).issues()).extracting(i -> i.change() + " " + i.id())
				.containsExactly("REMOVED 1");
	}
}
