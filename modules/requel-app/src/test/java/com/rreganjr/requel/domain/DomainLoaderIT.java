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
package com.rreganjr.requel.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import com.rreganjr.AbstractIntegrationTestCase;
import com.rreganjr.platform.identity.User;
import com.rreganjr.requel.project.DomainLoadResult;
import com.rreganjr.requel.project.DomainLoadResult.Outcome;
import com.rreganjr.requel.project.DomainLoader;
import com.rreganjr.requel.project.InvalidDomainFileException;
import com.rreganjr.requel.service.api.dto.DomainDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntitiesDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainEntityDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainOptionDto;
import com.rreganjr.requel.service.api.dto.DomainDto.DomainQuestionDto;
import com.rreganjr.requel.service.domain.DomainQueryService;

/**
 * Issue #514: the fixture domain loads at startup and reads back as written; the same version
 * again changes nothing; a newer version replaces the older and an older one is skipped; an
 * invalid file is refused with its problems and stores nothing.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public class DomainLoaderIT extends AbstractIntegrationTestCase {

	static final String FIXTURE = "domains/fixture-domain.xml";
	static final String FIXTURE_V2 = "xml/domains/fixture-domain-v2.xml";
	static final String MODEL_FIXTURE = "xml/domains/fixture-model.xml";
	static final String LINKS_FIXTURE = "xml/domains/fixture-links.xml";

	@Autowired
	private DomainLoader loader;

	@Autowired
	private DomainQueryService queries;

	@Autowired
	protected JdbcTemplate jdbcTemplate;

	@Test
	void theFixtureLoadsAtStartupAndReadsBackAsWritten() {
		DomainDto domain = queries.getDomain("fixture-domain");
		assertThat(domain.name()).isEqualTo("Fixture Domain");
		assertThat(domain.version()).isEqualTo(1);
		assertThat(domain.description()).isEqualTo("A small domain the domain tests load.");

		DomainEntitiesDto base = domain.base();
		assertThat(names(base.goals())).containsExactly("Pages load fast");
		assertThat(names(base.actors())).containsExactly("Visitor");
		assertThat(names(base.stories())).containsExactly("Visitor finds the contact page");
		assertThat(names(base.glossaryTerms())).containsExactly("Site Visitor");
		assertThat(base.useCases()).isEmpty();
		assertThat(base.scenarios()).isEmpty();

		assertThat(domain.questions()).hasSize(1);
		DomainQuestionDto hosting = domain.questions().get(0);
		assertThat(hosting.text()).isEqualTo("Is this self-hosted, or built on a site builder?");
		assertThat(hosting.severity()).isEqualTo("HIGH");
		assertThat(hosting.options()).extracting(DomainOptionDto::text)
				.containsExactly("Self-hosted", "A site builder");

		DomainOptionDto selfHosted = hosting.options().get(0);
		assertThat(names(selfHosted.adds().goals())).containsExactly("Keep the server patched");
		assertThat(names(selfHosted.adds().actors())).containsExactly("Server Administrator");
		assertThat(selfHosted.questions()).hasSize(1);
		DomainQuestionDto patching = selfHosted.questions().get(0);
		assertThat(patching.severity()).isEqualTo("MEDIUM");
		assertThat(patching.options()).extracting(DomainOptionDto::text)
				.containsExactly("Our team", "A managed host");

		DomainOptionDto siteBuilder = hosting.options().get(1);
		assertThat(siteBuilder.adds().goals()).singleElement().satisfies(goal -> {
			assertThat(goal.name()).isEqualTo("Live within the site builder plan");
			assertThat(goal.tags()).containsExactly("constraint");
		});
		assertThat(names(siteBuilder.adds().actors())).containsExactly("Site Editor");
		assertThat(names(siteBuilder.adds().useCases())).containsExactly("Publish a page");
		assertThat(siteBuilder.adds().scenarios()).singleElement().satisfies(scenario ->
				assertThat(scenario.steps()).containsExactly(
						"The editor opens the page in the site builder", "The editor publishes the page"));
		assertThat(siteBuilder.questions()).isEmpty();
	}

	@Test
	void theDomainsEntitiesHaveTheirOwnKeysAndAreDrafts() {
		List<String> keys = jdbcTemplate.queryForList("SELECT g.entity_key FROM goals g"
				+ " JOIN pods p ON p.id = g.projectordomain_id WHERE p.domain_key = 'fixture-domain'",
				String.class);
		assertThat(keys).hasSize(3).allMatch(key -> key != null && key.startsWith("GO-"));
	}

	@Test
	void loadingTheSameVersionAgainChangesNothing() throws Exception {
		Long podsVersion = podsVersion("fixture-domain");
		int questions = count("SELECT COUNT(*) FROM domain_questions q JOIN pods p"
				+ " ON p.id = q.domain_id WHERE p.domain_key = 'fixture-domain'");

		DomainLoadResult result = loader.load(read(FIXTURE), assistant());

		assertThat(result.outcome()).isEqualTo(Outcome.UNCHANGED);
		assertThat(result.previousVersion()).isEqualTo(1);
		assertThat(podsVersion("fixture-domain")).isEqualTo(podsVersion);
		assertThat(count("SELECT COUNT(*) FROM domain_questions q JOIN pods p"
				+ " ON p.id = q.domain_id WHERE p.domain_key = 'fixture-domain'")).isEqualTo(questions);
	}

	@Test
	void aNewerVersionReplacesTheOlderAndAnOlderOneIsSkipped() throws Exception {
		byte[] v1 = rekey(read(FIXTURE), "fixture-replace", "Fixture Replace");
		byte[] v2 = rekey(read(FIXTURE_V2), "fixture-replace", "Fixture Replace");

		assertThat(loader.load(v1, assistant()).outcome()).isEqualTo(Outcome.LOADED);
		Long oldId = podsId("fixture-replace");

		DomainLoadResult replaced = loader.load(v2, assistant());
		assertThat(replaced.outcome()).isEqualTo(Outcome.REPLACED);
		assertThat(replaced.previousVersion()).isEqualTo(1);

		DomainDto domain = queries.getDomain("fixture-replace");
		assertThat(domain.version()).isEqualTo(2);
		assertThat(names(domain.base().goals())).containsExactly("Pages load quickly");
		assertThat(domain.questions()).extracting(DomainQuestionDto::text).containsExactly(
				"Is this self-hosted, or built on a site builder?", "Does the site take payments?");
		assertThat(domain.questions().get(0).options().get(0).adds().goals()).isEmpty();

		assertThat(podsId("fixture-replace")).isNotEqualTo(oldId);
		for (String table : List.of("goals", "actors", "stories", "usecases", "scenarios", "terms")) {
			assertThat(count("SELECT COUNT(*) FROM " + table + " WHERE projectordomain_id = " + oldId))
					.as(table).isZero();
		}
		assertThat(count("SELECT COUNT(*) FROM domain_questions WHERE domain_id = " + oldId)).isZero();
		assertThat(count("SELECT COUNT(*) FROM tag WHERE project_id = " + oldId)).isZero();
		assertThat(count("SELECT COUNT(*) FROM pods WHERE id = " + oldId)).isZero();

		DomainLoadResult older = loader.load(v1, assistant());
		assertThat(older.outcome()).isEqualTo(Outcome.OLDER);
		assertThat(older.previousVersion()).isEqualTo(2);
		assertThat(queries.getDomain("fixture-replace").version()).isEqualTo(2);
	}

	/** #720: getDomain lists a use case's scenarios, and a use case with others can be replaced. */
	@Test
	void aUseCasesScenariosReadBackAndAreReplaced() throws Exception {
		String key = "fixture-links-load";
		byte[] v1 = rekey(read(LINKS_FIXTURE), key, "Fixture Links Load");
		loader.load(v1, assistant());
		Long oldId = podsId(key);

		DomainEntitiesDto adds = queries.getDomain(key).questions().get(1).options().get(0).adds();
		assertThat(adds.useCases()).singleElement().satisfies(lend -> assertThat(lend.scenarios()).containsExactly(
				"Lend a tool at the desk", "Lend a reserved tool", "Refuse a member with an overdue tool"));
		assertThat(adds.stories()).singleElement()
				.satisfies(story -> assertThat(story.scenarios()).as("a use case's only").isEmpty());

		byte[] v2 = new String(v1, java.nio.charset.StandardCharsets.UTF_8).replace("version=\"1\">", "version=\"2\">")
				.replace("<scenarioRef>SC2</scenarioRef>", "").getBytes(java.nio.charset.StandardCharsets.UTF_8);
		assertThat(loader.load(v2, assistant()).outcome()).isEqualTo(Outcome.REPLACED);
		assertThat(count("SELECT COUNT(*) FROM scenarios WHERE projectordomain_id = " + oldId)).isZero();
		assertThat(queries.getDomain(key).questions().get(1).options().get(0).adds().useCases()).singleElement()
				.satisfies(lend -> assertThat(lend.scenarios()).containsExactly("Lend a tool at the desk",
						"Refuse a member with an overdue tool"));
	}

	/** #645: on MySQL too, where the order things are removed in matters. */
	@Test
	void stakeholdersElementsAndRelationshipsLoadReadBackAndAreReplaced() throws Exception {
		String key = "fixture-model-load";
		byte[] file = rekey(read(MODEL_FIXTURE), key, "Fixture Model Load");
		assertThat(loader.load(file, assistant()).outcome().name()).isEqualTo("LOADED");

		DomainDto domain = queries.getDomain(key);
		assertThat(names(domain.base().stakeholders())).containsExactly("Finance Team");
		assertThat(names(domain.base().solutionElements())).containsExactly("Shop", "Web App");
		assertThat(domain.base().solutionElements().get(1)).satisfies(web -> {
			assertThat(web.type()).isEqualTo("SOLUTION_ELEMENT");
			assertThat(web.text()).isEqualTo("What customers use.");
			assertThat(web.kind()).isEqualTo("CONTAINER");
			assertThat(web.technology()).isEqualTo("Angular");
			assertThat(web.parent()).isEqualTo("Shop");
			assertThat(web.tags()).containsExactly("frontend");
		});
		assertThat(domain.base().modelRelationships()).singleElement().satisfies(buys -> {
			assertThat(buys.name()).isEqualTo("Customer → Web App");
			assertThat(buys.text()).isEqualTo("Buys products with");
			assertThat(buys.technology()).isEqualTo("HTTPS");
		});
		assertThat(domain.base().actors()).singleElement()
				.satisfies(customer -> assertThat(customer.kind()).isEqualTo("PERSON"));
		assertThat(domain.questions().get(1).options().get(0).adds().actors()).singleElement()
				.satisfies(carrier -> assertThat(carrier.kind()).isEqualTo("SYSTEM"));
		assertThat(count("SELECT COUNT(*) FROM stakeholders_goals sg JOIN stakeholders s ON s.id = sg.abstract_stakeholder_id"
				+ " WHERE s.name = 'Finance Team' AND s.projectordomain_id = " + podsId(key))).isEqualTo(1);
		var self = domain.questions().get(0).options().get(1).adds();
		assertThat(names(self.stakeholders())).containsExactly("Card Auditor");
		assertThat(names(self.solutionElements())).containsExactly("Card Vault", "Token Service");
		assertThat(names(self.modelRelationships())).containsExactly("Web App → Token Service");
		assertThat(queries.listDomains()).filteredOn(d -> d.key().equals(key)).singleElement()
				.satisfies(d -> {
					assertThat(d.entityCount()).isEqualTo(15);
					assertThat(d.starterItemCount()).isEqualTo(7);
				});

		byte[] next = new String(file, java.nio.charset.StandardCharsets.UTF_8)
				.replace("version=\"1\">", "version=\"2\">").getBytes(java.nio.charset.StandardCharsets.UTF_8);
		Long replaced = podsId(key);
		assertThat(loader.load(next, assistant()).outcome().name()).isEqualTo("REPLACED");
		for (String table : List.of("solution_elements", "model_relationships", "stakeholders")) {
			assertThat(count("SELECT COUNT(*) FROM " + table + " WHERE projectordomain_id = " + replaced))
					.as(table).isZero();
		}
		assertThat(names(queries.getDomain(key).base().solutionElements())).containsExactly("Shop", "Web App");
	}

	/**
	 * #688: the links to glossary terms, which only some types used to keep, and their rows go too. A
	 * step no scenario uses isn't loaded, and a link on it doesn't stop the rest.
	 */
	@Test
	void itemsKeepTheirGlossaryLinksAndTheDomainIsStillReplaced() throws Exception {
		String key = "fixture-model-links";
		String links = "<glossaryTerms><glossaryTermRef>t-shop</glossaryTermRef></glossaryTerms>";
		String file = new String(rekey(read(MODEL_FIXTURE), key, "Fixture Model Links"),
				java.nio.charset.StandardCharsets.UTF_8)
				.replace("<goals>\n        <goal ", "<glossary><term id=\"t-shop\" revision=\"1\">"
						+ "<name>shop</name></term></glossary>\n    <goals>\n        <goal ")
				.replace("<usecases>\n        <usecase id=\"uc-buy\" revision=\"1\">",
						"<scenarios>" + scenarioItem("step", "s-pay", links, "")
								+ scenarioItem("step", "s-unused", links, "")
								+ scenarioItem("scenario", "sc-buy", links,
										"<steps><stepRef>s-pay</stepRef></steps>")
								+ "</scenarios><usecases><usecase id=\"uc-buy\" revision=\"1\">" + links)
				.replace("<nonuser-stakeholder id=\"st-auditor\" revision=\"1\">",
						"<nonuser-stakeholder id=\"st-auditor\" revision=\"1\">" + links);
		assertThat(loader.load(file.getBytes(java.nio.charset.StandardCharsets.UTF_8), assistant())
				.outcome()).isEqualTo(Outcome.LOADED);
		String linked = "SELECT COUNT(*) FROM terms_referers r JOIN terms t ON t.id = r.term_id"
				+ " WHERE t.projectordomain_id = ";
		Long replaced = podsId(key);
		assertThat(count(linked + replaced)).as("use case, scenario, step and stakeholder").isEqualTo(4);
		assertThat(count("SELECT COUNT(*) FROM scenarios_glossary_terms l JOIN scenarios s"
				+ " ON s.id = l.step_impl_id WHERE s.projectordomain_id = " + replaced)).isEqualTo(2);

		assertThat(loader.load(file.replace("version=\"1\">", "version=\"2\">")
				.getBytes(java.nio.charset.StandardCharsets.UTF_8), assistant()).outcome())
				.isEqualTo(Outcome.REPLACED);
		for (String table : List.of("terms", "usecases", "scenarios", "stakeholders")) {
			assertThat(count("SELECT COUNT(*) FROM " + table + " WHERE projectordomain_id = " + replaced))
					.as(table).isZero();
		}
		assertThat(count(linked + podsId(key))).isEqualTo(4);
	}

	private static String scenarioItem(String element, String id, String links, String steps) {
		return "<" + element + " id=\"" + id + "\" scenarioType=\"Primary\" revision=\"1\">" + links
				+ "<name>" + id + "</name>" + steps + "</" + element + ">";
	}

	@Test
	void aFileThatFailsTheSchemaIsRefusedWithItsProblemsAndNothingIsStored() throws Exception {
		byte[] bad = rekey(read("xml/domains/fixture-domain-bad-severity.xml"), "fixture-bad",
				"Fixture Bad");
		assertThatThrownBy(() -> loader.load(bad, assistant()))
				.isInstanceOfSatisfying(InvalidDomainFileException.class, e ->
						assertThat(e.problems()).anyMatch(p -> p.startsWith("line ") && p.contains("URGENT")));
		assertThat(count("SELECT COUNT(*) FROM pods WHERE domain_key = 'fixture-bad'")).isZero();
	}

	@Test
	void anOptionThatAddsSomethingTheFileDoesntDefineIsRefused() throws Exception {
		byte[] bad = rekey(read("xml/domains/fixture-domain-bad-ref.xml"), "fixture-bad-ref",
				"Fixture Bad Ref");
		assertThatThrownBy(() -> loader.load(bad, assistant()))
				.isInstanceOfSatisfying(InvalidDomainFileException.class, e ->
						assertThat(e.problems()).anyMatch(p -> p.startsWith("line ") && p.contains("G9")));
		assertThat(count("SELECT COUNT(*) FROM pods WHERE domain_key = 'fixture-bad-ref'")).isZero();
	}

	@Test
	void anOptionThatAddsAStepIsRefused() throws Exception {
		String xml = new String(rekey(read(FIXTURE), "fixture-step", "Fixture Step"),
				StandardCharsets.UTF_8).replace("<ref id=\"G3\"/>", "<ref id=\"P1\"/>");
		assertThatThrownBy(() -> loader.load(xml.getBytes(StandardCharsets.UTF_8), assistant()))
				.isInstanceOfSatisfying(InvalidDomainFileException.class, e ->
						assertThat(e.problems()).anyMatch(p -> p.startsWith("line ") && p.contains("step 'P1'")));
		assertThat(count("SELECT COUNT(*) FROM pods WHERE domain_key = 'fixture-step'")).isZero();
	}

	@Test
	void aUseCaseWithNoPrimaryActorIsRefused() throws Exception {
		String xml = new String(rekey(read(FIXTURE), "fixture-no-actor", "Fixture No Actor"),
				StandardCharsets.UTF_8).replace("<primaryActorRef>A3</primaryActorRef>", "");
		assertThatThrownBy(() -> loader.load(xml.getBytes(StandardCharsets.UTF_8), assistant()))
				.isInstanceOfSatisfying(InvalidDomainFileException.class, e ->
						assertThat(e.problems()).anyMatch(p -> p.startsWith("line ") && p.contains("'UC1'")));
		assertThat(count("SELECT COUNT(*) FROM pods WHERE domain_key = 'fixture-no-actor'")).isZero();
	}

	/** #517: the format guide's example (doc/samples/web-shop-domain.xml) loads as the guide says. */
	@Test
	void theFormatGuidesExampleLoads() throws Exception {
		DomainLoadResult result = loader.load(read("doc/samples/web-shop-domain.xml"), assistant());
		assertThat(result.outcome()).isIn(Outcome.LOADED, Outcome.UNCHANGED);

		DomainDto domain = queries.getDomain("web-shop");
		assertThat(names(domain.base().goals())).containsExactly("Sell products online");
		assertThat(names(domain.base().actors())).containsExactly("Customer");
		assertThat(names(domain.base().stories())).containsExactly("Quick checkout");
		assertThat(names(domain.base().glossaryTerms())).containsExactly("Customer");
		assertThat(domain.questions()).extracting(DomainQuestionDto::text).containsExactly(
				"Who takes the card payments: a payment provider, or the shop itself?",
				"Do customers need accounts?");
		DomainOptionDto provider = domain.questions().get(0).options().get(0);
		assertThat(provider.adds().goals()).singleElement().satisfies(goal -> {
			assertThat(goal.name()).isEqualTo("Card data never touches the shop");
			assertThat(goal.tags()).containsExactly("constraint");
		});
		assertThat(provider.questions()).singleElement().satisfies(followOn ->
				assertThat(followOn.text()).isEqualTo("Does the payment provider host the checkout page?"));
		assertThat(names(domain.questions().get(1).options().get(1).adds().useCases()))
				.containsExactly("Sign in");
	}

	@Test
	void anotherDomainsNameIsRefused() throws Exception {
		byte[] clash = rekey(read(FIXTURE), "fixture-clash", "Fixture Domain");
		assertThatThrownBy(() -> loader.load(clash, assistant()))
				.isInstanceOfSatisfying(InvalidDomainFileException.class, e ->
						assertThat(e.problems()).anyMatch(p -> p.contains("fixture-domain")));
	}

	static List<String> names(List<DomainEntityDto> entities) {
		return entities.stream().map(DomainEntityDto::name).toList();
	}

	static byte[] read(String resource) throws IOException {
		try (InputStream in = DomainLoaderIT.class.getClassLoader().getResourceAsStream(resource)) {
			if (in == null) {
				throw new IOException(resource + " is not on the test classpath");
			}
			return in.readAllBytes();
		}
	}

	/** #645: a name is only unique in one place, and so is a relationship's name, made of its ends' names. */
	@Test
	void elementsOfOneNameInDifferentPlacesAllLoad() throws Exception {
		String key = "fixture-model-same-name";
		loader.load(withSecondWebApp(rekey(read(MODEL_FIXTURE), key, "Fixture Model Same Name")), assistant());

		var base = queries.getDomain(key).base();
		assertThat(base.solutionElements()).extracting(e -> e.name() + " in " + e.parent())
				.containsExactlyInAnyOrder("Back Office in null", "Shop in null", "Web App in Back Office",
						"Web App in Shop");
		assertThat(base.modelRelationships()).extracting(r -> r.name() + ": " + r.text())
				.containsExactlyInAnyOrder("Customer → Web App: Asks for a refund with",
						"Customer → Web App: Buys products with");
	}

	/** The model fixture with another system that has a Web App too, which the customer also uses. */
	static byte[] withSecondWebApp(byte[] xml) {
		return new String(xml, StandardCharsets.UTF_8).replace("    </solutionElements>", """
				        <solutionElement id="e-office" kind="SYSTEM" revision="1">
				            <name>Back Office</name>
				            <solutionElement id="e-office-web" kind="CONTAINER" revision="1">
				                <name>Web App</name>
				            </solutionElement>
				        </solutionElement>
				    </solutionElements>""").replace("    </relationships>", """
				        <relationship id="r-refund" from="a-customer" to="e-office-web" revision="1">
				            <text>Asks for a refund with</text>
				        </relationship>
				    </relationships>""").getBytes(StandardCharsets.UTF_8);
	}

	/** The file with another key and name, so a test's domain doesn't touch the shared fixture. */
	static byte[] rekey(byte[] xml, String key, String name) {
		return new String(xml, StandardCharsets.UTF_8)
				.replaceFirst("(<domain [^>]*key=)\"[^\"]*\"", "$1\"" + key + "\"")
				.replaceFirst("<name>[^<]*</name>", "<name>" + name + "</name>")
				.getBytes(StandardCharsets.UTF_8);
	}

	private User assistant() {
		return getUserRepository().findUserByUsername(User.ASSISTANT_USERNAME);
	}

	private Long podsVersion(String key) {
		return jdbcTemplate.queryForObject("SELECT version FROM pods WHERE domain_key = ?",
				Long.class, key);
	}

	private Long podsId(String key) {
		return jdbcTemplate.queryForObject("SELECT id FROM pods WHERE domain_key = ?", Long.class,
				key);
	}

	private int count(String sql) {
		Integer n = jdbcTemplate.queryForObject(sql, Integer.class);
		return n == null ? 0 : n;
	}
}
