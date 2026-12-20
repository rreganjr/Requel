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
package com.rreganjr.requel.utils.jaxb.imports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.rreganjr.requel.imports.ImportException;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Issue #582: the {@code <solutionElements>} reader, which keeps the file's nesting. */
class SolutionElementStaxImporterTest {

    private final SolutionElementStaxImporter importer = new SolutionElementStaxImporter();

    @Test
    void readsEachSystemWithItsDescendantsNested() {
        List<SolutionElementImportXml> systems = read("""
                <project xmlns="http://www.rreganjr.com/requel">
                  <solutionElements>
                    <solutionElement id="SEL_1" kind="SYSTEM" key="SE-7Q2K9M" createdBy="USR_1"
                        reviewStatus="Approved">
                      <annotations><annotationRef>ANN_1</annotationRef></annotations>
                      <glossaryTerms><glossaryTermRef>GTM_1</glossaryTermRef></glossaryTerms>
                      <text>Sells tools.</text>
                      <name>Shop</name>
                      <solutionElement id="SEL_2" kind="CONTAINER">
                        <name>API</name>
                        <technology>Spring Boot</technology>
                        <solutionElement id="SEL_3" kind="COMPONENT"><name>Cart</name></solutionElement>
                      </solutionElement>
                    </solutionElement>
                    <solutionElement id="SEL_4" kind="SYSTEM" external="true"><name>Stripe</name></solutionElement>
                  </solutionElements>
                </project>
                """);

        assertThat(systems).extracting(SolutionElementImportXml::getName).containsExactly("Shop", "Stripe");
        SolutionElementImportXml shop = systems.get(0);
        assertThat(shop.getId()).isEqualTo("SEL_1");
        assertThat(shop.getKind()).isEqualTo("SYSTEM");
        assertThat(shop.getKey()).isEqualTo("SE-7Q2K9M");
        assertThat(shop.getCreatedBy()).isEqualTo("USR_1");
        assertThat(shop.getText()).isEqualTo("Sells tools.");
        assertThat(shop.getAnnotationRefs()).containsExactly("ANN_1");
        assertThat(shop.getGlossaryTermRefs()).containsExactly("GTM_1");
        assertThat(shop.isExternal()).isFalse();
        assertThat(shop.toReviewState()).isNotNull();
        SolutionElementImportXml api = shop.getChildren().get(0);
        assertThat(api.getTechnology()).isEqualTo("Spring Boot");
        assertThat(api.getChildren()).extracting(SolutionElementImportXml::getName).containsExactly("Cart");
        assertThat(systems.get(1).isExternal()).isTrue();
    }

    @Test
    void aFileWithoutTheSectionHasNone() {
        assertThat(read("""
                <project xmlns="http://www.rreganjr.com/requel">
                  <actors><actor id="ACT_1"><name>Clerk</name></actor></actors>
                </project>
                """)).isEmpty();
        assertThat(new SolutionElementImportXml("SEL_9", "MODULE", "Rules").getChildren()).isEmpty();
    }

    @Test
    void malformedXmlIsAnImportError() {
        assertThatThrownBy(() -> read("<project xmlns=\"http://www.rreganjr.com/requel\"><solutionElements>"))
                .isInstanceOf(ImportException.class);
    }

    private List<SolutionElementImportXml> read(String xml) {
        return importer.readSolutionElements(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8)));
    }
}
